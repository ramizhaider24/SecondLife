# Event flow and delivery semantics

| Queue | Jobs | Visibility | Max receives |
|---|---|---|---|
| `secondlife-jobs` | analyse listing, import comparables, refresh watchlist | 60 s | 5 |
| `secondlife-images` | image analysis (OCR, hashes, embedding) | 120 s | 4 |

Messages carry only a job id, a correlation id and the trace context. The job record is the source of truth.

**Delivery is at least once. Nothing here claims exactly once.** Duplicates are made harmless instead:

- submitting twice with one `Idempotency-Key` yields one job;
- a finished job is acknowledged without running again;
- a running job holds a lease, so a second delivery backs off until it expires;
- report versions and observations are written with put-if-absent.

**Failure handling.** A transient error returns the job to PENDING and hides the message with exponential backoff
and jitter. A permanent error (bad input) fails the job at once. After five attempts it is FAILED and the message
moves to the dead-letter queue, which the worker drains into job state.

**Recovery.** The job is written before the message is sent. A sweeper re-sends jobs that stay PENDING for two
minutes or whose RUNNING lease has expired, which covers a failed send and a queue server restart (messages are
held in memory).

**Backpressure.** The poller only requests as many messages as it has free slots; excess stays queued.

**Shutdown.** Polling stops, in-flight jobs get 20 s to finish, anything left is redelivered.
