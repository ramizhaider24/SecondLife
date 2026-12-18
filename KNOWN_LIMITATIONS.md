# Known limitations

## Data
- **Current used prices are only what you add.** The shipped real prices are Canadian government auction results
  up to 2025-12-31: as-is, no warranty, no stated condition, mostly business computers and phones. For most
  products they are older than 12 months, so valuations from them are marked historical with confidence at most
  0.35. Console, GPU and many phone models have no matching sales at all and say "insufficient data".
- Comparables mix asking and sold prices; asking prices are down-weighted, not corrected.
- Laptops, desktops, phones and consoles are identity-only: no processor, memory or battery specifications, so
  the app cannot check their internals or compare them beyond price and storage size.
- Category support: GPU, CPU, motherboard, RAM, storage, power supply, case, cooler, monitor, phone and console
  have identification, rules and valuation; evidence is thin outside GPUs, CPUs and business computers. Tablets are
  not supported.
- Hardware specifications are community data (Wikipedia shipped; OpenDB only if you build it locally). Records that contradicted themselves were
  rejected, but errors may remain. The OpenDB licence is non-commercial.
- Performance figures are a theoretical specification index for GPUs and CPUs only, not benchmarks.
- Product search is a word match on names; the 18,000-entry pickers are long lists with a filter box.

## Operations and testing
- The recent-reports list is cached for one second, so a report written by the worker can take up to a second to appear, and a list may show erased data for up to a second.
- Benchmarks are taken on one busy laptop; 10-user analysis latency (p50 526 ms) is higher than in Phase 1 (339 ms) while a single client is unchanged (139 ms). The cause was not isolated.
- The CI workflow has passed once on GitHub (2026-12-18). Mutation testing covers only the six domain packages (67%).
- The shipped catalog is small (about 650 products) because the real motherboard, memory, drive, power-supply and case specifications are CC BY-NC-SA and are not distributed. Builder and compatibility results on those categories use invented DEMO parts unless you build the OpenDB file yourself (`./sl data --with-opendb`, non-commercial use). See `docs/DATA.md`.
- `RealPartsCompatibilityTest` runs no tests unless that file exists; the same rules are tested on DEMO parts.

## Interface
- Product images are original category illustrations, not photographs of the exact model (see `docs/ASSETS.md`).
- The design was reviewed from screenshots (1440, 1280, 820, 390 px; light and dark) and keyboard-driven tests by an AI model, not by a human designer or users. Accessibility is checked with axe (WCAG 2 A and AA) plus scripted keyboard tests for the combobox, dialogs and focus; no screen-reader audit was done.
- Combobox fuzzy matching tolerates one typo and missing spaces; it is not a full fuzzy engine. Long lists are paged (40 at a time), not virtualised.
- The Upgrade advisor cannot auto-fill sockets, chipsets or case sizes because the catalog does not hold them; it shows verified specifications (cores, memory, power) only.
- Watchlist and Portfolio draw a price chart only when enough recorded values exist; at first they show figures only.
- Chart tooltips on touch screens appear on tap/focus of a bar; the data is also in the aria labels.

## Models and heuristics
- Condition, warranty, fault and score weights are hand-set and not validated against real sales.
- Forecasts are a robust linear trend; no seasonality with under two years of data.
- Duplicate-photo detection was measured on synthetic transformations only. 12% crops are mostly missed.
- No visible-damage detection: there is no validated model for it, so the app does not pretend to judge photos.
  Images can never reveal internal damage, battery health or reliability.
- Risk indicators are prompts to check, not accusations. Their absence does not make a listing safe.

## Security and operations
- **Single user, no authentication.** Ports bind to 127.0.0.1 with Host and Origin checks. Do not expose it.
- Local emulators stand in for AWS. Nothing has been deployed to or tested on AWS.
- Queue messages are held in memory; after a queue restart, pending jobs are re-sent after about two minutes.
- OpenTofu is verified against Moto, an emulator, which accepts all six resources including both queues
  (`./sl tofu`, also a CI job). A second plan differs only in JSON whitespace of the queue redrive policy; the
  script fails on any other difference. Nothing has been applied to AWS.
- Uploaded files are checked by content type and size, not scanned for malware.
- The rate limiter lets traffic through when the cache is down.
- The extension is tested as an unpacked MV3 extension in a real Chromium against local test pages (popup,
  extraction, saved list, hand-off, send to backend, missing and malformed pages). Not tested: the toolbar click
  and activeTab grant (the test page is given host permission instead), the image-upload prompt, and any real
  marketplace. **No marketplace compatibility is claimed.**
- The CI workflow lints clean and its jobs were also run locally; it has passed once on GitHub (2026-12-18, six jobs) and has no
  longer history.

## Scale
Load tests ran on one laptop (read throughput after the catalog grew from 427 to 24,790 products is lower than before; see BENCHMARKS.md) with the load generator on the same machine. Extra workers did not add throughput.
Some index partitions would become hot with many users (see [docs/database.md](docs/database.md)).
