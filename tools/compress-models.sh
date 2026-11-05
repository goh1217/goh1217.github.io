#!/usr/bin/env bash
# Re-compress source GLB models from 3dmodels/ into public/models/.
# Requires: npm install (gltf-transform is a devDependency).
# Usage: npm run compress-models
set -e
cd "$(dirname "$0")/.."
mkdir -p public/models
for f in 3dmodels/*.glb; do
  [ -e "$f" ] || continue
  name=$(basename "$f")
  echo "=== Compressing $name ==="
  npx gltf-transform optimize "$f" "public/models/$name" \
    --compress draco \
    --texture-compress webp \
    --texture-size 1024
done
echo "Done. Output in public/models/"
ls -lh public/models/
