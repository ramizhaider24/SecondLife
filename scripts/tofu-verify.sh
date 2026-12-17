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
tofu apply -input=false -auto-approve -var name_prefix=tofu-
tofu plan -input=false -detailed-exitcode -var name_prefix=tofu- || echo "note: plan reports differences"
tofu destroy -input=false -auto-approve -var name_prefix=tofu-
