#!/usr/bin/env bash
# Compress the room GLBs into web-ready files (public/models/).
# By default it reads source-models/uv2/ (the originals plus the lightmap UV set
# from scripts/lightmap-uv.mjs). Keeps every mesh and node separate (no
# join/flatten/instance/palette) so click targets and sliding walls keep working,
# and keeps TEXCOORD_1 (the lightmap UVs), which no material references.
# The front wall and roof have no lightmap UVs, so they're read from the plain
# originals in source-models/ when uv2/ has no copy.
# Needs Node 18+.
set -euo pipefail
SRC=${1:-source-models/uv2}
OUT=${2:-public/models}
FALLBACK=${3:-source-models}
mkdir -p "$OUT"
for f in room_floor_backwall room_wall_left room_wall_right room_wall_front room_roof room_furniture; do
  IN="$SRC/$f.glb"
  [ -f "$IN" ] || IN="$FALLBACK/$f.glb"
  npx --yes @gltf-transform/cli@4 optimize "$IN" "$OUT/$f.glb" \
    --compress meshopt --texture-compress webp --texture-size 2048 \
    --join false --flatten false --instance false --palette false --simplify false \
    --prune-attributes false
done
ls -lh "$OUT"
