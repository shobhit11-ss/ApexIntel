# Data and Metric Audit

## Implementation Update - 30 November 2026

The findings below are the original audit baseline. A first repair pass removed
sample fallbacks, added season/round validation and retrieval metadata, removed
cancelled weekends, restored full standings, corrected all-lap means and time
rounding, synchronized search/selection, and added an individual-lap table.
Pace retains all timed laps; sector bars were replaced by exact mean comparisons;
stints now receive the intended full-width layout. Misleading sector-bias and
FastF1-integration UI claims were removed. Requests have bounded retries and
season refreshes reject superseded responses.

Remaining: official-round reconciliation, automatic refresh, live/open-ended
stints, per-endpoint freshness, robust lap-validity classification, telemetry,
interactive pace tooltips, and FastF1 integration. No production deployment.
Regression probes now assert corrected behavior; the original diagnostic
descriptions below are historical. Browser tests use captured audit responses.

Checked 29 November 2026, approximately 16:05 IST. Scope: local working tree,
public API responses, official F1 comparisons, and executable calculation probes.
The existing uncommitted dashboard edits were preserved. No deployment or UI
behavior changes were made during this audit, and no hosting server was started.

## Verdict

The sampled source data is credible; the dashboard is not yet reliable as a
complete, current intelligence view. Silent fallback, misleading metric labels,
incomplete filtering, and chart clipping need correction before visual polish.

## Verified Sources

- Jolpica 2026 driver and constructor standings both returned round 22. Points
  by position matched all 25 drivers and 11 teams on the official F1 tables.
  This is a snapshot comparison, not a guarantee of immediate post-session updates.
- OpenF1 calendar, race sessions, drivers, laps, and stints returned JSON.
  Requests with the localhost Origin header received permissive CORS headers
  on the tested driver and Jolpica standings endpoints.
- Las Vegas race session 11420: 22 driver records, 989 lap records, 984 valid
  timed laps, 45 accepted stints. No duplicate driver/lap keys, unknown driver
  identities, overlapping stint matches, or unmatched timed laps in this sample.
- All 21 drivers' best laps matched the official fastest-laps table. Lawson's
  lap 50 was 95.591 seconds. The app calculation produced 21 timing rows.
  Albon's DNS explains why a driver entry need not have a timed-lap row.
- Jolpica's observed response advertised a 600-second cache lifetime. Successful
  requests alone cannot establish that a just-finished race has been incorporated.

