#!/usr/bin/env bash
# Runs Maven inside a container (the host needs no JDK). The Docker socket is mounted so
# Testcontainers can start the emulators used by integration tests.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
docker run --rm -i \
  -v "$ROOT":/workspace -w /workspace/backend \
  -v secondlife-m2:/root/.m2 \
  -v /var/run/docker.sock:/var/run/docker.sock \
  -e TESTCONTAINERS_HOST_OVERRIDE=host.docker.internal \
  maven:3.9-eclipse-temurin-21 mvn -B "$@"
