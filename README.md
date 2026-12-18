# SecondLife

[![CI](https://github.com/ramizhaider24/SecondLife/actions/workflows/ci.yml/badge.svg)](https://github.com/ramizhaider24/SecondLife/actions/workflows/ci.yml)
[![Licence: MIT](https://img.shields.io/badge/code-MIT-blue.svg)](LICENSE)
[![Showcase](https://img.shields.io/badge/showcase-GitHub%20Pages-informational.svg)](https://ramizhaider24.github.io/SecondLife/)

**Know what it's worth before you buy it.** A local, $0 valuation and purchasing-intelligence app for used PC
hardware and phones. Paste a listing and get a fair price with its evidence, an explainable 0–100 deal score, risk
indicators, an inspection checklist that updates the price, and what to offer.

![Purchasing report on demo data](docs/screenshots/report.png)

> **Every price in these screenshots is synthetic demo data**, labelled `DEMO` in the app. The real prices that
> ship are Canadian government auction results up to 2025: historical, as-is sales, not today's market.
> There is no hosted service, no cloud deployment and no users. It runs on your computer.

## Run it
Needs only Docker (about 4 GB of memory for the stack). No account, no API key, no download of restricted data.

```bash
git clone https://github.com/ramizhaider24/SecondLife.git && cd SecondLife
./sl up      # builds and starts everything; first build takes several minutes
./sl seed    # loads clearly labelled DEMO prices
```
Open http://127.0.0.1:8088, turn on demonstration data in Settings, and analyze a listing.
API docs: http://127.0.0.1:8080/api/docs. `./sl up --observability` adds Prometheus, Grafana and Jaeger.
Everything binds to `127.0.0.1`.

Browser extension: open `chrome://extensions`, enable Developer mode, **Load unpacked**, choose `extension/`.

## What it does
| | |
|---|---|
| **Analyze** | Paste a listing, upload a screenshot (OCR) or look a product up. The text is matched to a catalog, look-alike variants are kept apart, and you confirm the match before anything is priced. |
| **Value** | Fair value from comparable sales with outlier removal and recency weighting, adjusted for condition; or an honest "not enough data". Sold, asking and auction evidence are kept separate. |
| **Decide** | Deal score with its breakdown, a price distribution of every comparable, a waterfall from market baseline to fair value, opening / target / walk-away prices, risk indicators, and an inspection assistant whose answers move the price. |
| **Compare** | Rank several pasted listings against each other; compare hardware side by side; best value per dollar by *theoretical index* (never presented as a benchmark). |
| **Plan** | Upgrade advisor, PC builder (OR-Tools constraint solver, compatibility checks), used-versus-new ownership cost. |
| **Track** | Price history with forecast and backtest, anomalies, watchlist alerts, portfolio and selling advice. |
| **Collect prices** | Paste search results, a screenshot, or the extension's saved list; rows are matched, de-duplicated and reviewed before saving. Nothing is scraped. |

<table>
<tr>
<td width="50%"><img src="docs/screenshots/landing.png" alt="Landing page: paste a listing, upload a screenshot or look up a product"><br><sub>The analyzer is the front page.</sub></td>
<td width="50%"><img src="docs/screenshots/compare.png" alt="Side-by-side comparison with best value highlighted"><br><sub>Compare: best value highlighted per row.</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/rankings.png" alt="Best value buying guide"><br><sub>Best value: performance per dollar, with a "not a benchmark" notice.</sub></td>
<td><img src="docs/screenshots/builder.png" alt="PC builder with budget and compatibility"><br><sub>PC builder (invented DEMO parts).</sub></td>
</tr>
<tr>
<td><img src="docs/screenshots/upgrade.png" alt="Guided upgrade advisor"><br><sub>Guided upgrade advisor.</sub></td>
<td><img src="docs/screenshots/operations.png" alt="Operations console: services, queues, latency"><br><sub>Operations console, kept visually separate from the product.</sub></td>
</tr>
</table>

A [recorded walkthrough](docs/demo.webm) and the [static showcase page](https://ramizhaider24.github.io/SecondLife/) (also in `docs/index.html`) show it without running anything.

## Architecture
```mermaid
flowchart LR
  B[Browser / extension] -->|:8088| W[web: nginx + React]
  W -->|/api| A[api: Spring Boot]
  A -->|jobs| Q[(ElasticMQ / SQS API)]
  Q --> K[worker: Spring Boot]
  A & K --> D[(DynamoDB Local)]
  A & K --> C[(Valkey)]
  A & K --> S[(SeaweedFS / S3 API)]
  A & K -->|HTTP| P[analytics: FastAPI<br/>OR-Tools, sklearn, OpenCV, PyTorch, Tesseract]
```
Domain logic (valuation, matching, scoring, compatibility) is plain Java in `backend/common`, shared by the API and
the worker and testable without Spring. Slow work goes through a queue with at-least-once delivery, idempotency
keys, leases, retries and a dead-letter queue (not exactly-once). Python is used where the libraries are: the
solver, forecasting and vision. Infrastructure is described in OpenTofu and verified against local emulators only;
nothing has been applied to AWS. More: [ARCHITECTURE.md](ARCHITECTURE.md), [decisions](DECISIONS.md),
[database](docs/database.md), [events](docs/events.md), [OpenAPI](docs/api/openapi.json).

**Built with:** Java 21, Spring Boot 4, Python FastAPI, React 19, TypeScript, Vite, Tailwind, DynamoDB Local,
ElasticMQ, Valkey, SeaweedFS, Docker Compose, OpenTofu, OpenTelemetry, Prometheus, Grafana, Jaeger, Playwright, k6.

## Measured, on one laptop
2026-12-18, Docker Desktop VM, JVM warm, 10 virtual users, 60 s. Full method, hardware and caveats in
[BENCHMARKS.md](BENCHMARKS.md); these compare changes on one machine and are not capacity claims.

| | Result |
|---|---|
| Read mix (search, product, compare, recent reports) | 3,633 req/s, p50 2.1 ms, p95 5.1 ms |
| One analysis, submit to finished, one client | p50 139 ms, p95 182 ms |
| One analysis at 10 concurrent users | p50 526 ms, p95 740 ms (slower than an earlier run; cause not isolated, see limitations) |
| Failure injection | 10 of 10 scenarios pass (worker killed mid-job, queue restart, poison job, database / cache / analytics down, ...) |
| Mutation score, domain packages | 67% of 791 mutants killed |
| Line coverage, domain library (`backend/common`) | 82% |

## Develop
| Command | Does |
|---|---|
| `./sl test` | Backend (JUnit, Testcontainers, jqwik), analytics (pytest), frontend (Vitest), extension |
| `./sl e2e` | Playwright + axe against the running app |
| `./sl data [--with-opendb]` | Rebuild the data files from public sources ([docs/DATA.md](docs/DATA.md)) |
| `./sl bench` | k6 load test |
| `./sl chaos` | Failure injection (erases local data) |
| `./sl tofu` | Applies the OpenTofu module to local emulators, checks for drift, destroys it |
| `python3 -I scripts/verify_data.py` | Data quality and licence checks |
| `./sl down` | Stop; data volumes are kept |

CI (`.github/workflows/ci.yml`) runs the same suites on GitHub Actions: backend, analytics, web, infrastructure,
data and licence checks, and the browser tests. All six jobs passed on its first GitHub run (2026-12-18).

## Limitations
Single user on one computer; no authentication. Prices are historical government auction results, condition is
not stated in them, and demo prices are invented. The shipped catalog is small (about 650 products) because the
real motherboard, memory, drive and case specifications are non-commercial data that is not distributed here.
Read [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md) before trusting a number.

## How it was built
Designed and directed by Ramiz Haider and implemented with Claude Code (Anthropic's AI coding assistant), which wrote
most of the code, tests and documentation. Commits carry a `Co-Authored-By: Claude` trailer. Test results, benchmarks
and screenshots in this repository were produced by running the code, and what has not been verified (for example
manual screen-reader testing) is listed in [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md).

## Licence
The **source code is MIT** ([LICENSE](LICENSE)). The **data is not**: Wikipedia-derived files are CC BY-SA 4.0,
GCSurplus sales are under the Open Government Licence - Canada, and the optional BuildCores OpenDB specifications
(CC BY-NC-SA 4.0, non-commercial) are **not included**; you can build them locally for non-commercial use. Fonts and
packages keep their own licences. See [NOTICE.md](NOTICE.md), [DATA_SOURCES.md](DATA_SOURCES.md) and
[docs/DATA.md](docs/DATA.md).

## More documentation
[Test report](docs/testing.md) · [Design](docs/design.md) · [Assets](docs/ASSETS.md) · [Failure write-ups](docs/postmortems/) ·
[Runbooks](docs/runbooks/) · [Evidence matrix](RESUME_EVIDENCE.md) · [Progress](PROGRESS.md) · [Publishing checklist](docs/PUBLISHING.md)
