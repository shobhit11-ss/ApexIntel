#!/usr/bin/env python3
"""Export a compact FastF1 session cache for the ApexIntel dashboard.

Install FastF1 separately, then run:
  python3 scripts/fastf1_adapter.py --year 2024 --event "British Grand Prix" --session R
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path


def main() -> None:
    parser = argparse.ArgumentParser(description="Create public/data/session_intel.json from FastF1")
    parser.add_argument("--year", type=int, required=True)
    parser.add_argument("--event", required=True)
    parser.add_argument("--session", default="R", help="FastF1 session code, e.g. R, Q, SQ, S")
    parser.add_argument("--output", default="public/data/session_intel.json")
    args = parser.parse_args()

    try:
        import fastf1
    except ImportError as exc:
        raise SystemExit("FastF1 is not installed. Run `pip install fastf1` in your environment first.") from exc

    cache_dir = Path(".fastf1-cache")
    cache_dir.mkdir(exist_ok=True)
    fastf1.Cache.enable_cache(str(cache_dir))

    session = fastf1.get_session(args.year, args.event, args.session)
    session.load(laps=True, telemetry=False, weather=False, messages=False)

    drivers = []
    for _, row in session.results.iterrows():
        drivers.append(
            {
                "driver_number": int(row["DriverNumber"]),
                "code": row["Abbreviation"],
                "name": row["FullName"],
                "team": row["TeamName"],
                "color": str(row.get("TeamColor", "f23d3d")).replace("#", ""),
            }
        )

    laps = []
    for _, lap in session.laps.pick_quicklaps().iterrows():
        lap_time = lap["LapTime"]
        if lap_time is None:
            continue
        laps.append(
            {
                "driver_number": int(lap["DriverNumber"]),
                "lap_number": int(lap["LapNumber"]),
                "lap_duration": lap_time.total_seconds(),
                "duration_sector_1": lap["Sector1Time"].total_seconds() if lap["Sector1Time"] else None,
                "duration_sector_2": lap["Sector2Time"].total_seconds() if lap["Sector2Time"] else None,
                "duration_sector_3": lap["Sector3Time"].total_seconds() if lap["Sector3Time"] else None,
                "compound": lap.get("Compound"),
            }
        )

    output = Path(args.output)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps({"drivers": drivers, "laps": laps}, indent=2), encoding="utf-8")
    print(f"Wrote {output} with {len(drivers)} drivers and {len(laps)} laps.")


if __name__ == "__main__":
    main()
