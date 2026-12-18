# Data sources

Machine-readable registry: [`data/reference/sources.json`](data/reference/sources.json) (also shown in Settings).
Every record keeps its source; every price keeps its kind (sold or asking), date, condition and source.

## Used in the product
| Source | Licence | Used for | Refresh |
|---|---|---|---|
| GCSurplus "What has Sold" (Government of Canada) | Open Government Licence - Canada | **Completed Canadian auction sales**: 1,181 lots, 2023-01-04 to 2025-12-30. 531 matched to catalog products at confidence 0.85 or higher | `analytics/etl/gcsurplus.py` |
| BuildCores OpenDB (pinned commit 7c3957f) | CC BY-NC-SA 4.0, **non-commercial only** | Specifications of motherboards (3,682), memory (4,438), SSDs (2,419), power supplies (3,284), cases (3,818), coolers (2,438), monitors (3,751), laptops (118), desktops (206) | `analytics/etl/opendb.py` |
| Wikipedia (MediaWiki API) | CC BY-SA 4.0 | GPU and CPU specifications, launch dates and prices; phone and console variants (166) with release dates and storage options | `analytics/etl/wikipedia.py`, `devices.py` |
| Bank of Canada Valet API | Bank of Canada terms, attribution | FX to CAD | Snapshot in `data/reference/fx.json` |
| Your own imports (paste, screenshot, extension list, CSV/JSON) | Yours | Asking or sold prices | Manual, on the Add prices page |
| Synthetic demo generator | This project | **DEMO** prices only, and demo prices for real parts in the builder | `./sl seed` |

What the government sales are and are not: they are real completed sales, but **auction results for surplus sold
as-is without warranty**, mostly business computers and phones, with no stated condition. They are shown as
auction evidence, valued as grade unknown, and flagged on the report. The latest file covers up to 2025-12-31, so
most are older than the 12-month window; the engine then uses them only as a down-weighted historical estimate
(confidence capped at 0.35) and says so. The source files contain staff names and phone numbers; the importer
keeps only title, price, date and province.

Catalog: 24,790 products (24,772 records in the data files plus 18 generic RAM and SSD size classes, 8 and 10, that pool prices for memory and drives sold by type; they are labelled "Any brand" and "not a specific model"). Checked by `scripts/verify_data.py`. Specification data for motherboards, memory, storage, power supplies, cases, coolers and
monitors is real (OpenDB). Laptops, desktops, phones and consoles are mostly **identity only** (model, family,
storage options): they have no processor, battery or screen specifications.

## Investigated and not used
| Source | Finding |
|---|---|
| eBay (Browse API, Marketplace Insights) | Official APIs need a developer account and approval, and sold-item data is restricted to approved partners. The licence page returned HTTP 403 to automated fetch. Not integrated and not worked around. |
| Best Buy Developer API | Terms prohibit price analysis and long caching, and it is US-only and new retail. Not used. |
| Reddit | API access requires approval. Not used. |
| Marketplaces (Kijiji, Facebook, others) | No scraping, no access-control workarounds. |
| Blender Open Data | CC0, but its robots.txt disallows the snapshot path, so it is not fetched automatically. |
| Recall databases | Not integrated. |

Conclusion: no free, permitted feed of current used prices exists. The product works from the 2023-2025 Canadian
auction record plus whatever you collect; with too little evidence it says so and links to the Add prices page.
