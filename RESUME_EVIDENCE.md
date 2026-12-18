# Resume evidence

Status key: **A** fully implemented and tested; **B** implemented but partially verified; **C** configured but not
executed; **D** not implemented. "Local" throughout: nothing is deployed, and there are no users.

| Area | What it does here | Source / config | Verified by | Status | Limits |
|---|---|---|---|---|---|
| Java 21 / Spring Boot 4 | Domain logic, REST API, worker | `backend/` | 174 JVM tests, e2e | A | |
| Valuation engine v2 | Condition-adjusted, recency-weighted, outlier-robust, evidence-aware, confidence | `valuation/` | unit, property, `EvidenceTest` | A | Weights hand-set, not validated on real sales |
| Real price evidence | 531 Canadian government auction sales matched to products | `analytics/etl/gcsurplus.py`, `app/PublicSales.java` | `test_ingestion`, spot checks via preview | B | Auction, as-is, no condition; mostly older than 12 months |
| Real specifications (optional, not distributed) | Converter for ~24k OpenDB records (motherboard, RAM, storage, PSU, case, cooler, monitor); the data itself is CC BY-NC-SA and is not in the repository | `analytics/etl/opendb.py` | `test_ingestion`; `RealPartsCompatibilityTest` (runs only after `./sl data --with-opendb`) | B | Non-commercial licence; builder validated on few hand-built configs; the shipped repo uses invented DEMO parts instead |
| Categories | Every category except tablets: identified, specified, valued, with checklists | `catalog/`, `category-rules.json` | `SkuMatcherTest`, `ProductMatcherTest` | B | Laptops, desktops, phones, consoles identity-only; thin price evidence |
| Price collection | Paste, screenshot OCR, extension list, review, de-duplication | `Collect.tsx`, `ComparableText` | `ComparableTextTest`, `ComparableImportTest`, e2e | A | |
| Browser extension (MV3) | Extract, save list, hand off | `extension/` | 5 unit, 3 in real Chromium | B | No toolbar/activeTab test; **no marketplace compatibility claimed** |
| Python services | Analysis, OR-Tools builder, forecast, vision | `analytics/` | 28 pytest | A | |
| TypeScript / React | 17 pages, design system, accessible combobox, SVG charts | `frontend/` | 10 Vitest, 15 Playwright with axe, 4 keyboard tests | A | No screen-reader audit; unit coverage 32% (most UI is covered by browser tests) |
| DynamoDB Local / SQS (ElasticMQ) / S3 (SeaweedFS) / Valkey | Storage, jobs with retries and DLQ, blobs, cache | `store/`, `job/`, `infra/` | `LocalAwsIT`, chaos (Phase 1) | A | Local emulators; at-least-once, not exactly-once |
| Fault tolerance | Idempotency, leases, sweeper, degradation | `JobService` | 10 chaos scenarios, re-run 2026-12-18, all pass | A | Local emulators only |
| Concurrency / parallelism | Virtual threads with backpressure; multiprocessing benchmark | `QueueConsumer`, `analytics/bench` | unit, `reports/vision.json` | B | Benchmark not in the service path |
| Machine learning / PyTorch / OpenCV | Huber trend, IsolationForest, MobileNetV3 embeddings, perceptual hash | `analytics/app` | pytest, synthetic benchmark | B | No trained price model; unvalidated on real prices |
| Docker / Compose | Multi-stage images, limits, health checks | `docker-compose*.yml`, `sl` | `./sl up`, Trivy (Phase 1) | A | |
| IaC (OpenTofu) | Table, bucket, 2 queues, DLQ | `infra/tofu` | `./sl tofu` on Moto: 6 applied, drift check, destroyed | B | Emulator only; never applied to AWS |
| CI/CD (GitHub Actions) | Build, test, e2e, infrastructure jobs | `.github/workflows/ci.yml` | actionlint; run on GitHub 2026-12-18: all 6 jobs passed | A | One run; Pages deploy needed a re-run on first publish |
| Observability | Prometheus, Grafana, 6 alerts, OpenTelemetry, Jaeger | `infra/observability` | promtool tests, traces queried (Phase 1) | B | Optional profile |
| Profiling / load testing | JFR, k6, before/after | `load/`, `BENCHMARKS.md` | `reports/bench` | B | One machine, not idle. Phase 2 read drop traced to the reports list, not the catalog; fixed (3,633 req/s warm) |
| Testing | JUnit, jqwik, Hypothesis, Playwright, PIT | tests | counts in `docs/testing.md` | A | Re-run in the final cycle: mutation 67%, JVM `common` coverage 82% |
| Data quality and licences | Identity, licence, plausibility and personal-data checks on every data file | `scripts/verify_data.py`, `NOTICE.md` | run, all pass | A | Plausibility ranges are mine; community data is not independently validated |
| Technology audit | Each technology named here has a file that proves it | `scripts/tech_audit.py`, `reports/tech-audit.json` | run, 38 of 38 | A | Presence, not quality |
| Visible-damage detection | | | | D | No validated model |
| AWS deployment, real users, GPU acceleration, exactly-once, recall data | | | | D | |

## Resume bullets (each supported above)
- Built a local-first used-electronics valuation platform (Java 21/Spring Boot, Python/FastAPI, React/TypeScript)
  that prices listings from comparables with explainable condition adjustments and reports insufficient evidence
  instead of guessing; unknown condition lowers confidence rather than counting as good.
- Built a 649-product catalog from open data (427 GPUs and CPUs and 166 phone and console variants from Wikipedia,
  CC BY-SA; an optional converter for about 24,000 CC BY-NC-SA hardware specifications that is not distributed) and 531 Canadian government auction sales matched to products, after investigating and
  declining eBay, Best Buy and Reddit data for licensing and access reasons.
- Designed an at-least-once job pipeline on SQS-compatible queues with idempotent workers, leases, backoff and a
  dead-letter queue; verified with 10 failure-injection scenarios, which exposed and led to fixing queue loss on
  broker restart.
- Tested a Manifest V3 extension unpacked in a real Chromium (popup, extraction, saved list, hand-off, malformed and
  missing pages), which found and fixed dropped cents and duplicate saves.
- Traced a read-throughput drop (3,688 to 1,692 req/s) to its real cause with per-endpoint load-test tags: the
  recent-reports list, not catalog size as first assumed. A one-second cache cut it from 12.9 to 2.8 ms and warm
  throughput returned to 3,633 req/s; also fixed a benchmark that did not wait for JIT warm-up.
- Ran the full verification set on a laptop: 174 JVM, 28 Python, 10 Vitest, 15 browser and 4 keyboard tests,
  67% mutation score on domain packages, 10 of 10 failure-injection scenarios (one harness race found and fixed).
- Verified OpenTofu against a Moto emulator (6 resources applied, drift check, destroyed), resolving the queue
  limitation found with ElasticMQ.

**Do not claim:** AWS deployment, production traffic, users, accuracy of current market prices, GPU acceleration,
exactly-once delivery, marketplace compatibility of the extension, or laptop, phone and
console specification support.
