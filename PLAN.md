# Plan

| Phase | Done when |
|---|---|
| 0 | Environment inspected, sources verified, architecture decided |
| 1 | GPU listing -> condition -> report works end to end; valuation/matching tests pass |
| 2 | SQS-compatible queues, idempotent workers, retries, DLQ; cache + rate limit; incremental catalog ETL |
| 3 | CPUs and more categories, comparison, compatibility, upgrade advisor, OR-Tools builder, negotiation, checklists, used-vs-new |
| 4 | OCR, quality/blur, perceptual + embedding duplicate detection, anomaly, forecast with backtest, CPU benchmarks |
| 5 | Watchlist/alerts, portfolio, selling advisor, MV3 extension, reports |
| 6 | Metrics, traces, dashboards, IaC, failure injection, k6, profiling |
| 7 | All tests, mutation + property tests, security checks, docs, screenshots, showcase, RESUME_EVIDENCE.md |

## Primary workflow (priority)
Import listing -> verify product -> assess condition -> analysis -> alternatives -> negotiate / inspect.

## Core rules
- Insufficient market evidence => `INSUFFICIENT_DATA`, never an invented price.
- Deal score and confidence are separate values.
- Compatibility is tri-state: COMPATIBLE / INCOMPATIBLE / UNKNOWN.
