"""Kit demo: a ruined chapel corner, lightmapped. node tools/dev/blender.mjs art/scripts/demo_kit.py -- [--fast]
Writes art/demo/{demo.glb,demo_lm*.webp,demo_dir*.webp,demo_lm.json,demo_probes.json,blender.jpg}; view with tools/dev/viewer.html."""
import bpy, sys, math; from pathlib import Path; from mathutils import Vector
sys.path.insert(0, str(Path(__file__).resolve().parent)); from lib import materials as M, kit as K, bake as B, export as X
FAST = '--fast' in sys.argv; OUT = M.ROOT / 'art/demo'; s = M.reset(); M.gpu()
# ---- architecture (world=True keeps the masonry continuous)
floor = K.box('floor', (8, 7, .2), 'flagstone', 0, (0, 0, -.2)); K.box_uv(floor, world=True)
back = K.wall('wall_back', 8, 4.4, .5, 'stone_blocks', [dict(x=-1.7, w=1.3, h=2.6, z=1.1, kind='gothic'), dict(x=1.9, w=1.3, h=2.7, kind='gothic')], loc=(0, 3.25, 0)); left = K.wall('wall_left', 7, 4.4, .5, 'plaster', loc=(-4.0, 0, 0), rot=math.pi / 2)
for w in (back, left): K.box_uv(w, world=True)
K.damage(back, [(3.95, 3.0, 4.3), (3.2, 3.0, 4.5)], .55, 3)
win, gl = K.window('window', 1.22, 2.5, .1, 'gothic', 'stone_plain', K.glass('moonglass', emit=(.45, .62, 1, 1.4))); K.place(win, (-1.7, 3.2, 1.12)); win_a = K.arch('window_arch', 1.3, 2.6, .10, width=.2, size=.34, seed=2); K.place(win_a, (-1.7, 2.97, 1.1)); K.place(K.box('window_sill', (1.8, .34, .14), 'stone_plain', .02, seed=4), (-1.7, 2.93, .98))
ar = K.arch('door_arch', 1.3, 2.7, .62, seed=1); K.place(ar, (1.9, 3.2, 0)); leaf, _ = K.door('door', 1.24, 2.35, .06, 'plank', frame=False, seed=3); K.place(leaf, (1.27, 3.35, .01), -.5); night = K.box('beyond', (3, .1, 4), 'ash_ground', 0, (1.9, 5.2, 0)); fl2 = K.box('floor2', (3, 1.9, .2), 'ash_cobble', 0, (1.9, 4.4, -.2))
cols = [K.column('column', 4.2, .24, 'stone_plain', 'gothic', loc=(-3.3, 1.4, 0)), K.column('column2', 4.2, .24, 'marble_tiles', 'doric', loc=(3.4, 2.4, 0))]
sk = K.sweep('skirting', K.SKIRTING, [(-3.75, 3.0, 0), (-3.75, -3.4, 0)][::-1], 'wood_dark'); st = K.stairs('stairs', 1.3, .17, .3, 5, 'flagstone', 'stone_blocks', loc=(-3.05, -1.9, 0), rot=math.pi / 2); land = K.box('landing', (.8, 1.3, .02), 'planks_dark', .004, (0, 0, 0))
bpy.data.objects.remove(land); rl = K.railing('railing', (-2.2, -.55, 0), (-2.2, 1.0, 0), .95, 'iron')
# ---- dressing
ban = K.drape('banner', 1.1, 2.3, 'cloth_heavy', 4, .05, .95, .5, 5); ban.data.materials[0] = M.material('cloth_heavy', tint=(.62, .12, .10)); K.place(ban, (.2, 2.93, 3.9)); K.tube('banner_rod', [(-.45, 2.9, 3.92), (.85, 2.9, 3.92)], .02, 'gold_tarnished', 8)
K.chain('chain', K.catenary((-3.3, 1.2, 3.5), (.2, .4, 3.3), .5)); K.chain('chain_drop', [(.2, .4, 3.3), (.2, .4, 2.3)]); K.rope('rope', K.catenary((3.4, 2.2, 3.3), (1.0, 2.7, 3.6), .5), .016)
bowl = K.lathe('brazier', [(0, 0), (.1, 0), (.24, .07), (.33, .2), (.36, .24), (.33, .24), (.22, .12), (0, .08)], 'iron_rusted', 20, loc=(.2, .4, 2.08), cap=False); fire = K.lathe('coals', [(0, .16), (.29, .19), (.2, .235), (0, .26)], None, 12, loc=(.2, .4, 2.08), cap=False); em = bpy.data.materials.new('ember_glow'); em.use_nodes = True; p = B.principled(em)[0]; p.inputs['Base Color'].default_value = (.05, .02, .01, 1); p.inputs['Emission Color'].default_value = (1, .30, .06, 1); p.inputs['Emission Strength'].default_value = 22; fire.data.materials.append(em)
rb = K.rubble('rubble', (3.0, 2.0, 0), .95, 10 if FAST else 24, (.06, .38), 'stone_blocks', 2); bo = K.rock('boulder', .55, 'rock_mossy', 4, loc=(-.5, 2.4, 0))
crate = K.box('crate', (.7, .5, .45), 'wood_dark', .012, (1.0, -.2, 0), (0, 0, .4), along='x', seed=3); tr = [K.tube(f'strap{i}', [(1.0 + dx, -.2, .02), (1.0 + dx, -.2, .46)], .012, 'iron_rusted', 6) for i, dx in enumerate((-.2,))]
sphere = K.lathe('orb', [(math.sin(a) * .26, .26 - math.cos(a) * .26) for a in [math.pi * i / 20 for i in range(21)]], 'gold_tarnished', 32, loc=(1.0, -.2, .45), cap=False, smooth=180)
tree = K.tree('tree', 3.6, .10, 3, 7, leaves='leaves_autumn', leaf_size=.6, max_leaf=140); K.place(tree[0], (3.1, -1.9, 0)); iv = K.ivy('ivy', back, (3.1, 2.95, 2.2), 1.5, 90, .34, 2, True)
stat = [o for o in s.collection.all_objects if o.type == 'MESH' and o not in (gl, fire, tree[1], iv, night)]
gs = [K.grass(f'grass{i}', 'grass' if i else 'grass_dry', .38, .42, 3, i) for i in range(3)] + [K.fern('fern', .55, 8, 1)]
mask = lambda P: ((abs(P[:, 0]) > 2.2) | (P[:, 1] > 2.3)) * .9
inst = K.scatter(floor, gs, 90, 3, sink=.01, mask=mask, min_dist=.16); [bpy.data.objects.remove(g) for g in gs]
# ---- light
def lamp(kind, loc, e, col, size=.3, look=None):
    l = bpy.data.lights.new('l', kind); l.energy = e; l.color = col; o = bpy.data.objects.new('l', l); s.collection.objects.link(o); o.location = loc
    if kind == 'AREA': l.size = size
    elif kind == 'SUN': l.angle = .03
    else: l.shadow_soft_size = size
    if look: o.rotation_euler = (Vector(look) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    return o
lamp('POINT', (.2, .4, 2.55), 190, (1, .50, .20), .12); lamp('SUN', (6, -5, 8), 2.2, (.55, .70, 1), look=(0, 0, 1)); lamp('AREA', (1.9, 4.6, 2.6), 140, (.5, .65, 1), .8, (1.6, 2, 0)); bg = next(n for n in s.world.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (.12, .17, .28, 1); bg.inputs[1].default_value = .35
# ---- bake, reference render, export
man = B.bake_lightmaps(stat, OUT, 'demo', atlases=1, size=1024 if FAST else 2048, samples=64 if FAST else 200); B.bake_probes(OUT / 'demo_probes.json', (-3.5, -3, 3.5, 2.8), 1.0)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); s.collection.objects.link(cam); s.camera = cam; cam.location = (1.6, -5.4, 1.75); cam.rotation_euler = (Vector((-.3, 2.2, 1.55)) - cam.location).to_track_quat('-Z', 'Y').to_euler(); cam.data.sensor_fit = 'VERTICAL'; cam.data.angle = math.radians(52); s.view_settings.look = 'None'; r = s.render; r.resolution_x, r.resolution_y = 1280, 720; s.cycles.samples = 48 if FAST else 128; s.cycles.use_denoising = True; s.view_settings.view_transform = 'AgX'; r.image_settings.file_format = 'JPEG'; r.filepath = str(OUT / 'blender.jpg'); bpy.ops.render.render(write_still=True); s.view_settings.view_transform = 'Standard'; r.filepath = str(OUT / 'blender_std.jpg'); bpy.ops.render.render(write_still=True)
objs = X.merge_static(stat) + [gl, fire, night, *([tree[1], iv]), *inst]; X.export(list(dict.fromkeys(objs)), 'art/demo/demo.glb')
