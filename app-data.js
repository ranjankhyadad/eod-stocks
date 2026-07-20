// ===========================================================================
// app-data.js — shared across index.html and signals.html
// Demo data, verdict constants, and the upload/demo data-loader widget.
// ===========================================================================

const DEMO_DATA = {
  date: "2026-07-08",
  universe: "NIFTY500 (demo subset)",
  params: { volume_spike_threshold: 1.5, delivery_quality_threshold: 40.0, avg_volume_window_days: 20 },
  breadth: { advances: 268, declines: 189, unchanged: 12, ad_ratio: 1.42, breadth_pct: 57.2 },
  flows: { fii_net_cr: 1840.5, dii_net_cr: 620.3 },
  flow_alignment: "aligned_bullish",
  conviction_score: 0.41,
  stocks: [
    { symbol: "RELIANCE", change_pct: 2.31, volume_ratio: 2.4, delivery_pct: 68.2, signal_quality: "high_conviction" },
    { symbol: "HDFCBANK", change_pct: 1.85, volume_ratio: 1.9, delivery_pct: 55.4, signal_quality: "high_conviction" },
    { symbol: "TATAMOTORS", change_pct: 3.42, volume_ratio: 2.8, delivery_pct: 61.0, signal_quality: "high_conviction" },
    { symbol: "SUNPHARMA", change_pct: 1.12, volume_ratio: 1.7, delivery_pct: 47.5, signal_quality: "high_conviction" },
    { symbol: "ADANIENT", change_pct: -1.95, volume_ratio: 3.1, delivery_pct: 18.3, signal_quality: "speculative_churn" },
    { symbol: "ZOMATO", change_pct: 4.67, volume_ratio: 4.2, delivery_pct: 22.1, signal_quality: "speculative_churn" },
    { symbol: "PAYTM", change_pct: -3.28, volume_ratio: 2.6, delivery_pct: 15.7, signal_quality: "speculative_churn" },
    { symbol: "IDEA", change_pct: 6.85, volume_ratio: 5.4, delivery_pct: 9.2, signal_quality: "speculative_churn" },
    { symbol: "TCS", change_pct: -0.42, volume_ratio: 0.9, delivery_pct: 58.0, signal_quality: "normal" },
    { symbol: "INFY", change_pct: 0.33, volume_ratio: 1.1, delivery_pct: 62.4, signal_quality: "normal" },
    { symbol: "ITC", change_pct: 0.18, volume_ratio: 0.8, delivery_pct: 71.2, signal_quality: "normal" },
    { symbol: "WIPRO", change_pct: -0.65, volume_ratio: 1.0, delivery_pct: 49.8, signal_quality: "normal" },
    { symbol: "LTIM", change_pct: 0.95, volume_ratio: 1.2, delivery_pct: 53.1, signal_quality: "normal" },
    { symbol: "NEWLIST1", change_pct: 1.4, volume_ratio: null, delivery_pct: 44.0, signal_quality: "insufficient_history" },
    { symbol: "NEWLIST2", change_pct: -0.8, volume_ratio: null, delivery_pct: 38.5, signal_quality: "insufficient_history" },
  ]
};

const VERDICT_COLOR = {
  high_conviction: "#2F6D4F",
  speculative_churn: "#8A3324",
  normal: "#6B6350",
  insufficient_history: "#8B7F5E"
};
const VERDICT_LABEL = {
  high_conviction: "High Conviction",
  speculative_churn: "Speculative Churn",
  normal: "Normal",
  insufficient_history: "Insufficient History"
};
const VERDICT_CLASS = {
  high_conviction: "buy",
  speculative_churn: "caution",
  normal: "neutral",
  insufficient_history: "pending"
};

/**
 * Wires up the standard "Load ledger export / View demo entry" control bar.
 * Expects these element IDs to exist on the page:
 *   #uploadBtn, #fileInput, #demoBtn, #sourceStatus
 * On load, tries to fetch latest.json from the same folder (this is what
 * eod_market_analysis.py writes when WEB_APP_DIR is set — see CRON_SETUP.md).
 * Falls back to demo data if that file doesn't exist or can't be fetched
 * (e.g. opened via file:// instead of a real host, or no export has run yet).
 * Calls onData(data, sourceLabel) whenever data changes.
 */
async function initDataLoader(onData) {
  const uploadBtn = document.getElementById("uploadBtn");
  const fileInput = document.getElementById("fileInput");
  const demoBtn = document.getElementById("demoBtn");
  const refreshBtn = document.getElementById("refreshBtn");
  const status = document.getElementById("sourceStatus");

  if (uploadBtn && fileInput) {
    uploadBtn.addEventListener("click", () => fileInput.click());
    fileInput.addEventListener("change", e => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = evt => {
        try {
          const data = JSON.parse(evt.target.result);
          onData(data, `uploaded file "${file.name}"`);
          if (status) {
            status.textContent = `Loaded: ${file.name}`;
            status.classList.remove("demo");
          }
        } catch (err) {
          alert("Could not parse this file as a valid ledger export JSON.\n\n" + err.message);
        }
      };
      reader.readAsText(file);
    });
  }

  if (demoBtn) {
    demoBtn.addEventListener("click", () => {
      onData(DEMO_DATA, "demo data");
      if (status) {
        status.textContent = "Showing demo entry — not real market data";
        status.classList.add("demo");
      }
    });
  }

  async function tryAutoLoad(isManualRefresh) {
    if (status && isManualRefresh) status.textContent = "Checking for latest.json…";
    try {
      // Cache-bust so a long-open tab doesn't keep showing yesterday's file
      const resp = await fetch("latest.json?_=" + Date.now());
      if (!resp.ok) throw new Error("latest.json not found (status " + resp.status + ")");
      const data = await resp.json();
      onData(data, "latest.json (auto-loaded)");
      if (status) {
        status.textContent = `Auto-loaded latest.json — dated ${data.date}`;
        status.classList.remove("demo");
      }
      return true;
    } catch (err) {
      // Expected when: opened via file://, no export has run yet, or hosted
      // without WEB_APP_DIR sync configured. Not an error worth alarming over.
      onData(DEMO_DATA, "demo data");
      if (status) {
        status.textContent = "No latest.json found — showing demo entry (upload a file, or set up WEB_APP_DIR sync)";
        status.classList.add("demo");
      }
      return false;
    }
  }

  if (refreshBtn) {
    refreshBtn.addEventListener("click", () => tryAutoLoad(true));
  }

  await tryAutoLoad(false);
}
