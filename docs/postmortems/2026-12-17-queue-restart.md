# Postmortem: queues disappeared after a queue server restart

**Date:** 2026-12-17. **Environment:** local failure test (`scripts/chaos.py queue_restart_loses_messages`), no users.

**Impact.** After restarting ElasticMQ, five pending jobs and every new job stayed PENDING indefinitely (the test
gave up after 330 s). The API kept accepting requests, so the failure was silent to the caller.
Evidence: [`queue-restart-before-fix.json`](../../reports/failure/queue-restart-before-fix.json).

**Cause.** ElasticMQ keeps queues in memory. Ours were only created by the API at start-up, so a restart of the
queue server alone left no queues. The sweeper re-sent jobs into queues that did not exist.

**Fix.** Queues are declared in `infra/elasticmq.conf`, so the server recreates them itself. Messages are still
lost on restart; the sweeper re-sends them.

**After.** All five jobs completed 128.9 s after the restart and a new job completed within 30 s
([`results.json`](../../reports/failure/results.json)).

**Follow-ups.** Recovery of about two minutes is the sweeper's age threshold, acceptable locally. The integration
tests did not cover a queue server restart; the chaos suite now does.
