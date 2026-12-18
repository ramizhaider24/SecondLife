#!/usr/bin/env bash
# Rebuilds the data files from their public sources, so nothing restricted has to live in the repository.
#
#   ./sl data                  Wikipedia (CC BY-SA), GCSurplus (OGL-Canada): the files that ship with the source
#   ./sl data --with-opendb    also BuildCores OpenDB hardware specs (CC BY-NC-SA 4.0, NON-COMMERCIAL USE ONLY)
#
# DATA_DIR (default: ./data) is where files are written; point it at a copy to try the process safely.
# The OpenDB output (data/catalog/hardware*.json) is git-ignored and must not be committed or redistributed
# except under CC BY-NC-SA 4.0; see NOTICE.md.
set -euo pipefail
cd "$(dirname "$0")/.."
DATA_DIR="$(cd "${DATA_DIR:-data}" && pwd)"
OPENDB_URL="https://github.com/buildcores/buildcores-open-db"
OPENDB_COMMIT="7c3957f65455f6b6cbdaff3e1d40814add60c616"

with_opendb=0
[[ "${1:-}" == "--with-opendb" ]] && with_opendb=1

docker compose build analytics >/dev/null
etl() {
  docker run --rm --user "$(id -u):$(id -g)" -v "$DATA_DIR:/data" -w /app secondlife-analytics:dev python -m "$@"
}

echo "== Wikipedia: GPU and CPU specifications (CC BY-SA 4.0)"
etl etl.wikipedia --out /data/catalog --raw /data/external/wiki
echo "== Wikipedia: phones and consoles (CC BY-SA 4.0)"
etl etl.devices /data/catalog
echo "== GCSurplus completed sales (Open Government Licence - Canada)"
etl etl.gcsurplus /data/market

if [[ $with_opendb -eq 1 ]]; then
  echo "== BuildCores OpenDB (CC BY-NC-SA 4.0, non-commercial only), pinned commit ${OPENDB_COMMIT:0:7}"
  src="$DATA_DIR/external/opendb"
  mkdir -p "$src"
  if [[ ! -d "$src/.git" ]]; then git -C "$src" init -q && git -C "$src" remote add origin "$OPENDB_URL"; fi
  git -C "$src" fetch -q --depth 1 origin "$OPENDB_COMMIT"
  git -C "$src" checkout -q FETCH_HEAD
  [[ "$(git -C "$src" rev-parse HEAD)" == "$OPENDB_COMMIT" ]] || { echo "unexpected OpenDB commit" >&2; exit 1; }
  # The converter reads files and git metadata only; it needs nothing but the standard library.
  python3 -I analytics/etl/opendb.py "$src" "$DATA_DIR/catalog" >/dev/null
  echo "wrote $DATA_DIR/catalog/hardware.json (git-ignored; do not commit)"
fi
echo "done. Run: python3 -I scripts/verify_data.py"
