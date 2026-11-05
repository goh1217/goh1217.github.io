# Original portfolio assets — Hollowbrook

The first themed map is a stylized horror manor courtyard. All new meshes and
materials come from `scripts/build_horror.py`; no downloaded models or textures
are used in this map. Other existing village/interior assets remain as before.

## Open and learn in Blender

1. Open `blender/hollowbrook-courtyard.blend` in Blender for the environment,
   or `blender/wayfarer.blend` for the original human adventurer.
2. Use the Outliner to select named objects. Start with a lantern, grave, or
   tree. Press G to move, R to rotate, S to scale; use X/Y/Z to constrain an axis.
3. Press Tab for Edit Mode to change vertices. Materials are flat Principled
   BSDF colors, so no textures or UV setup are needed for the first iteration.
4. Save a copy before experimenting. Blender uses Z up; GLB export converts
   to the game's Y-up coordinates. Keep one unit equal to one meter.
5. The character uses separate pivot groups named armL, armR, legL, legR.
   Walking is animated in `src/components/Adventurer.jsx`; this is not a
   skinned/rigged character yet. Preserve the group names on export.

## Regenerate the assets

From the project directory in PowerShell:

```powershell
& 'D:\blender\blender.exe' --background --python '.\art\scripts\build_horror.py'
npm run verify:horror
npm run dev
```

Generation overwrites the two generated `.blend` files, their `.glb` exports,
and `src/config/horror-colliders.json`. Put lasting procedural changes in the
Python script; save manual experiments under another filename.

The source Blender environment keeps all objects separately editable. The
export batches static geometry by material to reduce browser draw calls.
For a manual world export, use glTF 2.0 / GLB, +Y Up, and preserve scale.
Update collision rectangles after moving solid scenery: they are gameplay
data and do not automatically follow manual Blender edits. Blender (x,y,z)
maps to game (x,z,-y).

## Play

The game starts at Hollowbrook. Walk with WASD/arrows and drag to look. Find
the three floating seals on stone plinths and press E (or the Interact button).
Visit the lectern before the manor to open the SafeLah project archive.
Portfolio opens all existing content directly, including achievements. Village
returns to the previous town; Horror realm comes back here. Progress lasts
for the current browser session and resets on refresh.

## Scope of this first build

Original courtyard, manor exterior, graves, bare trees, lamps, paths, ritual
plinths, archive lectern, and human adventurer; third-person walking, simple
obstacle collision, optional collection quest, desktop/touch interactions,
and direct portfolio navigation. The manor is an exterior landmark, not an
enterable interior. There is no combat, audio, or jump-scare system yet.

Next: refine the art with your feedback, add the manor interior and a proper
character rig, then expand the fantasy hub and other themed maps.
