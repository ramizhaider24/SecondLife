# DeadLetteredMessages
The worker drains dead letters and marks the jobs FAILED, so a persistent non-zero count means the worker is not
running. For failed jobs, open Monitoring > Recent failures, then search logs by `jobId`. Fix the cause and submit
again; the original request is not replayed automatically.
