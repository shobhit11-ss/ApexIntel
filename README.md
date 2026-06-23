# ApexIntel F1 Intelligence Dashboard

A standalone F1 intelligence dashboard built around open-source/open-data sources:

- OpenF1 API for meetings, sessions, drivers, and lap timing.
- Jolpica Ergast-compatible API reserved for standings/results expansion.
- Optional FastF1 export via `scripts/fastf1_adapter.py` for richer local lap intelligence.

## Run

Open `index.html` directly in a browser, or serve the folder:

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

FastF1 is a Python package, so the browser app reads its output as a local JSON cache.

```bash
pip install fastf1
python3 scripts/fastf1_adapter.py --year 2024 --event "British Grand Prix" --session R
```

That writes `public/data/session_intel.json`; refresh the dashboard and it will blend the cache automatically.
