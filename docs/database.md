# Database design

One table, `secondlife` (`pk`, `sk`), one index `gsi1` (`gsi1pk`, `gsi1sk`), TTL on `expiresAt`.
Definition: [`infra/tables.json`](../infra/tables.json). Code: `store/Repository.java`, `job/JobService.java`.

| Access pattern | Key | Notes |
|---|---|---|
| Comparables / history of a product | `PRODUCT#id`, `OBS#time#hash` | Newest first; identity hash makes re-imports no-ops (conditional put) |
| Listing by id | `LISTING#id`, `META` | |
| Listings sharing a description | gsi1 `FINGERPRINT#hash` | Duplicate-listing risk signal |
| Report versions / latest | `REPORT#id`, `V#00001` | Query descending, limit 1; put-if-absent per version |
| Recent reports, paginated | gsi1 `REPORTS`, `createdAt#id` | Opaque cursor |
| Job by id | `JOB#id`, `META` | Optimistic locking on `version` |
| Jobs by status | gsi1 `JOBSTATUS#status` | Sweeper and operations page |
| Idempotency claim | `IDEM#type#key`, `META` | Conditional put, expires after 24 h |
| Watchlist, portfolio, notifications | `USER#local`, `KIND#id` | |
| Images | `IMAGE#id`, `META`; gsi1 `IMAGES` | |

Limits of this design: `REPORTS`, `IMAGES` and `JOBSTATUS#*` are single index partitions. That is fine for one
local user and would become hot partitions at multi-user scale (shard by date or user first). Catalog data is a
versioned file loaded in memory, not rows in the table.

"DynamoDB" here means DynamoDB Local. Nothing has been run against AWS.
