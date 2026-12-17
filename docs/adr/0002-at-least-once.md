# ADR 2: At-least-once delivery with idempotent handlers
**Status:** accepted. **Context:** SQS semantics; workers can crash at any point.
**Decision:** job record with lease and optimistic version, idempotency keys, put-if-absent writes, sweeper.
**Consequences:** simple and recoverable. A job can execute twice (crash after side effect, before acknowledge),
so every new handler must be idempotent. No exactly-once claim.
