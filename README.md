# SecondLife

**Know what it's worth before you buy it.** A local, $0 valuation and purchasing-intelligence app for used PC
hardware: paste a listing and get a fair price with its evidence, an explainable 0–100 deal score, risk
indicators, an inspection checklist that updates the price, and what to offer.

![Purchasing report on demo data](docs/screenshots/report.png)

*Screenshot uses synthetic demo prices. The real prices that ship are Canadian government auction results up to 2025, which are historical for most products.*

## Run it
Needs only Docker (about 4 GB of memory for the stack).

```bash
./sl up
```
```bash
./sl seed
```

Open http://127.0.0.1:8088, turn on demonstration data in Settings, and analyze a listing.
API docs: http://127.0.0.1:8080/api/docs. Add `--observability` to `./sl up` for Prometheus, Grafana and Jaeger.

Browser extension: open `chrome://extensions`, enable Developer mode, **Load unpacked**, choose `extension/`.

## What it does
- Import by paste, manual entry, screenshot/photo (OCR), CSV/JSON comparables, or the extension.
- Match text to a 24,790-product catalog (GPUs, CPUs, motherboards, memory, storage, power supplies, cases, coolers, monitors, phones, consoles, business computers), keeping look-alike variants apart.
- Collect prices by pasting search results, a screenshot or the extension's saved list; rows are matched, de-duplicated and reviewed before saving.
- Value from comparables with outlier removal and recency weighting, or say there is not enough data.
- Rank several pasted listings against each other on the Compare listings page.
- Compare hardware, advise upgrades, build a PC within budget (OR-Tools), compare used with new.
- Price history, forecast with backtest, anomalies, watchlist alerts, portfolio and selling advice.

## Built with
Java 21 and Spring Boot 4 (API and worker), Python FastAPI (OR-Tools, scikit-learn, OpenCV, PyTorch,
Tesseract), React and TypeScript, DynamoDB Local, ElasticMQ, Valkey, SeaweedFS, Docker Compose, OpenTofu,
OpenTelemetry, Prometheus, Grafana, Jaeger.

## Develop
| Command | Does |
|---|---|
| `./sl test` | Backend (JUnit, Testcontainers, jqwik), analytics (pytest), frontend (Vitest), extension |
| `./sl e2e` | Playwright + axe against the running app |
| `./sl bench` | k6 load test |
| `python3 -I scripts/verify_data.py` | Data quality and licence checks |
| `./sl chaos` | Failure injection (erases local data) |
| `./sl tofu` | Applies the OpenTofu module (table, bucket, queues) to local emulators, checks for drift, destroys it |
| `./sl down` | Stop; data volumes are kept |

## Documentation
[Architecture](ARCHITECTURE.md) · [Database](docs/database.md) · [Events](docs/events.md) ·
[API](docs/api/openapi.json) · [Decisions](DECISIONS.md) · [Data sources](DATA_SOURCES.md) ·
[Benchmarks](BENCHMARKS.md) · [Limitations](KNOWN_LIMITATIONS.md) · [Test report](docs/testing.md) ·
[Failure tests](docs/postmortems/) · [Runbooks](docs/runbooks/) · [Evidence](RESUME_EVIDENCE.md) ·
[Design](docs/design.md) · [Assets](docs/ASSETS.md) · [Notices](NOTICE.md) · [Publishing checklist](docs/PUBLISHING.md) ·
[Demo video](docs/demo.webm) · [Static showcase](docs/index.html)

## Scope
Single user on one computer; no authentication; nothing deployed to any cloud. Read
[the limitations](KNOWN_LIMITATIONS.md) before trusting a number.

Data and licences: see [NOTICE.md](NOTICE.md). Wikipedia (CC BY-SA 4.0), BuildCores OpenDB (CC BY-NC-SA 4.0, non-commercial use only) and GCSurplus sales (Open Government Licence - Canada). See [DATA_SOURCES.md](DATA_SOURCES.md).
