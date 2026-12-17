# Data sources

Machine-readable registry: [`data/reference/sources.json`](data/reference/sources.json) (also shown in Settings).

| Source | Licence | Used for | Refresh |
|---|---|---|---|
| Wikipedia GPU/CPU tables (MediaWiki API) | CC BY-SA 4.0 | Specifications, launch dates, US launch prices | `python analytics/etl/wikipedia.py` |
| Bank of Canada Valet API | Bank of Canada terms, attribution | FX to CAD | Snapshot in `data/reference/fx.json` |
| User imports | The user's | Comparable prices and listings | Manual |
| Synthetic demo generator | This project | **DEMO** prices only | `./sl seed` |

Catalog: 427 products (NVIDIA 47, AMD 48, Intel 8 GPUs; AMD 112, Intel 212 CPUs). Field completeness and the
page revision used are in [`data/catalog/quality-report.json`](data/catalog/quality-report.json). Notably, only
54% of CPUs have a launch date and 69% a launch price.

Specification data derived from Wikipedia is available under CC BY-SA 4.0; each record keeps its source page.

## Deliberately not used
- **Marketplaces** (eBay, Kijiji, Facebook and others): no scraping, no access-control workarounds.
- **Blender Open Data**: CC0, but its robots.txt disallows the snapshot path, so it is not fetched automatically.
- **Real used-price feeds**: none found that is free and permitted. The app therefore ships without real prices
  and says "insufficient data" until you add comparables.
- **Recall databases**: not integrated.

Motherboard, RAM, storage, PSU and case records used by the builder are fictional demo parts
(`data/demo/parts.json`), labelled in the interface.
