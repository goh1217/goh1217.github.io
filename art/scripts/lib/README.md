# Art library (Blender 5.2, no downloads)
Run scripts only through `node tools/dev/blender.mjs art/scripts/<realm>_x.py -- args`. Blender axes: Z up, metres; game = (x, z, -y).
Working example of everything: `art/scripts/demo_kit.py` (`--fast` for a 75 s preview).

```python
import sys; from pathlib import Path; sys.path.insert(0, str(Path(__file__).resolve().parent))
from lib import materials as M, kit as K, bake as B, export as X
s = M.reset(); OUT = M.ROOT / 'public/realms/cinderfall'
floor = K.drop_faces(K.box('floor', (8, 8, .2), 'flagstone', 0, (0, 0, -.2)), '-z'); K.box_uv(floor, world=True)
wall = K.wall('wall', 8, 4, .5, 'stone_blocks', [dict(x=0, w=1.3, h=2.7, kind='gothic')], loc=(0, 4, 0))
arch = K.place(K.arch('arch', 1.3, 2.7, .62), (0, 4, 0)); static = [floor, wall, arch]
# add lights (Cycles lamps, emissive materials, world), hide_render the ones that will be real-time in game
B.bake_lightmaps(static, OUT, 'env', atlases=2, size=2048, samples=200)      # writes env_lm.json + webp, sets UV2 and extras
B.bake_probes(OUT / 'env_probes.json', (-4, -4, 4, 4), step=1.5)              # light for characters and movable props
X.export(X.merge_static(static, cell=16), OUT / 'env.glb')                   # joins per atlas and 16 m cell, runs ship-glb
```
```js
const lm = await loadBaked(ctx.assets, '/realms/x/env_lm.json'); applyBaked(gltf.scene, lm);   // instead of applyLightmap
const probes = new ProbeGrid(await ctx.assets.json('/realms/x/env_probes.json')); probes.attach(hero.object); probes.update(dt); // each frame
lm.uniforms.pqBakeGain.value.set(.1, .1, .14)   // e.g. lights go out
```

## materials.py
`public/realms/materials/<name>/{basecolor,normal,orm,height}.webp`, 1024, seamless; `materials.json` has `tile` = metres per repeat, `heightRange` m. ORM = AO, roughness, metal. OpenGL normals.
- stone: stone_blocks flagstone ash_cobble brick_old stone_plain (no joints: columns, trims) marble_tiles roof_slate
- wood: planks_dark (boards, run along u) parquet wood_dark (solid timber, grain along u) wood_carved (0.5 m panels) paint_chipped (near white, tint it)
- wall: plaster plaster_ruined wallpaper wallpaper_torn. Mix the clean and ruined variants per wall module to hide repetition.
- metal: iron_rusted steel_worn gold_tarnished. Soft: cloth_heavy (neutral, tint it) leather_worn
- ground/nature: grass_soil dirt sand ash_ground rock_mossy rock_cliff (4 m) bark; plants share the `foliage` atlas

`M.material(name, tint=(r,g,b), rough=1, vcol='Col', scale=1, emission=(r,g,b,strength))` returns a shared datablock. UVs are in tiles: `K.box_uv(o, along='x'|'y'|'z', offset=seed, world=True)`.
Rebake or preview: `... art/scripts/lib/materials.py -- stone_blocks --sheet C:/tmp/s.jpg`. Add a recipe in `recipes.py` with `@mat(name, metres)`.

## kit.py (origin at base centre unless noted)
- solids: box stone(chip=) rock rubble lathe(prof) tube sweep(profile, path; CORNICE SKIRTING ARCHITRAVE RAIL) prism(arch_pts) column(style gothic|doric|turned) subdivide displace decimate bevel
- building: wall(openings) arch quoins stairs(worn) railing(style iron|wood|stone) window(style sash|gothic) -> [frame, glass], door(style panel|plank) -> (leaf with hinge origin, frame)
- soft: drape(folds, gather, tatter) cloth_sim chain/rope(along catenary(a, b, sag))
- plants: tree(leaves='leaves'|'leaves_autumn'|'dead'|None) grass(cell=) fern ivy(target, start) cards; cells: grass grass_dry fern flowers leaves leaves_autumn ivy dead
- dressing: scatter(on, sources, count, mask, min_dist) and dup() make linked duplicates = GPU instances; damage(o, spots); grime(o, ground=z) writes vertex colour, use with `material(vcol='Col')`
- join freeze place mesh noise3 drop_faces

## bake.py
- Lightmap = `srgb(L / range)`, L = Cycles diffuse light without albedo. three: `lightMapIntensity = PI * range` (applyBaked does it). `_dir` holds a tangent-space gradient so normal maps and highlights respond; needs UVMap and a normal map.
- `o['lm_scale']` = density multiplier (0.3 ceilings, 2 heroes), `o['lm_group']` = atlas index. Aim for 40-80 texels/m (printed). Delete faces nobody sees. Everything visible to render casts shadows, even if it is not in the list.
- Do not lightmap instances, foliage cards, doors or anything that moves; leave them out and use probes (`probes.attach`). Hide moving things while baking if their shadow must not stay behind.
- Bake BEFORE merge_static. A 2048 atlas at 200 samples takes about 2 min; use size=1024, samples=64 to iterate.
- `bake_prop([objs], out_dir, name, size, highs=None, wear, grime)` = unique atlas with normal, AO, edge wear, grime; one material. Apply scale first (`K.freeze`). 15 s to 2 min.

## ship-glb.mjs
`node tools/dev/ship-glb.mjs in.glb out.glb [--mb 18 --tris 600000 --draws 250 --vram 400 --tex 1024 --external --no-instance --report]`, exit 1 when over budget. Characters: `--mb 2.5 --tris 25000`.
Each 1024 texture is 5.3 MB of VRAM and a material has three, so keep a realm to about 12-16 tile materials.

## Looking at results
`node tools/dev/playtest.mjs` with `p.goto('/tools/dev/viewer.html?clean&glb=/art/demo/demo.glb&lm=/art/demo/demo_lm.json&cam=1.6,1.75,5.4,-0.3,1.55,-2.2&fov=52')`, `p.waitFor('window.__ready')`, `p.shot('x')`. Set Blender's view transform to AgX to compare with the viewer (AgX).
