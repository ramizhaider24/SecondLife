# Resume evidence

Status: **Full** = built, exercised and verified locally. **Partial** = built with a stated gap.
"Local" throughout: nothing is deployed, and there are no users.

| Technology | What it does here | Source / config | Verified by | Status and limits |
|---|---|---|---|---|
| Java 21 | Domain logic, API, worker | `backend/` | 128 tests | Full |
| Spring Boot 4 | REST, actuator, validation, scheduling | `backend/api`, `backend/worker` | `ApiIT`, `FiltersTest`, e2e | Full |
| REST / OpenAPI | 34 paths, problem responses, idempotency | `docs/api/openapi.json` | `ApiIT`, chaos | Full |
| Python | Analysis service, ETL | `analytics/` | 24 pytest | Full |
| TypeScript / React | 13 pages | `frontend/` | 9 Vitest, 13 Playwright | Full; unit coverage 40% |
| Browser extension (MV3) | Listing import, minimal permissions | `extension/` | 4 tests, extraction run in a real browser | Partial: popup not clicked through |
| DynamoDB Local + AWS SDK | Single-table storage, conditional writes, pagination | `store/`, `infra/tables.json` | `LocalAwsIT` | Full, local emulator only |
| SQS (ElasticMQ) | Jobs, retries, backoff, DLQ, leases | `job/`, `infra/elasticmq.conf` | `JobProcessorTest`, chaos | Full; at-least-once, not exactly-once |
| S3 (SeaweedFS) | Images, imports | `infra/BlobStore` | `LocalAwsIT`, chaos import | Full, local |
| Redis-compatible (Valkey) | Read-through cache, rate limit | `infra/ValkeyCache`, `app/MarketData` | chaos, benchmarks | Full |
| Services / event-driven / distributed | API, worker, analytics, web; queue between them | `ARCHITECTURE.md` | chaos (10 scenarios) | Full on one host |
| Concurrency | Virtual threads with semaphore backpressure | `QueueConsumer` | `QueueConsumerTest` | Full |
| Parallel processing | Multiprocessing image benchmark, batched inference | `analytics/bench` | `reports/vision.json` | Partial: benchmark, not in the service path |
| ETL / data modelling | Catalog from Wikipedia with validation and quality report | `analytics/etl` | `test_etl` | Full; GPUs and CPUs |
| Machine learning | Huber trend, IsolationForest anomalies, backtest | `analytics/app/forecast.py` | `test_forecast` | Partial: demo data only, no trained price model |
| PyTorch | MobileNetV3 image embeddings (pretrained, CPU) | `analytics/app/vision.py` | tests, benchmark | Full for inference; nothing trained |
| OpenCV | Blur/quality checks, perceptual hash | `vision.py` | tests, benchmark | Full; synthetic evaluation |
| Forecasting | Scenarios with ranges versus naive baseline | `forecast.py` | `test_forecast` | Partial: unvalidated on real prices |
| Optimisation (OR-Tools) | Budget PC builder | `optimizer.py` | brute-force oracle + Hypothesis | Full; demo supporting parts |
| Docker / Compose | Multi-stage, limits, health checks, one command | `docker-compose*.yml`, `sl` | fresh `./sl down && ./sl up` | Full |
| IaC (OpenTofu) | Table, queues, bucket | `infra/tofu` | `./sl tofu` | Partial: queues plan-only, one known diff |
| CI/CD (GitHub Actions) | Build, test, e2e | `.github/workflows/ci.yml` | actionlint only | **Proposed**: never executed |
| Prometheus / Grafana | Metrics, dashboard, 6 alerts | `infra/observability` | targets up, promtool tests | Full; dashboard not load-reviewed |
| OpenTelemetry / Jaeger | Traces across the queue | `SqsJobQueue`, `JobProcessor` | multi-service traces queried | Full |
| Fault tolerance | Idempotency, leases, sweeper, degradation | `JobService` | chaos, postmortems | Full locally |
| Profiling / load testing | JFR, k6, before and after | `load/`, `BENCHMARKS.md` | `reports/bench` | Full; one machine |
| JUnit / Testcontainers | Unit and integration | `backend/*/src/test` | 128 tests | Full. No Mockito: hand-written in-memory fakes instead |
| Property-based testing | jqwik, Hypothesis | tests | found a real bug | Full |
| Mutation testing | PIT | `common/pom.xml` | 65% killed | Full for domain packages |
| Playwright / accessibility | e2e with axe | `frontend/e2e` | 13 pass | Full (automated checks only) |

## Resume bullets (each supported above)
- Built a local-first used-electronics valuation platform (Java 21/Spring Boot, Python/FastAPI, React/TypeScript)
  that prices listings from comparables with explainable condition adjustments and reports insufficient evidence
  instead of guessing.
- Designed an at-least-once job pipeline on SQS-compatible queues with idempotent workers, leases, backoff and a
  dead-letter queue; verified it with 10 failure-injection scenarios, which exposed and led to fixing queue loss
  on broker restart.
- Profiled with JFR and distributed tracing and batched about 46 cache reads into two, cutting the valuation step
  from 29 ms to 7 ms (end-to-end latency stayed database-bound).
- Added duplicate-photo detection combining perceptual hashing and MobileNetV3 embeddings, raising recall from
  0.68 to 0.91 at no observed false positives on a 120-image synthetic benchmark.
- Tested with 128 Java tests (including Testcontainers and property-based), Playwright with accessibility checks,
  and mutation testing; a property test caught an order-dependent valuation bug.

**Do not claim:** AWS deployment, production traffic, users, real market data accuracy, GPU acceleration,
exactly-once delivery, a running CI pipeline, or support for categories beyond GPUs and CPUs.