Sources: [official drivers](https://www.formula1.com/en/results/2026/drivers),
[official teams](https://www.formula1.com/en/results/2026/team),
[Las Vegas fastest laps](https://www.formula1.com/en/results/2026/races/1300/las-vegas/fastest-laps),
[Las Vegas classification](https://www.formula1.com/en/results/2026/races/1300/las-vegas/race-result),
[OpenF1 documentation](https://openf1.org/docs/).

## Confirmed Problems

| Priority | Area | Finding and impact | Code |
| --- | --- | --- | --- |
| P1 | Standings | Empty successful payloads become hard-coded 2024 standings while the mode remains live and labels show the requested season. Failed requests also substitute samples. | src/app.js:214 |
| P1 | Freshness | Round/season metadata from the provider is discarded. No as-of timestamp, round reconciliation, or automatic polling. Refresh or reload is required. | src/app.js:575 |
| P1 | Calendar | 25 displayed events include two cancelled events. Array indexes are used as round numbers, so numbering diverges from actual rounds. Meeting-start dates are not race-start dates. Default selection is the first event, not the latest completed race. | src/app.js:194, src/app.js:306 |
| P1 | Average and pace | Avg is the fastest 65% mean, not the mean of all timed laps. Pace drops laps more than 7.5 seconds above each driver's best; 156 timed laps were hidden in the sample, with lines connected across missing laps. No pit/SC/wet/deleted-lap classification is retained. | src/app.js:482 |
| P1 | Sector metric | Best Sector Bias selects the shortest absolute mean sector, not relative driver strength. Missing sectors can produce S0. Sector samples can differ and bars have no numeric scale or values. | src/app.js:704 |
| P1 | Filtering | Driver drilldown fills the table search box. Select all or adding another driver does not clear it, so charts and table disagree. | src/app.js:127, src/app.js:456 |
| P1 | Sector chart | Minimum 8px bar width makes 21-driver rendering extend beyond a 400px canvas. This was reproduced with recorded draw coordinates. | src/app.js:551 |
| P2 | Stint layout | Later .hero-grid rule overrides .analysis-grid's full-width intent on desktop. Timeline therefore remains in a half-width panel. | styles.css:16, styles.css:635 |
| P2 | Stint completeness | Open-ended or invalid-boundary records are dropped. Completed sample joins passed; ongoing stints are not represented. No overlap validation in production join. | src/stints.mjs:3 |
| P2 | Table coverage | Championship UI truncates drivers to 12, hiding 13 entries from the verified source. Driver intelligence is an aggregate table, not an individual lap-time table. No per-lap inspection exists. | src/app.js:346, src/app.js:425 |
| P2 | Gap / tyres | Gap is best-lap delta, not race gap. Tyre Plan is a distinct compound list, not chronological tyre sets or a strategy. Labels obscure these meanings. | src/app.js:425 |
| P2 | Connector failures | Fixed 5.2s timeout, no retries/backoff/rate-limit handling, response validation, or per-endpoint freshness. Drivers/laps can fail independently without a precise visible reason. Season/calendar/standings requests have no stale-response guard. | src/app.js:132, src/app.js:253, src/app.js:597 |
| P2 | FastF1 | No active cache reader; state.fastf1 is always reset to null. UI/README still promise cache blending. Export lacks session identity and uses only quick laps, so it is unsuitable for a complete session replacement as-is. | src/app.js:249, scripts/fastf1_adapter.py |
| P2 | Unsupported seasons | Selector offers years before 2023 although OpenF1 historical coverage starts in 2023. Calendar fallback can then route timing queries to unrelated sample meeting keys. | src/app.js:174, src/app.js:194 |
| P3 | Time formatting | Rounding can display 1:60.000 instead of 2:00.000. | src/app.js:677 |

## Other Metrics

- Fastest recorded lap and its delta: correct for the sampled completed race;
  not verified against deleted-lap decisions across all sessions.
- API Coverage: counts driver metadata, not completeness of timing, sectors,
  stints, or standings. It showed 22 drivers while only 21 had timed laps.
- Tyre Degradation: intentionally unavailable in the current UI. The unused
  early/late race calculation is not a valid tyre degradation estimator.
- Strategic Signals: standings sentences inherit fallback/freshness problems.
  The fallback strongest-compound statement compares unadjusted lap averages
  across drivers and conditions and is not a defensible strategy conclusion.
- Free OpenF1 historical access does not imply free real-time timing; the
  provider documentation requires a paid subscription for real-time access.

## Reproduce

Run `node scripts/audit.mjs` for isolated probes of current app functions.
CONFIRMED denotes reproduced behavior, including bugs; exit zero does not mean
the dashboard is healthy. The harness uses a stub DOM, not a rendered browser.

For the captured API audit, run `node scripts/audit.mjs /tmp/apex` while the
temporary snapshots from this audit remain available. Those files contain
standings, constructors, meetings, drivers, laps, and stints. Standings fixture
expectations are date-specific; refresh them only after an official comparison.

Not verified: deployed Vercel build parity, browser screenshots/mobile interaction,
all historical races, qualifying/sprint correctness, in-progress paid feeds,
provider behavior under rate limiting, or every individual official lap time.

## Repair Order

1. Remove sample substitution; validate identity, season, round, and completeness.
2. Add per-source status/as-of metadata, bounded retry, and stale-request protection.
3. Correct calendar selection, cancellations, round labels, and full standings.
4. Define lap validity and metric semantics; expose individual lap records.
5. Unify driver filtering and replace clipping charts with inspectable plots.
6. Add acceptance tests and browser QA, then verify and deploy separately.
