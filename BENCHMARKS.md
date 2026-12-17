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

## Not measured
PyTorch profiler and cProfile breakdowns, frontend performance, solver scaling, long-running soak, anything on a
server or in a cloud.
