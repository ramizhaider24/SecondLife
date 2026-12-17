# Known limitations

## Data
- **No real market prices ship with the project.** Without comparables you add yourself, real-mode valuations say
  "insufficient data". Demo prices are synthetic and say so on every page.
- Comparables mix asking and sold prices; asking prices are down-weighted, not corrected.
- Catalog covers desktop GPUs and CPUs only, from community-edited pages. Some launch dates and prices are missing.
- Condition rules exist for other categories, but **only GPU and CPU are supported end to end**.
- Motherboard, RAM, storage, PSU and case data in the builder is fictional demo data.
- Performance figures are a theoretical specification index, not benchmarks, and are not comparable across
  architectures with any precision.

## Models and heuristics
- Condition, warranty, fault and score weights are hand-set and not validated against real sales.
- Forecasts are a robust linear trend; no seasonality with under two years of data.
- Duplicate-photo detection was measured on synthetic transformations only. 12% crops are mostly missed.
- No visible-damage detection: there is no validated model for it, so the app does not pretend to judge photos.
  Images can never reveal internal damage, battery health or reliability.
- Risk indicators are prompts to check, not accusations. Their absence does not make a listing safe.

## Security and operations
- **Single user, no authentication.** Ports bind to 127.0.0.1 with Host and Origin checks. Do not expose it.
- Local emulators stand in for AWS. Nothing has been deployed to or tested on AWS.
- Queue messages are held in memory; after a queue restart, pending jobs are re-sent after about two minutes.
- OpenTofu is only partly verifiable against the emulators: table and bucket apply and destroy; queues are only
  planned (ElasticMQ omits attributes the AWS provider waits for); a second plan re-proposes the secondary index.
  The application creates its own queues, so nothing depends on OpenTofu.
- Uploaded files are checked by content type and size, not scanned for malware.
- The rate limiter lets traffic through when the cache is down.
- The extension was unit-tested and its extraction logic run in a real browser, but it has not been loaded as an
  unpacked extension and clicked through by hand.
- The CI workflow lints clean but has never run on GitHub (the repository has no remote).

## Scale
Load tests ran on one laptop with the load generator on the same machine. Extra workers did not add throughput.
Some index partitions would become hot with many users (see [docs/database.md](docs/database.md)).
