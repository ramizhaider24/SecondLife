#!/usr/bin/env bash
# Applies infra/tofu to the running local emulators under a throwaway prefix, then destroys it.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
tofu() {
  docker run --rm --network secondlife_default -v "$ROOT/infra:/infra" -w /infra/tofu \
    ghcr.io/opentofu/opentofu@sha256:3e0947935fed2fbb8c996e9b299634bb38975b210d53b0bacc7a31dd3db5dd73 "$@"
}
tofu init -input=false
tofu validate
# Queues are planned but not applied: ElasticMQ cannot satisfy the provider's read-back (see main.tf).
tofu plan -input=false -var name_prefix=tofu-
ARGS=(-var name_prefix=tofu- -var manage_queues=false)
tofu apply -input=false -auto-approve "${ARGS[@]}"
status=0
tofu plan -input=false -detailed-exitcode "${ARGS[@]}" || status=$?
tofu destroy -input=false -auto-approve "${ARGS[@]}"
[[ $status != 1 ]] || { echo "FAIL: the second plan errored"; exit 1; }
# Known: DynamoDB Local's read-back makes the provider re-plan the secondary index.
[[ $status == 0 ]] || echo "note: the second plan was not empty (known emulator difference, see KNOWN_LIMITATIONS.md)"
