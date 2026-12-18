# Architecture

Four application services and four local infrastructure processes, all in Docker Compose, all bound to `127.0.0.1`.

```mermaid
flowchart LR
  B[Browser / extension] -->|:8088| W[web: nginx + React]
  W -->|/api| A[api: Spring Boot]
  A -->|jobs| Q[(ElasticMQ / SQS API)]
  Q --> K[worker: Spring Boot]
  A & K --> D[(DynamoDB Local)]
  A & K --> C[(Valkey)]
  A & K --> S[(SeaweedFS / S3 API)]
  A & K -->|HTTP| P[analytics: FastAPI<br/>OR-Tools, sklearn, OpenCV, PyTorch, Tesseract]
```

| Component | Why it is separate |
|---|---|
| `backend/common` | Domain logic (valuation, matching, scoring, compatibility) in plain Java, shared by both Java services and testable without Spring |
| `api` | Request/response; answers quickly and hands slow work to the queue |
| `worker` | Queue consumers; scales independently, can die without losing work |
| `analytics` | Python because the solver, vision and ML libraries are Python |

The split is modest on purpose. Valuation is not its own service: it is a library call.

## Analysis flow

```mermaid
sequenceDiagram
  participant U as Web
  participant A as API
  participant D as DynamoDB
  participant Q as Queue
  participant W as Worker
  U->>A: POST /analyses (Idempotency-Key)
  A->>D: save listing, claim key, write job PENDING
  A->>Q: send job id (+ trace context)
  A-->>U: 202 {jobId, reportId}
  Q->>W: deliver (at least once)
  W->>D: conditional update PENDING -> RUNNING with lease
  W->>D: read comparables (cached), write report version (put-if-absent)
  W->>D: job SUCCEEDED
  W->>Q: delete message
  U->>A: poll GET /jobs/{id}, then GET /reports/{reportId}
```

See [docs/events.md](docs/events.md) for delivery semantics and [docs/database.md](docs/database.md) for access patterns.

## Trust boundaries
Everything imported (text, CSV, images, extension data) is untrusted data: size-limited, type-checked from bytes,
never executed or rendered as HTML. The services never fetch a user-supplied URL, so there is no server-side
request forgery path through listing links. There is no login; see [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md).

## Phase 2 additions
- **Catalog**: `ProductCatalog` merges Wikipedia GPU/CPU data, invented DEMO parts (and, only if built locally, OpenDB hardware), device variants and the business-computer identity list at start-up (about 3 s); `SkuIndex` matches phones, consoles and parts, `ProductMatcher` handles GPUs and CPUs.
- **Evidence**: `PublicSales` loads matched government auction sales as `SOLD` observations at start-up; `ValuationEngine` v2 reports sold, asking and auction counts and a historical fallback.
- **Collection**: `ComparableText` and `POST /comparables/preview` turn pasted text into reviewable rows; saves go through `POST /products/{id}/observations` with duplicate detection.
- **Infra check**: `scripts/tofu-verify.sh` runs a throwaway Moto container, applies all resources, checks for drift and destroys.

## Final cycle additions
- **Frontend** (`frontend/src`): React 19 and Tailwind 4 with a small design system (`index.css`, `components/`), plain-SVG charts (`charts.tsx`) and an accessible product combobox (`ProductSearch.tsx`). Design notes: [docs/design.md](docs/design.md); assets and licences: [docs/ASSETS.md](docs/ASSETS.md).
- **Shortlist** (`/shortlist`): the browser parses each pasted listing (`POST /listings/parse`), submits one analysis per confident match and ranks the finished reports. No new backend endpoint; nothing is fetched from a marketplace.
- **Recent-reports cache**: `GET /reports` keeps each page for one second in the API process (profiling showed it was most of the read-mix time); writes made through the API clear it.
- **Verification scripts**: `scripts/verify_data.py` (data quality and licences), `scripts/tech_audit.py` (every claimed technology has a file that proves it), `scripts/licenses.mjs` (npm licences), `scripts/endpoint_latency.py` (single-client latency), `scripts/bench.sh` (k6, with a per-endpoint breakdown).
