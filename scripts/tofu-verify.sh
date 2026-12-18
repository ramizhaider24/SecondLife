#!/usr/bin/env bash
# Applies infra/tofu (table, queues with dead-letter queues, bucket) to a throwaway Moto server, checks
# that a second plan proposes no real change, then destroys everything. Nothing leaves this machine and no account is used.
#
# Moto is used rather than the running emulators because ElasticMQ does not report two queue
# attributes the AWS provider waits for, so queues can never finish creating there.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
NET=secondlife-tofu
cleanup() { docker rm -f secondlife-moto >/dev/null 2>&1 || true; docker network rm "$NET" >/dev/null 2>&1 || true; docker volume rm "$NET-state" >/dev/null 2>&1 || true; }
trap cleanup EXIT
cleanup
docker network create "$NET" >/dev/null
docker run -d --name secondlife-moto --network "$NET" --network-alias moto motoserver/moto@sha256:9d6a02f85c40484818cece7a5f54cb27ca4a5eabcfe395c8da1462dcd4997219 >/dev/null
sleep 5
tofu() {
  docker run --rm --network "$NET" -v "$ROOT/infra:/infra" -v "$NET-state:/state" -w /infra/tofu \
    ghcr.io/opentofu/opentofu@sha256:3e0947935fed2fbb8c996e9b299634bb38975b210d53b0bacc7a31dd3db5dd73 "$@"
}
ARGS=(-input=false -state=/state/verify.tfstate -var dynamodb_endpoint=http://moto:5000 -var sqs_endpoint=http://moto:5000
      -var s3_endpoint=http://moto:5000)
tofu init -input=false
tofu validate
tofu apply -auto-approve "${ARGS[@]}"
tofu plan -out=/state/verify.plan "${ARGS[@]}"
tofu show -json /state/verify.plan | python3 -I "$ROOT/scripts/tofu_plan_check.py"
tofu destroy -auto-approve "${ARGS[@]}"
echo "PASS: applied, no real drift, destroyed"
