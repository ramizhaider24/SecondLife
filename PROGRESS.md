# Progress

Phases 1 and 2 are implemented. Verification: [docs/testing.md](docs/testing.md). Evidence audit:
[RESUME_EVIDENCE.md](RESUME_EVIDENCE.md).

## Phase 2 (2026-12-17 to 18)
- Real data: Canadian completed auction sales, 24k open hardware specifications, phones and consoles; sources
  investigated and refused where not permitted ([DATA_SOURCES.md](DATA_SOURCES.md)).
- Valuation v2: sold/asking/auction evidence, historical fallback with a confidence cap, unknown condition lowers
  confidence, evidence shown on the report.
- Collecting prices by paste, screenshot or extension list, with matching, review and duplicate detection.
- Extension tested as a loaded MV3 extension. OpenTofu applies the queues against Moto. CI runs it.
- Profiling: catalog search and price lookups indexed or batched; gzip. See [BENCHMARKS.md](BENCHMARKS.md).
- Defects found and fixed this phase: dropped cents, duplicate saves, wrong matches from ordinary words,
  DynamoDB Local heap exhaustion on erase, a dead product picker.

## Phase 3: visual redesign
New identity, tokens and components ([docs/design.md](docs/design.md)); landing page is a working analyzer;
report restructured around the purchase decision with a price strip and progressive disclosure; comparison with
sorting and best-value highlighting; builder with budget bar and filters; separate technical operations page;
mobile menu. Review screenshots are regenerated, not committed (`docs/design.md`). All 14 app, 3 extension, 9 unit tests pass.

## Partly done or not done
- Current used prices: none ship; the Canadian auction data is historical for most products.
- Laptop, desktop, phone and console internals: identity only.
- Visible-damage detection: not built (no validated model).
- Recall data: not integrated.
- CI workflow: published 2026-12-18; all six jobs passed on GitHub. Pages showcase live.
- Chaos tests, mutation testing and coverage were not re-run after the Phase 2 changes.
- Static showcase (`docs/index.html`) and OpenAPI file were not regenerated in Phase 2.

## Premium visual refinement (frontend only)
Raised surfaces and selective shadows, new wordmark tile, segmented navigation with Radix menu and mobile dialog, accessible product combobox, richer illustrations, report with distribution histogram, waterfall and explained recommendation, guided Upgrade, Best value buying guide, onboarding states for Watchlist, Portfolio and Selling advisor, Used vs new as its own page, Settings split into sections, console refinements, sticky first column on mobile comparison. Backend untouched. Tests: Vitest 9, e2e app 14, extension 3, keyboard 4. Screenshots: `reports/visual/final`.

## Final cycle (verification and finalization)
- Performance: regression traced to `/reports` (not the catalog), fixed with a 1 s cache; bench script now waits for JIT warm-up. See BENCHMARKS.md.
- Purchasing: `/shortlist` ranks several pasted listings (browser-side, existing endpoints).
- Data: `scripts/verify_data.py` and `NOTICE.md`; upstream licences re-read at the pinned commit; 18 generic product classes (RAM and SSD sizes) explain the gap between 24,772 file records and 24,790 catalog products in a local OpenDB build (the published repo ships 649).
- Audits: `scripts/tech_audit.py` (38 of 38), `scripts/licenses.mjs`.
- Tests re-run: JVM 165, Python 28, Vitest 10, e2e 15 + extension 3 + keyboard 4, chaos 10 of 10, mutation 67%, coverage, promtool, OpenTofu on Moto.
- Regenerated: OpenAPI (36 paths), screenshots, demo video, static showcase.
- Publication: `docs/PUBLISHING.md` lists the owner's decisions (code licence, OpenDB file, identity). Nothing is published.

## Publication preparation (2026-12-18)
- MIT licence for the code; data licences kept apart (`NOTICE.md`, `docs/DATA.md`).
- BuildCores OpenDB data (CC BY-NC-SA) removed from the tree and all Git history; invented DEMO parts keep the builder working; `./sl data [--with-opendb]` rebuilds data from public sources (Wikipedia output identical to the committed files; GCSurplus lots identical after the 2023 floor).
- `TtlCache` extracted from the controller with 8 tests (expiry, invalidation, failed loads, single-flight under concurrency, size limit).
- Verified from a clean `git clone`: `./sl up`, `./sl test` (174 JVM, 28 Python, 10 Vitest, 5 extension), `./sl e2e` (22 browser tests), `scripts/smoke.py` (purchasing workflow).
- Showcase page rendered in a browser; demo video decoded (896 frames, 1280x720, ~36 s) and played in Chromium; screenshots, README links and docs checked; `actionlint` clean.
