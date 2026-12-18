# Benchmarks

All measured 2026-12-17 on one laptop: Intel i7-9750H (6 cores / 12 threads), 16 GB, macOS 14, Docker Desktop VM
with 12 CPUs and 7.65 GB. The load generator ran on the same machine, the database is DynamoDB Local, and the data
is **synthetic demo data**. These numbers compare changes on this machine; they are not capacity claims.

Raw output: [`reports/bench/`](reports/bench/). Reproduce: `./sl up && ./sl bench mylabel`.

## API load (k6, 10 virtual users, 60 s, JVMs warmed first)
| Workload | Throughput | p50 | p95 | p99 | Failed checks |
|---|---|---|---|---|---|
| Reads (search, product, compare, reports) | 3688 req/s | 2.1 ms | 5.5 ms | 7.7 ms | 0 |
| Analyses, submit to finished (100 ms polling) | 27.3 /s | 339 ms | 481 ms | 557 ms | 0 |

## Optimisation: what profiling found
A Java Flight Recorder profile of the worker, plus traces, showed (a) the product matcher recompiling regular
expressions for every catalog product and (b) about 46 sequential cache reads per analysis. It also exposed a
metrics bug: generation-key lookups were counted as cache misses.

Server-side timers, same load (10 users, 60 s):

| | Valuation step (mean) | Whole job (mean) | End to end p50 | Analyses/s |
|---|---|---|---|---|
| Before | 29 ms | 167 ms | 339–358 ms | 25–27 |
| Regex precompiled | 27 ms | 168 ms | 358 ms | 24.7 |
| + batched cache reads (2 round trips) | 7 ms | 145 ms | 345 ms | 26.3 |

**Reading this honestly:** batching made the valuation step about four times faster. End-to-end latency and
throughput did **not** measurably change: repeated runs vary by about ±10%, and most job time is database
round trips. The regex change made no measurable difference. Timer means include the 30 s warm-up.

## Scaling and degradation (40 virtual users, 45 s)
| Configuration | Analyses/s | p50 | p95 |
|---|---|---|---|
| 1 worker | 22.9 | 1.64 s | 1.99 s |
| 2 workers | 22.3 | 1.62 s | 2.24 s |
| 3 workers | 22.7 | 1.62 s | 1.97 s |
| 1 worker, cache stopped | 17.2 | 2.13 s | 2.79 s |

Extra workers do not help. With three, DynamoDB Local was the busiest container (85% CPU,
[`stats-3-workers.txt`](reports/profiles/stats-3-workers.txt)); that is the likely limit, not a proven one.
Losing the cache cost about 25% throughput with no failed requests.

## Recovery (single runs, [`reports/failure/results.json`](reports/failure/results.json))
| Fault | Result |
|---|---|
| Worker killed mid-job | Completed after 58.7 s (60 s visibility timeout) |
| Worker killed mid-import | Completed after 60.5 s, 200/200 rows |
| 200 jobs queued with no worker | Drained in 15.9 s including worker start |
| Database stopped | 503 while down; writes accepted 3.3 s after restart |
| Queue server restarted | Pending jobs completed after 128.9 s |
| Handler that always fails | FAILED after 5 attempts in 26 s |

## Images and vision (CPU only, 120 synthetic originals, [`reports/vision.json`](reports/vision.json))
| Duplicate test | Recall | False positive rate |
|---|---|---|
| Perceptual hash, distance <= 10 | 0.68 | 0 |
| MobileNetV3 cosine >= 0.90 | 0.96 | 0.005 |
| Hash <= 10 **or** cosine >= 0.93 (used) | 0.91 | 0 |

| Step | Latency |
|---|---|
| Perceptual hash | 3.6 ms p50 |
| Quality checks | about 3 ms p50 |
| OCR (Tesseract) | about 370 ms p50 |
| Embedding, batch 1 / batch 8+ | 14.5 ms / 8.5 ms per image |

Multiprocessing speed-up: 1.8x (2), 3.3x (4), 4.9x (8 processes). Peak memory about 1.3 GB.

## Phase 2: after the catalog grew from 427 to 24,790 products (2026-12-18, same machine)
Results are mixed and some are negative. Raw files: `reports/bench/phase2-*.json`, `endpoint-latency-*.txt`.
The machine was not idle during these runs (host load average 3 to 10 from other work), so small differences are noise.

| Measurement | Phase 1 baseline | Phase 2, final | Reading |
|---|---|---|---|
| Read mix throughput (k6, 10 VUs, 60 s) | 3688 req/s | 1692 req/s | **Worse**: a product search now scans 25k names, not 427. Not recovered by the optimisations below. |
| Read mix p50 / p95 / p99 | 2.1 / 5.5 / 7.7 ms | 3.0 / 15.2 / 22.6 ms | Worse |
| Analyses, submit to finished: throughput | 27.3 /s | 24.6 /s | Inconclusive (single runs, noisy machine) |
| Analyses, end to end p50 / p95 / p99 | 339 / 481 / 557 ms | 352 / 556 / 771 ms | Inconclusive to slightly worse; not attributable to a change |
| Failed checks | 0 | 0 | |

