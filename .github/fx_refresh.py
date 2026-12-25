#!/usr/bin/env python3
"""Rewrite fx.json: what one Saudi riyal buys in each floating currency the site shows.

Run by .github/workflows/fx-rates.yml once a week, from the repository root.

cerebrobanq.com shows visitors outside Saudi Arabia an ESTIMATE of each plan in their own
currency. It is display only - every payment is charged in SAR. Currencies pegged to the
US dollar (USD, AED, QAR, BHD, OMR, JOD) are fixed numbers inside index.html and are not
written here. Everything in WANTED floats, so its rate is refreshed by this script.

Safety, in order:
  * the feed must be recent and must agree with four official dollar pegs to within 0.5 % -
    that proves the numbers really are "per one SAR" and are not garbage;
  * a currency that moved more than 20 % since the last run is left OUT for this run, with a
    warning. The page then shows US dollars to that country until the next run, when the new
    level is accepted. A real devaluation therefore corrects itself within a week, and a
    one-off bad figure never reaches the page;
  * any other problem stops the script with exit code 1 and leaves fx.json untouched. The
    page ignores a file more than 45 days old and falls back to US dollars.

Rates: github.com/fawazahmed0/exchange-api (public domain, CC0), served by jsDelivr with a
Cloudflare Pages mirror as the second address.
"""
import datetime
import json
import math
import os
import sys
import urllib.request

# Keep in step with the CUR table in index.html ("local-currency" script).
WANTED = ("KWD EGP MAD TND DZD TRY GBP EUR CHF SEK NOK DKK PLN CZK HUF CAD AUD NZD "
          "INR PKR BDT LKR MYR SGD IDR PHP JPY CNY HKD KRW THB ZAR").split()

# Official pegs, as units per one SAR (3.75 SAR = 1 USD).
PEGS = {"USD": 1 / 3.75, "AED": 3.6725 / 3.75, "QAR": 3.64 / 3.75, "BHD": 0.376 / 3.75}
PEG_TOLERANCE = 0.005
MAX_MOVE = 0.20
MAX_FEED_AGE_DAYS = 7

SOURCES = [
    "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/sar.min.json",
    "https://latest.currency-api.pages.dev/v1/currencies/sar.min.json",
]
OUT = "fx.json"


def fetch():
    problems = []
    for url in SOURCES:
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "cerebrobanq-fx-refresh"})
            with urllib.request.urlopen(req, timeout=30) as r:
                data = json.loads(r.read().decode("utf-8"))
            if isinstance(data, dict) and isinstance(data.get("sar"), dict) and data.get("date"):
                return data, url
            problems.append("%s: unexpected shape" % url)
        except Exception as e:  # noqa: BLE001 - any failure just means "try the next address"
            problems.append("%s: %s" % (url, e))
    sys.exit("No rate source answered:\n  " + "\n  ".join(problems))


def good(x):
    return isinstance(x, (int, float)) and not isinstance(x, bool) and math.isfinite(x) and x > 0


def main():
    data, url = fetch()
    feed = {k.upper(): v for k, v in data["sar"].items()}

    try:
        feed_date = datetime.date.fromisoformat(str(data["date"]))
    except ValueError:
        sys.exit("Feed date is not a date: %r" % (data["date"],))
    today = datetime.datetime.now(datetime.timezone.utc).date()
    age = (today - feed_date).days
    if age < -1 or age > MAX_FEED_AGE_DAYS:
        sys.exit("Feed is dated %s, %d days from today - not using it." % (feed_date, age))

    for cur, peg in PEGS.items():
        got = feed.get(cur)
        if not good(got) or abs(got - peg) / peg > PEG_TOLERANCE:
            sys.exit("Peg check failed for %s: feed says %r per SAR, the peg is %.6f." % (cur, got, peg))

    previous = {}
    if os.path.exists(OUT):
        try:
            with open(OUT, encoding="utf-8") as f:
                previous = json.load(f).get("rates", {}) or {}
        except Exception:  # noqa: BLE001 - an unreadable old file is the same as no old file
            previous = {}

    rates, left_out = {}, []
    for cur in WANTED:
        got = feed.get(cur)
        if not good(got):
            left_out.append("%s: missing from the feed, or not a usable number" % cur)
            continue
        old = previous.get(cur)
        if good(old) and abs(got - old) / old > MAX_MOVE:
            left_out.append("%s: moved %.1f %% since the last run (%.6g -> %.6g)"
                            % (cur, (got - old) / old * 100, old, got))
            continue
        rates[cur] = float("%.6g" % got)

    if len(rates) < len(WANTED) / 2:
        sys.exit("Only %d of %d currencies passed - not writing.\n  %s"
                 % (len(rates), len(WANTED), "\n  ".join(left_out)))

    out = {
        "base": "SAR",
        "date": feed_date.isoformat(),
        "note": "Units of each currency per 1 SAR. Estimates for display only; payments are charged in SAR.",
        "source": "github.com/fawazahmed0/exchange-api (CC0)",
        "rates": dict(sorted(rates.items())),
    }
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(out, f, indent=1)
        f.write("\n")

    print("Wrote %s: %d currencies, feed dated %s, from %s" % (OUT, len(rates), feed_date, url))
    for line in left_out:
        # "::warning::" shows as a yellow annotation on the workflow run.
        print("::warning::Left out this run - %s" % line)


if __name__ == "__main__":
    main()
