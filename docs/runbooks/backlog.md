# QueueBacklog
Check the `worker` and `dynamodb` containers with `docker stats`. More workers: `docker compose up -d --scale worker=2`.
In load tests extra workers did not raise throughput (the database emulator was the busiest process), so check
the database first.
