# Data: what ships, what does not, and how to rebuild it

## Demonstration mode (the default for a fresh clone)
A fresh clone starts and works with no download and no restricted data:

| Content | Where it comes from | Licence |
|---|---|---|
| 427 GPUs and CPUs, 166 phones and consoles | Wikipedia, committed in `data/catalog/` | CC BY-SA 4.0 |
| 1,181 Canadian government auction sales (2023-01-04 to 2025-12-30), 25 business-computer identities | GCSurplus, committed in `data/market/` | Open Government Licence - Canada |
| 13 invented parts (boards, memory, drives, power supplies, cases) | `data/demo/parts-catalog.json` | Synthetic, MIT, every name starts with `DEMO` |
| 18 generic memory and SSD size classes | generated in code (`ProductCatalog.genericParts`) | MIT |
| Prices for the demo | `./sl seed` writes invented prices, always labelled `DEMO` | Synthetic |

With the shipped data the builder, compatibility checks and upgrade advisor work on the DEMO parts and on the
Wikipedia GPUs and CPUs. Real motherboard, memory, drive, power-supply and case specifications are **not** shipped.

## Rebuilding the data files
```bash
./sl data                 # Wikipedia + GCSurplus, from their public sources
./sl data --with-opendb   # also BuildCores OpenDB (CC BY-NC-SA 4.0, non-commercial use only)
python3 -I scripts/verify_data.py
```
`scripts/regenerate_data.sh` runs each converter in the analytics container, writes into `DATA_DIR` (default
`./data`; point it at a copy to try it safely) and never uses a marketplace. Verified on 2026-12-18:
- Wikipedia: regenerated GPUs, CPUs and devices are record-for-record identical to the committed files.
- GCSurplus: regenerated sales, filtered to 2023-01-01 and later, equal the committed 1,181 lots, and the 25
  business-computer identities derived from them are identical. (The publisher's server stopped answering from
  here partway through the day, so the final converter change, which skips download files older than 2023, was
  checked offline against the first full download rather than re-downloaded.)
- OpenDB: converted from the pinned commit `7c3957f`; checked with `scripts/verify_data.py` (its checks run only
  when the file is present).

`./sl data --with-opendb` writes `data/catalog/hardware.json` and `hardware-quality.json`. Both are listed in
`.gitignore`, and `scripts/verify_data.py` fails if either is ever tracked or if a tracked file contains OpenDB
records. Anything built from OpenDB stays CC BY-NC-SA 4.0; see `NOTICE.md`.

## Tests and the optional dataset
`RealPartsCompatibilityTest` checks platform rules on real OpenDB parts and runs only when
`data/catalog/hardware.json` exists (otherwise it is aborted before its tests start and Maven reports 0 tests for the class). The same rules are
checked on the DEMO parts by `DemoPartsCompatibilityTest`, which always runs.

## Snapshot caveats
- Prices are historical government auction results, not today's market; the app labels them and decays them by age.
- Wikipedia figures are theoretical specifications. There are no measured benchmarks in the data.
