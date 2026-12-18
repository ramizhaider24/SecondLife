#!/usr/bin/env bash
# Load test against the running stack. Usage: scripts/bench.sh <label> [duration]
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
LABEL="${1:?label}"; DURATION="${2:-60s}"
K6=grafana/k6@sha256:3d8e5c7f1d53ec59408c2ffbd9943602a0985ffcbd4a2430ec00f3ffca89796e
mkdir -p "$ROOT/reports/bench"
# The API limits each client to 600 requests a minute; a load test would only measure the rejections.
# Raise it for the run and always put the normal limit back.
trap 'RATE_LIMIT_PER_MINUTE=600 docker compose -f "$ROOT/docker-compose.yml" up -d api >/dev/null 2>&1' EXIT
RATE_LIMIT_PER_MINUTE=1000000 docker compose -f "$ROOT/docker-compose.yml" up -d api >/dev/null
until [[ "$(docker inspect -f '{{.State.Health.Status}}' secondlife-api-1)" == healthy ]]; do sleep 3; done
# Wait for JIT warm-up to finish (API CPU under 15% three times in a row) instead of guessing with a fixed sleep.
calm=0
for _ in $(seq 1 60); do
  cpu=$(docker stats --no-stream --format '{{.CPUPerc}}' secondlife-api-1 | tr -d '%' | cut -d. -f1)
  if [[ "$cpu" -lt 15 ]]; then calm=$((calm + 1)); else calm=0; fi
  [[ $calm -ge 3 ]] && break
  sleep 5
done
for mode in read analyse; do
  docker run --rm --network secondlife_default --user "$(id -u)" -v "$ROOT/load:/load:ro" -v "$ROOT/reports/bench:/out" \
    -e MODE=$mode -e DURATION="$DURATION" "$K6" run --quiet --summary-export "/out/$LABEL-$mode.json" /load/api.js
done