Single-client endpoint latency, 30 requests each (p50 / p95, ms). "Before" ran at a load average of about 6.6 and
the final "after" at about 10, so the improvement is understated if anything.

| Endpoint | Before | After |
|---|---|---|
| `/products?query=3080` | 26.5 / 35.0 | 7.6 / 11.6 |
| `/products` (500 rows) | 97.1 / 116.4 | 9.3 / 14.0 |
| `/rankings?category=GPU` | 91.0 / 100.0 | 13.0 / 18.7 |
| `/listings/parse` | 8.6 / 10.0 | 8.9 / 12.6 |
| `/comparables/preview` (20 lines) | 36.5 / 42.6 | 43.3 / 50.1 |
| product observations | 13.2 / 16.5 | 11.3 / 17.1 |

What changed: search uses one prepared lower-case name index (checked equal to a plain scan by `CatalogSearchTest`);
the rankings, builder and upgrade endpoints fetch prices in two batched cache reads rather than one per product;
nginx gzips and caches hashed assets (main script 332,590 to 123,139 bytes over the wire); the API compresses
responses. A first attempt with a stream per row was slower than before and was replaced.

Other measurements: loading the catalog takes about 3.1 s at start-up on this machine; the API and worker report
25 s start-up warm. One cold start earlier in the phase took 464 s while the machine was heavily loaded, and was not
reproduced or explained. The analysis step spent 4.5 ms mean in valuation (939 jobs) and the worker used about
4% CPU in the 40 s run, so the pipeline is bound by polling and queue hand-off, as in Phase 1.

Not re-run: worker scaling, recovery times, cache hit rates, and the `ValuationPropertyTest` timing (938 s in one
loaded full build against 38.7 s alone; attributed to machine contention but not re-timed on an idle machine).

## Final cycle: finding the cause of the read regression (2026-12-18, same machine)
The Phase 2 write-up blamed the larger catalog for read throughput falling from 3,688 to 1,692 req/s. Profiling
the read mix **per endpoint** (k6 tags, `load/api.js`) showed that was wrong.

| Endpoint (10 users, mean ms under load) | Before the fix | After |
|---|---|---|
| `/reports?limit=10` | 12.9 | 2.8 |
| `/compare` | 3.7 | 5.2 (run noise) |
| `/products?query=3080` (25k names) | 2.7 | 3.9 (run noise) |
| `/products/{id}` | 1.4 | 2.1 (run noise) |

The recent-reports list costs a database query plus parsing ten full reports, about 4 to 5 times every other
endpoint, and the reports table had grown with every test run. It is now cached for one second in the API
(`AnalysisController`; DECISIONS 19). Catalog search was not the problem: the 25,000-name search stays at 3 ms.

| Read mix, 60 s, 10 users | req/s | p50 | p95 | p99 |
|---|---|---|---|---|
| Before the fix (`final`, load average about 5) | 1,847 | 2.7 ms | 14.9 ms | 20.8 ms |
| After, run straight after an API restart (`final4a`) | 1,994 | 3.5 ms | 9.3 ms | 23.5 ms |
| After, second run, JVM warm (`final4b`) | **3,633** | **2.1 ms** | **5.1 ms** | **8.1 ms** |
| Phase 1 baseline | 3,688 | 2.1 ms | 5.5 ms | 7.7 ms |

So the read path is back to its Phase 1 level once the JVM is warm. Two methodology errors were found on the way:
`scripts/bench.sh` waited a fixed 20 s after restarting the API, but the JIT keeps the CPU busy for about a minute
(runs 570 and 1,560 req/s were taken at a host load average of 30 to 39 and are discarded); it now waits until the
API is idle. The first run after a restart is always slower.

Analyses: 10 virtual users, submit to finished p50 526 ms, p95 740 ms (Phase 1: 339 and 481; Phase 2: 352 and 556).
This is slower than before at 10 users, but one client alone takes **139 ms p50, 182 ms p95** (30 sequential
analyses, `scripts/analysis_latency.py`), the same as Phase 1's 145 ms server-side mean. I attribute the 10-user
difference to the busy host (load average 8 to 9 during the runs) and did not prove it; no code in the analysis path
changed in this cycle.

Raw files: `reports/bench/final*.json`. Not re-run: worker scaling, frontend performance.

## Not measured
PyTorch profiler and cProfile breakdowns, frontend performance, solver scaling, long-running soak, anything on a
server or in a cloud.
