#!/usr/bin/env bash
# Compress the room GLBs into web-ready files (public/models/).
# By default it reads source-models/uv2/ (the originals plus the lightmap UV set
# from scripts/lightmap-uv.mjs). Keeps every mesh and node separate (no
# join/flatten/instance/palette) so click targets and sliding walls keep working,
# and keeps TEXCOORD_1 (the lightmap UVs), which no material references.
# Needs Node 18+.
set -euo pipefail
SRC=${1:-source-models/uv2}
OUT=${2:-public/models}
mkdir -p "$OUT"
for f in room_floor_backwall room_wall_left room_wall_right room_furniture; do
  npx --yes @gltf-transform/cli@4 optimize "$SRC/$f.glb" "$OUT/$f.glb" \
    --compress meshopt --texture-compress webp --texture-size 2048 \
    --join false --flatten false --instance false --palette false --simplify false \
    --prune-attributes false
done
ls -lh "$OUT"
