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
| 10 | No used-price feed | None found that is free and permitted. Comparables come from user imports; demo data is synthetic and isolated. |
| 11 | jqwik pinned to 1.9.3 | Later releases are reported to print instructions aimed at AI coding tools; the pin avoids them. |
| 12 | Duplicate photo = hash match or embedding match | [ADR 4](docs/adr/0004-duplicate-thresholds.md). |
| 13 | Trace context carried in a queue message attribute | The Java agent alone did not link worker spans to the request. |
| 14 | Queues declared in the ElasticMQ config as well as `tables.json` | Found by failure testing: in-memory queues vanished on restart. |
| 15 | OpenTofu checks table and bucket; queues are plan-only | ElasticMQ does not satisfy the AWS provider's read-back. |

ADRs: [docs/adr](docs/adr/).
