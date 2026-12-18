# Test report (2026-12-18)

| Suite | Tests | Result | Command |
|---|---|---|---|
| Java unit, property and integration (JUnit 5, jqwik, Testcontainers) | 165 | pass | `scripts/mvn.sh verify` |
| Python (pytest, Hypothesis) | 28 | pass | `./sl test` |
| Frontend (Vitest, Testing Library) | 9 | pass | `npm test` in `frontend/` |
| Extension unit (node:test) | 5 | pass | `npm test` in `extension/` |
| Extension in a real Chromium, unpacked MV3 (Playwright) | 3 | pass | `npx playwright test e2e/extension.spec.ts` in `frontend/` |
| OpenTofu on Moto: apply 6, drift check, destroy | 1 run | pass | `./sl tofu` |
| Browser end to end with axe (Playwright, real stack) | 14 | pass | `./sl e2e` |
| Failure injection (Phase 1; **not re-run in Phase 2**) | 10 scenarios | pass then | `./sl chaos` |
| Alert rules (promtool) | 1 file | pass | see `infra/observability/alerts.test.yml` |

## Coverage (Phase 1 figures; not re-measured in Phase 2)
| Module | Line | Branch |
|---|---|---|
| Java `common` (domain logic) | 78% | 64% |
| Java `api` (tests only; browser and failure tests not counted) | 57% | 40% |
| Java `worker` | 27% | 38% |
| Python `app` + `etl` | 59% (optimizer and forecast 100%, vision 82%, ETL 50%, HTTP layer 0%) | — |
| Frontend (unit tests only) | 40% | 34% |

## Mutation testing (Phase 1; not re-run) (PIT, [`reports/tests/mutation.json`](../reports/tests/mutation.json))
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
The CI workflow has never run on GitHub. The extension toolbar click and activeTab grant are untested. Coverage and mutation figures predate the Phase 2 code (valuation v2, matcher, 24k-product catalog). Phase 2 tests added: part-number matching, evidence, real-part compatibility, pasted-text parsing, duplicate saves, search equivalence, paged erase, ingestion (4), extension in a browser (3).

Bugs found in Phase 2: the extension dropped cents; the same listing saved twice was stored twice; ordinary words ("Monitor", "Phantom") matched as part numbers; a game accessory priced as a console; DynamoDB Local ran out of heap on erase-all; a dead product picker on the Add prices page.
