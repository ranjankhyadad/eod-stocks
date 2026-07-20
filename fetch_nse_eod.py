#!/usr/bin/env python3
"""
fetch_nse_eod.py
================
Downloads NSE's official end-of-day data files (equity bhavcopy, delivery
position, FII/DII provisional data) and stores them locally, ready to feed
into eod_market_analysis.py.

Notes on NSE's website:
- NSE requires normal browser-like headers and an established session
  (hitting the homepage first to pick up cookies) or most endpoints return
  403/empty responses.
- File URLs and formats change occasionally — if this stops working, open
  nseindia.com > Reports/Historical Data in a browser and re-check the
  current paths.
- Respect NSE's terms of use / robots.txt for whatever account or use case
  this data feeds into. This script is for personal/research use fetching
  publicly published reports, not high-frequency scraping.
- Bhavcopy / delivery data is usually available on the site 30–60 minutes
  after market close (post ~4:00 PM IST); FII/DII provisional figures are
  typically published a bit later in the evening.
"""

import os
import sys
import datetime
import logging
import requests

# ---------------------------------------------------------------------------
# CONFIG
# ---------------------------------------------------------------------------

DATA_DIR = os.environ.get("NSE_DATA_DIR", os.path.expanduser("~/nse_data"))
LOG_FILE = os.path.join(DATA_DIR, "fetch_nse_eod.log")

BASE_URL = "https://www.nseindia.com"
HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36"
    ),
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
}

# NSE archive endpoints (subject to change — verify against the live site)
BHAVCOPY_URL_TMPL = (
    "https://nsearchives.nseindia.com/products/content/"
    "sec_bhavdata_full_{ddmmyyyy}.csv"
)
FII_DII_URL = "https://www.nseindia.com/api/fiidiiTradeReact"

RETRY_COUNT = 3
TIMEOUT_SECS = 15


# ---------------------------------------------------------------------------
# SETUP
# ---------------------------------------------------------------------------

os.makedirs(DATA_DIR, exist_ok=True)
logging.basicConfig(
    filename=LOG_FILE,
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
)


def get_session() -> requests.Session:
    """NSE requires cookies from a homepage visit before API/file calls succeed."""
    session = requests.Session()
    session.headers.update(HEADERS)
    session.get(BASE_URL, timeout=TIMEOUT_SECS)  # establishes cookies
    return session


def fetch_with_retry(session: requests.Session, url: str):
    last_err = None
    for attempt in range(1, RETRY_COUNT + 1):
        try:
            resp = session.get(url, timeout=TIMEOUT_SECS)
            if resp.status_code == 200 and resp.content:
                return resp
            last_err = f"status={resp.status_code}"
        except requests.RequestException as e:
            last_err = str(e)
        logging.warning(f"Attempt {attempt} failed for {url}: {last_err}")
    raise RuntimeError(f"Failed to fetch {url} after {RETRY_COUNT} attempts: {last_err}")


# ---------------------------------------------------------------------------
# FETCHERS
# ---------------------------------------------------------------------------

def fetch_bhavcopy(session: requests.Session, date: datetime.date) -> str:
    """Downloads the full security-wise bhavcopy (price + volume + delivery %)."""
    url = BHAVCOPY_URL_TMPL.format(ddmmyyyy=date.strftime("%d%m%Y"))
    resp = fetch_with_retry(session, url)

    out_path = os.path.join(DATA_DIR, f"bhavcopy_{date.isoformat()}.csv")
    with open(out_path, "wb") as f:
        f.write(resp.content)
    logging.info(f"Saved bhavcopy to {out_path}")
    return out_path


def fetch_fii_dii(session: requests.Session, date: datetime.date) -> str:
    """Downloads FII/DII provisional trade data (JSON)."""
    resp = fetch_with_retry(session, FII_DII_URL)

    out_path = os.path.join(DATA_DIR, f"fii_dii_{date.isoformat()}.json")
    with open(out_path, "wb") as f:
        f.write(resp.content)
    logging.info(f"Saved FII/DII data to {out_path}")
    return out_path


# ---------------------------------------------------------------------------
# MAIN
# ---------------------------------------------------------------------------

def main():
    today = datetime.date.today()

    # Skip weekends — no point trying on a non-trading day
    if today.weekday() >= 5:
        logging.info(f"{today} is a weekend, skipping.")
        return

    session = get_session()

    try:
        bhavcopy_path = fetch_bhavcopy(session, today)
        print(f"Bhavcopy saved: {bhavcopy_path}")
    except Exception as e:
        logging.error(f"Bhavcopy fetch failed: {e}")
        print(f"ERROR fetching bhavcopy: {e}", file=sys.stderr)

    try:
        fii_dii_path = fetch_fii_dii(session, today)
        print(f"FII/DII data saved: {fii_dii_path}")
    except Exception as e:
        logging.error(f"FII/DII fetch failed: {e}")
        print(f"ERROR fetching FII/DII data: {e}", file=sys.stderr)


if __name__ == "__main__":
    main()
