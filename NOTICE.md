# Notices and data licences

## What is under which licence
| Part | Licence |
|---|---|
| **Application source code**: `backend/`, `frontend/src`, `frontend/e2e`, `analytics/` (code and tests), `extension/`, `infra/`, `scripts/`, `load/`, `sl`, `docker-compose*.yml`, `.github/` and the documentation I wrote | **MIT** (see `LICENSE`) |
| **Data files** in `data/` | Not covered by the MIT licence. Each file keeps the licence of its source (table below). |
| Wordmark, illustrations and icons | Drawn for this project; MIT, same as the code |
| Third-party packages and fonts | Their own licences (below) |

The MIT licence covers only what the authors wrote. It does not relicense any data, and it does not extend
to anything you generate locally from third-party sources.

## Data shipped in `data/`
| Files | Source | Licence | Required credit |
|---|---|---|---|
| `data/catalog/products.json`, `devices.json` | Wikipedia contributors (MediaWiki API; revision ids are stored on every record) | **CC BY-SA 4.0** (share-alike applies to these files) | Wikipedia contributors, CC BY-SA 4.0, https://creativecommons.org/licenses/by-sa/4.0/. Changes: tables parsed into fields. |
| `data/market/gcsurplus.json`, `business-products.json` | GCSurplus "What has Sold", Government of Canada | Open Government Licence - Canada | Contains information licensed under the Open Government Licence - Canada (https://open.canada.ca/en/open-government-licence-canada). Only title, price, date and province are kept. |
| `data/reference/fx.json` | Bank of Canada Valet API | Bank of Canada terms | Bank of Canada |
| `data/demo/parts.json`, `data/demo/parts-catalog.json` and everything the demo seeder creates | This project | Synthetic, invented, always labelled DEMO. MIT. | none |

## Restricted data that is NOT in this repository
**BuildCores OpenDB** (https://github.com/buildcores/buildcores-open-db) is licensed **CC BY-NC-SA 4.0**:
non-commercial, share-alike. Earlier development used a converted copy of it (`data/catalog/hardware.json`,
about 24,000 motherboards, memory, drives, power supplies, cases, coolers, monitors, laptops and desktops). That
file, its quality report and every earlier copy have been **removed from the published repository and from its
entire Git history**. The repository contains no OpenDB records.

The application runs without it. Motherboards, memory, drives, power supplies and cases are then represented by a
few invented DEMO parts (`data/demo/parts-catalog.json`) plus generic memory and drive size classes.

If you want the real specifications for **non-commercial** use, build the file yourself:
```bash
./sl data --with-opendb      # clones OpenDB at the pinned commit and converts it; the output is git-ignored
```
Anything you generate that way stays under CC BY-NC-SA 4.0. Do not commit it, redistribute it except under that
licence, or use the application with it commercially. Credit text to use:
"Data from BuildCores OpenDB (https://github.com/buildcores/buildcores-open-db), licensed under CC BY-NC-SA 4.0.
Source release: 7c3957f. Changes: records converted to SecondLife's product format; specifications normalised
(units, socket and memory names); records without a usable model name dropped; no values invented."

Licence statements were re-checked on 2026-12-18 against the upstream README and NOTICE at the pinned commit
`7c3957f65455f6b6cbdaff3e1d40814add60c616`. The builder screenshots, which listed OpenDB part names, were removed
from the Git history and regenerated with the invented DEMO parts; other screenshots show GPUs, CPUs, phones and demo data.

## Software and assets
- Geist and Geist Mono fonts: SIL Open Font License 1.1 (via `@fontsource-variable/*`).
- Illustrations, icons and the wordmark: drawn for this project (MIT).
- Frontend npm packages (checked by `node scripts/licenses.mjs frontend`, 293 installed): MIT, ISC, BSD, Apache-2.0,
  OFL-1.1, 4 packages under MPL-2.0 (file-level copyleft, used unmodified), CC-BY-4.0, BlueOak, 0BSD. No GPL, LGPL,
  AGPL or non-commercial licence.
- Java direct dependencies (Spring Boot, AWS SDK v2, Jedis, Micrometer, OpenTelemetry API, springdoc, Jackson) are
  Apache-2.0 or MIT by their upstream declarations; this was read from the poms, not machine-verified. jqwik
  (EPL-2.0) and Testcontainers (MIT) are test-only.
- Python dependencies are listed in `analytics/requirements.txt`; their licences were not machine-audited.
