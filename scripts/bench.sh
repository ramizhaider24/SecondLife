#!/usr/bin/env bash
# Load test against the running stack. Usage: scripts/bench.sh <label> [duration]
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
LABEL="${1:?label}"; DURATION="${2:-60s}"
K6=grafana/k6@sha256:3d8e5c7f1d53ec59408c2ffbd9943602a0985ffcbd4a2430ec00f3ffca89796e
mkdir -p "$ROOT/reports/bench"
for mode in read analyse; do
  docker run --rm --network secondlife_default --user "$(id -u)" -v "$ROOT/load:/load:ro" -v "$ROOT/reports/bench:/out" \
    -e MODE=$mode -e DURATION="$DURATION" "$K6" run --quiet --summary-export "/out/$LABEL-$mode.json" /load/api.js
done
