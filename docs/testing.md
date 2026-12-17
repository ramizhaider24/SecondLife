# Test report (2026-12-17)

| Suite | Tests | Result | Command |
|---|---|---|---|
| Java unit and property (JUnit 5, jqwik) | 120 | pass | `scripts/mvn.sh verify` |
| Java integration (Testcontainers: DynamoDB Local, ElasticMQ, SeaweedFS, Valkey) | 8 | pass | same |
| Python (pytest, Hypothesis) | 24 | pass | `./sl test` |
| Frontend (Vitest, Testing Library) | 9 | pass | `npm test` in `frontend/` |
| Extension (node:test) | 4 | pass | `npm test` in `extension/` |
| Browser end to end with axe (Playwright, real stack) | 13 | pass | `./sl e2e` |
| Failure injection | 10 scenarios | pass | `./sl chaos` |
| Alert rules (promtool) | 1 file | pass | see `infra/observability/alerts.test.yml` |

## Coverage
| Module | Line | Branch |
|---|---|---|
| Java `common` (domain logic) | 78% | 64% |
| Java `api` (tests only; browser and failure tests not counted) | 57% | 40% |
| Java `worker` | 27% | 38% |
| Python `app` + `etl` | 59% (optimizer and forecast 100%, vision 82%, ETL 50%, HTTP layer 0%) | — |
| Frontend (unit tests only) | 40% | 34% |

## Mutation testing (PIT, [`reports/tests/mutation.json`](../reports/tests/mutation.json))
436 of 669 mutants killed (65%); 74% of those reached by tests.
By package: listing 77%, compatibility 74%, deal 63%, valuation 61%, job 58%, condition 55%.

## Security checks
`npm audit` and `pip-audit`: no known vulnerabilities. Trivy on the four application images: no fixable high or
critical findings after patching the base images. Unfixed findings and the third-party infrastructure images were
not assessed. No penetration test.

## Bugs the tests found
- Valuation depended on input order (property test) — [postmortem](postmortems/2026-12-17-valuation-order.md).
- Queues lost on queue server restart (failure test) — [postmortem](postmortems/2026-12-17-queue-restart.md).

## Gaps
The extension popup has not been exercised inside a browser. The CI workflow has never run on GitHub.
