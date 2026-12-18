#!/usr/bin/env bash
# SecondLife's one entry point. Needs only Docker (Node is needed for test/e2e).
set -euo pipefail
cd "$(dirname "$0")"
FILES=(-f docker-compose.yml)
usage() {
  cat <<USAGE
Usage: ./sl <command>
  up [--observability]   build and start everything (http://127.0.0.1:8088)
  down                   stop (data volumes are kept)
  seed                   load clearly labelled DEMO data
  data [--with-opendb]   regenerate data files from public sources (OpenDB is non-commercial, opt-in)
  test                   backend, analytics, frontend and extension tests
  e2e                    browser, extension and keyboard tests against the running app (screenshots: docs/design.md)
  bench [label]          k6 load test against the running app
  chaos [scenario...]    failure injection (destroys local data)
  tofu                   verify the OpenTofu module against the local emulators
USAGE
}
all() { docker compose -f docker-compose.yml -f docker-compose.observability.yml "$@"; }
case "${1:-}" in
  up)
    [[ "${2:-}" == "--observability" ]] && FILES+=(-f docker-compose.observability.yml)
    docker compose "${FILES[@]}" up -d --build
    echo "App: http://127.0.0.1:8088   API docs: http://127.0.0.1:8080/api/docs"
    [[ "${2:-}" != "--observability" ]] ||
      echo "Grafana: http://127.0.0.1:3300   Jaeger: http://127.0.0.1:16686   Prometheus: http://127.0.0.1:9090"
    ;;
  down) all down ;;
  data) shift; scripts/regenerate_data.sh "$@" ;;
  seed) curl -fsS -X POST http://127.0.0.1:8080/api/v1/demo/seed; echo ;;
  test)
    scripts/mvn.sh verify
    docker compose build analytics
    docker run --rm -v "$PWD/analytics/tests:/app/tests:ro" -v "$PWD/data:/data:ro" secondlife-analytics:dev \
      python -m pytest -q -p no:cacheprovider tests
    (cd frontend && npm ci && npm run build && npm test)
    (cd extension && npm test)
    ;;
  e2e) (cd frontend && npm ci && PW_CHANNEL="${PW_CHANNEL:-chrome}" npx playwright test e2e/app.spec.ts e2e/extension.spec.ts e2e/keyboard.spec.ts) ;;
  bench) scripts/bench.sh "${2:-local}" ;;
  chaos) shift; scripts/chaos.py "$@" ;;
  tofu) scripts/tofu-verify.sh ;;
  *) usage; exit 1 ;;
esac
