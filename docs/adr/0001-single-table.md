# ADR 1: One DynamoDB table with one index
**Status:** accepted. **Context:** a single user, a handful of known access patterns, local emulator.
**Decision:** one table keyed `pk`/`sk` with `gsi1`; records stored as JSON plus key and version attributes.
**Consequences:** one definition to provision and test; transactions and items stay simple. Ad hoc queries and
filtering on JSON fields are not possible, and several index partitions would be hot at scale.
