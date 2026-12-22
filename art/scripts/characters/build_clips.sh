#!/bin/sh
# Bake every clip and ship anims.glb + anims.json (about 80 s, no Blender needed)
cd "$(dirname "$0")"; PY="${BLENDER_PY:-/d/Blender/5.2/python/bin/python.exe}"; "$PY" clips.py all "${1:-.}" && cd ../../.. && node tools/dev/ship-glb.mjs art/scripts/characters/anims_raw.glb public/realms/characters/anims.glb --mb 2 --no-instance && rm art/scripts/characters/anims_raw.glb public/realms/characters/anims_raw.glb 2>/dev/null; true
