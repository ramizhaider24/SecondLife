# Decisions

| # | Decision | Why / trade-off |
|---|---|---|
| 1 | Everything builds and runs in Docker | Host has no JDK; PyTorch ships no wheels for Intel macOS on current Python. One toolchain, reproducible. |
| 2 | Java 21 + Spring Boot 4, Maven modules `common`, `api`, `worker` | Shared domain logic without a service per feature. |
| 3 | Valuation/score/compatibility are plain Java in `common` | Testable and mutation-testable; used synchronously and by jobs. |
| 4 | Python FastAPI service for OR-Tools, OpenCV, OCR, PyTorch, scikit-learn | Ecosystem fit; called over HTTP. |
| 5 | DynamoDB single table + one GSI, defined in `infra/tables.json` | One source of truth for OpenTofu and tests. |
| 6 | ElasticMQ, Valkey, SeaweedFS | Free and local. SeaweedFS over MinIO, whose community edition is no longer maintained. |
| 7 | No authentication; ports bound to 127.0.0.1, Host/Origin checks | Single local user. Multi-user access would need auth first. |
| 8 | Specs from Wikipedia (CC BY-SA 4.0) via the MediaWiki API | Legal and attributable. Performance metrics are theoretical and labelled so. |
| 9 | Blender Open Data is not fetched automatically | CC0, but robots.txt disallows `/snapshots/`; users can download it and import. |
| 10 | Real prices from the Canadian government auction record, not a feed | No free permitted current feed exists (eBay, Best Buy, Reddit refused or restricted). GCSurplus results are real completed sales under the Open Government Licence but are auction, as-is and mostly older than 12 months: shown as auction evidence, grade unknown, historical confidence cap. |
| 11 | jqwik pinned to 1.9.3 | Later releases are reported to print instructions aimed at AI coding tools; the pin avoids them. |
| 12 | Duplicate photo = hash match or embedding match | [ADR 4](docs/adr/0004-duplicate-thresholds.md). |
| 13 | Trace context carried in a queue message attribute | The Java agent alone did not link worker spans to the request. |
| 14 | Queues declared in the ElasticMQ config as well as `tables.json` | Found by failure testing: in-memory queues vanished on restart. |
| 15 | OpenTofu verified on Moto, with a drift check | ElasticMQ omitted attributes the AWS provider waits for; Moto accepts all resources. The two queues differ on a second plan only in JSON whitespace, which the check tolerates and nothing else. |
| 16 | Specs from OpenDB, non-commercial | Only broad, structured, openly licensed hardware data found; records contradicting their own names are rejected. Licence limits the project to non-commercial use. |
| 17 | Unknown condition lowers confidence | Unknown is not treated as good: range widens to Fair and confidence is capped at 0.55. |
| 18 | Catalog search by one scan of a name index | Streams over 25,000 products were ten times slower; equivalence to a plain scan is tested. |

ADRs: [docs/adr](docs/adr/).
| 19 | Cache the recent-reports page for 1 s | Profiling the read mix showed `/reports` cost about 13 ms of a 5 ms average (a database query and parsing ten full reports); every other endpoint was 1 to 4 ms. A 1 s cache cut it to about 3 ms. Reports written by the worker can appear up to 1 s late. |
| 20 | Shortlist ranking in the browser | Comparing several pasted listings needs no new server logic; the existing parse and analysis endpoints are reused. |
| 21 | MIT for the code; no OpenDB data in the repository | OpenDB is CC BY-NC-SA 4.0, so shipping the converted file would make it non-commercial share-alike data inside an MIT repository. It was removed from every commit (history rewritten with `git filter-branch` before any publication; nothing had been pushed). A small invented DEMO parts set keeps the builder working, and `./sl data --with-opendb` rebuilds the real file locally for non-commercial use. |
| 22 | The reports cache is its own class (`TtlCache`) | It was inline in the controller and could not be tested without a clock; it now has tests for expiry, invalidation, failure, and concurrent single-flight loading. |
