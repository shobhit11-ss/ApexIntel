# ApexIntel F1 Intelligence Dashboard

A standalone F1 intelligence dashboard built around open-source/open-data sources:

- OpenF1 API for meetings, sessions, drivers, and lap timing.
- Jolpica Ergast-compatible API for championship standings.
- Standalone FastF1 export script (not connected to the browser dashboard).

## Run

Serve the folder (ES modules require HTTP):

```bash
python3 -m http.server 4173
```

Then visit `http://localhost:4173`.

## Deploy free on Vercel

This is a static site: the hosted files are plain HTML, CSS, and browser JavaScript. The app still shows dynamic F1 data because the browser fetches OpenF1 and Jolpica data at runtime.

1. Push this folder to a GitHub repository.
2. Import that repository in Vercel.
3. Use these settings:
   - Framework preset: `Other`
   - Build command: leave blank
   - Output directory: leave blank / project root
4. Deploy.

Every push to the connected GitHub branch will redeploy the site automatically.

## FastF1 cache

FastF1 is a Python package. Its export script is retained for future integration.

```bash
pip install fastf1
python3 scripts/fastf1_adapter.py --year 2024 --event "British Grand Prix" --session R
```

That writes `public/data/session_intel.json`. Automatic blending is disabled until exports have validated session identity. The dashboard currently reads OpenF1 timing and Jolpica standings only.

## Metrics and Checks

`node scripts/audit.mjs` runs offline regression checks. `scripts/browser-check.cjs`
uses Playwright, installed Chrome, a local server, and the optional `/tmp/apex-*.json`
audit snapshots. Set `PLAYWRIGHT_PATH` if Playwright is not locally installed.

All-lap mean and pace include all positive recorded lap durations, including slow
and pit-related laps. They are not fuel/traffic-adjusted race pace. Sector means
use only laps with all three positive sector times. Best-lap delta is not race
position or race interval. Stints display completed recorded boundaries only.

Standings show the provider's round and retrieval time, not a guarantee that the
latest official result has been ingested. Updates occur on reload or Refresh.
Empty/failed sources no longer substitute demonstration data. The calendar
defaults to the latest started non-cancelled weekend, not necessarily a completed
race. Historical timing starts at 2023. Real-time access is not configured.
