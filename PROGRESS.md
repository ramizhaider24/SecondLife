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
mobile menu. Screenshots before and after: `reports/visual/`. All 14 app, 3 extension, 9 unit tests pass.

## Partly done or not done
- Current used prices: none ship; the Canadian auction data is historical for most products.
- Laptop, desktop, phone and console internals: identity only.
- Visible-damage detection: not built (no validated model).
- Recall data: not integrated.
- CI workflow: never executed on GitHub (no remote). Nothing published.
- Chaos tests, mutation testing and coverage were not re-run after the Phase 2 changes.
- Static showcase (`docs/index.html`) and OpenAPI file were not regenerated in Phase 2.

## Premium visual refinement (frontend only)
Raised surfaces and selective shadows, new wordmark tile, segmented navigation with Radix menu and mobile dialog, accessible product combobox, richer illustrations, report with distribution histogram, waterfall and explained recommendation, guided Upgrade, Best value buying guide, onboarding states for Watchlist, Portfolio and Selling advisor, Used vs new as its own page, Settings split into sections, console refinements, sticky first column on mobile comparison. Backend untouched. Tests: Vitest 9, e2e app 14, extension 3, keyboard 4. Screenshots: `reports/visual/final`.
