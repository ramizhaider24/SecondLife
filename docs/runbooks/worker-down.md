# NoWorkers
Jobs stay PENDING and nothing is lost. `docker compose logs worker --tail 100`, then `docker compose up -d worker`.
Messages in flight reappear after the visibility timeout (60 s). Drain is visible on the Monitoring page.
