# Notices and data licences

The source code in this repository has **no licence file yet**: the owner has not chosen one (see
`docs/PUBLISHING.md`). The data and third-party material below keep their own licences regardless.

## Data included in `data/`
| Files | Source | Licence | Required credit |
|---|---|---|---|
| `data/catalog/hardware.json` | BuildCores OpenDB, commit `7c3957f65455f6b6cbdaff3e1d40814add60c616` | **CC BY-NC-SA 4.0** (non-commercial, share-alike) | Data from BuildCores OpenDB (https://github.com/buildcores/buildcores-open-db), licensed under CC BY-NC-SA 4.0. Source release: 7c3957f. Changes: records converted to SecondLife's product format; specifications normalised (units, socket and memory names); records without a usable model name dropped; no values invented. |
| `data/catalog/products.json`, `devices.json` | Wikipedia contributors (MediaWiki API; revision ids are stored on every record) | CC BY-SA 4.0 | Wikipedia contributors, CC BY-SA 4.0, https://creativecommons.org/licenses/by-sa/4.0/. Changes: tables parsed into fields. |
| `data/market/gcsurplus.json`, `business-products.json` | GCSurplus "What has Sold", Government of Canada | Open Government Licence - Canada | Contains information licensed under the Open Government Licence - Canada (https://open.canada.ca/en/open-government-licence-canada). Only title, price, date and province are kept. |
| `data/reference/fx.json` | Bank of Canada Valet API | Bank of Canada terms | Bank of Canada |
| `data/demo/parts.json` and everything the demo seeder creates | This project | Synthetic, always labelled DEMO | none |

**Publishing consequence:** because `hardware.json` is an adaptation of CC BY-NC-SA data, publishing it makes it
available under CC BY-NC-SA 4.0 (non-commercial). Code under a permissive licence can sit beside it, but the data
files are not covered by that code licence. Any commercial use needs a separate grant from BuildCores.
Alternatively, publish without `hardware.json` and regenerate it with `analytics/etl/opendb.py`.

Re-checked 2026-12-18 against the upstream `README.md` and `NOTICE.md` at the pinned commit: the licence applies to
the whole dataset, including existing records. The two licence statements are consistent with `data/reference/sources.json`.

## Software and assets
- Geist and Geist Mono fonts: SIL Open Font License 1.1 (via `@fontsource-variable/*`).
- Illustrations, icons and the wordmark: drawn for this project.
- Frontend npm packages (checked by `node scripts/licenses.mjs frontend`, 293 installed): MIT, ISC, BSD, Apache-2.0,
  OFL-1.1, 4 packages under MPL-2.0 (file-level copyleft, used unmodified), CC-BY-4.0, BlueOak, 0BSD. No GPL, LGPL,
  AGPL or non-commercial licence.
- Java direct dependencies (Spring Boot, AWS SDK v2, Jedis, Micrometer, OpenTelemetry API, springdoc, Jackson) are
  Apache-2.0 or MIT by their upstream declarations; this was read from the poms, not machine-verified. jqwik
  (EPL-2.0) and Testcontainers (MIT) are test-only.
- Python dependencies are listed in `analytics/requirements.txt`; their licences were not machine-audited.
