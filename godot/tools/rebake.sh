#!/bin/sh
# Regenerates every stage and car from a Dustline checkout.
# DUSTLINE=/path/to/dustline tools/rebake.sh [all | cars | stages | courses | <id> ...]
set -e
cd "$(dirname "$0")/.."
export DUSTLINE="${DUSTLINE:-../dustline}" OUT="${OUT:-/tmp/dustline-bake}"
node tools/bake/run.mjs "${@:-all}"
printf '[compression]\nformats/zstd/compression_level=19\nformats/zstd/long_distance_matching=true\n' > override.cfg
trap 'rm -f override.cfg' EXIT
BAKE="$OUT" "${GODOT:-godot}" --headless -s tools/import_bake.gd
