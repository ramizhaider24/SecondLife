# Test report (2026-12-18, final cycle: everything re-run)

| Suite | Tests | Result | Command |
|---|---|---|---|
| Java unit, property and integration (JUnit 5, jqwik, Testcontainers) | 174 (from a clean clone without the OpenDB file; 165 earlier, +8 for the reports cache, +3 for DEMO-part compatibility, 3 real-part compatibility tests need the optional data) | pass | `scripts/mvn.sh verify` |
| Python (pytest, Hypothesis) | 28 | pass | `./sl test` |
| Frontend (Vitest, Testing Library) | 10 | pass | `npm test` in `frontend/` |
| Extension unit (node:test) | 5 | pass | `npm test` in `extension/` |
| Extension in a real Chromium, unpacked MV3 (Playwright) | 3 | pass | `npx playwright test e2e/extension.spec.ts` |
| Browser end to end with axe (Playwright, real stack) | 15 | pass | `./sl e2e` |
| Keyboard, focus and dialog checks (Playwright) | 4 | pass | `e2e/keyboard.spec.ts` |
| Failure injection | 10 scenarios | **pass** (after fixing the harness, below) | `./sl chaos` |
| OpenTofu on Moto: apply 6, drift check, destroy | 1 run | pass | `./sl tofu` |
| Alert rules (promtool) | 1 file | pass | `infra/observability/alerts.test.yml` |
| Data quality and licences | 5 groups of checks | pass | `python3 -I scripts/verify_data.py` |
| Technology audit | 38 claims | all have evidence | `python3 -I scripts/tech_audit.py` |

## Coverage (re-measured 2026-12-18)
| Module | Line | Branch | Phase 1 |
|---|---|---|---|
| Java `common` (domain logic) | 82% | 71% | 78% / 64% |
| Java `api` (tests only; browser and failure tests not counted) | 52% | 40% | 57% / 40% |
| Java `worker` | 27% | 38% | 27% / 38% |
| Python `app` + `etl` | 57% (optimizer and forecast 100%, vision 82%, ETL 40 to 62%, HTTP layer `main.py` 0%) | n/a | 59% |
| Frontend (unit tests only) | 32% lines, 21% branches | | 40% / 34% |

The frontend figure fell because most new interface code (pages, charts, combobox) is exercised by the browser
tests, which are not counted here. `api` fell because of new controllers whose behaviour is covered by e2e only.

## Mutation testing (PIT, re-run 2026-12-18, `reports/tests/mutation.json`)
531 of 791 mutants killed (67%; Phase 1: 436 of 669, 65%). By package: listing 77%, compatibility 74%, valuation 63%
(was 61%), deal 63%, job 58%, condition 55%. 90 mutants are in code no test reaches. The run took about 45 minutes
and 37 mutants timed out (counted as killed); contention with other work may have turned some survivors into timeouts.

## Security checks
`npm audit` and `pip-audit`: no known vulnerabilities. Trivy on the four application images: no fixable high or
critical findings after patching the base images. Unfixed findings and the third-party infrastructure images were
not assessed. No penetration test.

## Bugs the tests found
- Valuation depended on input order (property test) — [postmortem](postmortems/2026-12-17-valuation-order.md).
- Queues lost on queue server restart (failure test) — [postmortem](postmortems/2026-12-17-queue-restart.md).

## Gaps
(Final cycle) The harness for `worker_killed_mid_job` slept a fixed 10 s after restarting the worker; on a loaded machine the worker needed 42 s, so the scenario failed with "job never started". That was a test-harness bug, not a product bug: it now waits for the worker to finish starting. A listing-ranking page (`/shortlist`) and a one-second recent-reports cache were added; the cache has no dedicated Java test (it is exercised by the e2e landing page and the load test).

The CI workflow passed on GitHub on 2026-12-18 (all six jobs). The extension toolbar click and activeTab grant are untested. Phase 2 tests added: part-number matching, evidence, real-part compatibility, pasted-text parsing, duplicate saves, search equivalence, paged erase, ingestion (4), extension in a browser (3).

Bugs found in Phase 2: the extension dropped cents; the same listing saved twice was stored twice; ordinary words ("Monitor", "Phantom") matched as part numbers; a game accessory priced as a console; DynamoDB Local ran out of heap on erase-all; a dead product picker on the Add prices page.
