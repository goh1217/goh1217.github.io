"""Baking: lightmaps on UV2 (+ directional), light probes, high-to-low / prop atlases with AO and edge wear. See README.md."""
import bpy, os, json, time, numpy as np
from pathlib import Path
from mathutils import Matrix
from . import texsynth as X, materials as M
F = np.float32
B = np.array([[np.sqrt(2 / 3), 0, 1 / np.sqrt(3)], [-1 / np.sqrt(6), 1 / np.sqrt(2), 1 / np.sqrt(3)], [-1 / np.sqrt(6), -1 / np.sqrt(2), 1 / np.sqrt(3)]])

# ---------------------------------------------------------------- small helpers
def select(objs, active=None):
    if bpy.context.object and bpy.context.object.mode != 'OBJECT': bpy.ops.object.mode_set(mode='OBJECT')
    for o in bpy.context.view_layer.objects: o.select_set(False)
    for o in objs: o.hide_set(False); o.select_set(True)
    bpy.context.view_layer.objects.active = active or objs[0]

def apply_modifiers(o):
    """bake modifiers into a private mesh (keeps attributes, uvs, extras)"""
    if o.modifiers:
        dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg); o.modifiers.clear(); me.name = o.data.name; o.data = me
    elif o.data.users > 1: o.data = o.data.copy()
    return o

def pixels(im):
    a = np.empty(im.size[0] * im.size[1] * 4, F); im.pixels.foreach_get(a); return a.reshape(im.size[1], im.size[0], 4)

def new_image(name, size, is_float=True, fill=(0, 0, 0, 0)):
    im = bpy.data.images.new(name, size, size, alpha=True, float_buffer=is_float); im.colorspace_settings.name = 'Non-Color'; im.generated_color = fill; return im

def denoise(a, albedo=None):
    """OIDN through the compositor. a: (H,W,3) linear float"""
    h, w = a.shape[:2]; sc = bpy.data.scenes.new('pq_dn'); im = bpy.data.images.new('pq_dn', w, h, float_buffer=True); im.colorspace_settings.name = 'Non-Color'
    im.pixels.foreach_set(np.concatenate([a, np.ones((h, w, 1), F)], -1).astype(F).ravel()); im.update(); p = str(M.TMP / f'dn_{os.getpid()}'); im.file_format = 'OPEN_EXR'; im.filepath_raw = p + '_in.exr'; im.save(); bpy.data.images.remove(im); im = bpy.data.images.load(p + '_in.exr'); im.colorspace_settings.name = 'Non-Color'
    g = bpy.data.node_groups.new('pq_dn', 'CompositorNodeTree'); g.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor'); i = g.nodes.new('CompositorNodeImage'); i.image = im; d = g.nodes.new('CompositorNodeDenoise'); o = g.nodes.new('NodeGroupOutput'); d.inputs['HDR'].default_value = True
    try: d.inputs['Prefilter'].default_value = 'None'
    except Exception: pass
    g.links.new(i.outputs[0], d.inputs[0]); g.links.new(d.outputs[0], o.inputs[0]); sc.compositing_node_group = g; r = sc.render; r.use_compositing = True; r.resolution_x, r.resolution_y, r.resolution_percentage = w, h, 100; r.engine = 'BLENDER_WORKBENCH'
    cam = bpy.data.objects.new('pq_dn', bpy.data.cameras.new('pq_dn')); sc.collection.objects.link(cam); sc.camera = cam; sc.view_settings.view_transform = 'Raw' if 'Raw' in [v.identifier for v in sc.view_settings.bl_rna.properties['view_transform'].enum_items] else 'Standard'
    r.image_settings.file_format = 'OPEN_EXR'; r.image_settings.color_depth = '32'; r.filepath = p + '_out.exr'; bpy.ops.render.render(write_still=True, scene=sc.name); q = bpy.data.images.load(p + '_out.exr'); q.colorspace_settings.name = 'Non-Color'; out = pixels(q)[..., :3].copy()
    for z in (im, q): bpy.data.images.remove(z)
    c = cam.data; bpy.data.objects.remove(cam); bpy.data.cameras.remove(c); bpy.data.scenes.remove(sc); bpy.data.node_groups.remove(g); [os.remove(p + s) for s in ('_in.exr', '_out.exr')]
    return np.maximum(out, 0)

def fill_empty(a, cov):
    """push-pull: uncovered texels take the colour of the nearest covered ones, so filtering, mips and WebP never bleed black"""
    c = cov.astype(F)[..., None]; pyr = [(a * c, c)]
    while pyr[-1][0].shape[0] > 1: x, w = pyr[-1]; x, w = X.down(x, 2), X.down(w, 2); k = np.maximum(w, 1e-6); hit = w > 0; pyr.append((np.where(hit, x / k, 0), hit.astype(F)))
    out = pyr[-1][0]
    for x, w in pyr[-2::-1]: out = np.repeat(np.repeat(out, 2, 0), 2, 1); out = np.where(w > 0, x, out)
    return out.astype(F)
def srgb(x): x = np.clip(x, 0, 1); return np.where(x <= .0031308, x * 12.92, 1.055 * x**(1 / 2.4) - .055)
def save_webp(path, a, q=90, **k):
    p = str(M.TMP / f'{Path(path).stem}_{os.getpid()}.png'); X.png(p, a); M.node(M.LIB / 'webp.mjs', [dict({'in': p, 'out': str(path), 'q': q}, **k)]); os.remove(p)

def principled(m): return [n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'] if m and m.node_tree else []

class MatOverride:
    """temporarily: matte dielectric surfaces and a constant tangent-space normal on every material; adds the bake target node"""
    def __init__(s, mats, uv='UVMap'):
        s.undo = []; s.nm = []; s.tex = []
        for m in mats:
            nt = m.node_tree; ps = principled(m)
            if not nt: continue
            t = nt.nodes.new('ShaderNodeTexImage'); t.name = 'pq_target'; s.tex.append((nt, t))
            for p in ps:
                n = nt.nodes.new('ShaderNodeNormalMap'); n.uv_map = uv; n.inputs[1].default_value = (.5, .5, 1, 1); s.nm.append((nt, n))
                for k, v in (('Normal', n.outputs[0]), ('Metallic', 0.), ('Specular IOR Level', 0.), ('Coat Weight', 0.), ('Sheen Weight', 0.)):
                    i = p.inputs[k]; src = i.links[0].from_socket if i.links else None; s.undo.append((nt, i, src, i.default_value if k != 'Normal' else None))
                    if src: nt.links.remove(i.links[0])
                    if k == 'Normal': nt.links.new(v, i)
                    else: i.default_value = v
    def basis(s, v):
        for _, n in s.nm: n.inputs[1].default_value = (v[0] * .5 + .5, v[1] * .5 + .5, v[2] * .5 + .5, 1)
    def target(s, im):
        for nt, t in s.tex: t.image = im; nt.nodes.active = t; [setattr(x, 'select', x == t) for x in nt.nodes]
    def restore(s):
        for nt, i, src, dv in s.undo:
            for l in list(i.links): nt.links.remove(l)
            if dv is not None: i.default_value = dv
            if src: nt.links.new(src, i)
        for nt, n in s.nm + s.tex: nt.nodes.remove(n)

# ---------------------------------------------------------------- UV helpers
def smart_uv(objs, layer='UVMap', margin=.004, angle=66, density=None):
    """unique, non-overlapping, texel-uniform unwrap shared by all objs (0..1). For prop atlases."""
    for o in objs:
        me = o.data; l = me.uv_layers.get(layer) or me.uv_layers.new(name=layer, do_init=False); me.uv_layers.active = l
    select(objs); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=np.radians(angle), island_margin=0, area_weight=.3, scale_to_bounds=False); bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(rotate=True, margin_method='FRACTION', margin=margin, shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT')

def _join(objs, tag):
    """world-space joined copy; carries pq_src (face -> object) and pq_loop (corner -> source loop)"""
    cp = []
    for k, o in enumerate(objs):
        me = o.data.copy(); me.transform(o.matrix_world); 
        if o.matrix_world.determinant() < 0: me.flip_normals()
        n = len(me.loops); a = me.attributes.new('pq_loop', 'INT', 'CORNER'); a.data.foreach_set('value', np.arange(n, dtype=np.int32)); a = me.attributes.new('pq_src', 'INT', 'CORNER'); a.data.foreach_set('value', np.full(n, k, np.int32))
        if not me.uv_layers.get('UVMap'): me.uv_layers.new(name='UVMap')
        for l in [l.name for l in me.uv_layers if l.name not in ('UVMap',)]: me.uv_layers.remove(me.uv_layers[l])
        c = bpy.data.objects.new(tag, me); bpy.context.scene.collection.objects.link(c)
        if not me.materials: me.materials.append(_grey())
        cp.append(c)
    select(cp)
    if len(cp) > 1: bpy.ops.object.join()
    j = bpy.context.view_layer.objects.active; j.name = tag; return j
def _grey():
    m = bpy.data.materials.get('pq_grey')
    if not m: m = bpy.data.materials.new('pq_grey'); m.use_nodes = True
    return m
def keep_strips(me):
    """faces flagged lm_keep by kit (tubes, lathes, chains, cloth) reuse their UVMap layout: one island instead of dozens"""
    a = me.attributes.get('lm_keep')
    if not a: return
    f = np.empty(len(me.polygons), np.int32); a.data.foreach_get('value', f); t = np.empty(len(f), np.int32); me.polygons.foreach_get('loop_total', t); m = np.repeat(f > 0, t); n = len(me.loops); u, v = np.empty(n * 2, F), np.empty(n * 2, F); me.uv_layers['UVMap'].uv.foreach_get('vector', u); me.uv_layers['UV2'].uv.foreach_get('vector', v); me.uv_layers['UV2'].uv.foreach_set('vector', np.where(np.repeat(m, 2), u, v))
def area(o):
    me = o.data; a = np.empty(len(me.polygons), F); me.polygons.foreach_get('area', a); return float(a.sum()) * abs(o.matrix_world.determinant())**(2 / 3)

# ---------------------------------------------------------------- lightmaps
def bake_lightmaps(objs, out_dir, name, atlases=1, size=2048, samples=192, directional=True, dir_samples=64, margin_px=3, rng=None, exposure=1.0, quality=90):
    """Bake all static light (sun, lamps, emissive surfaces, sky, bounces) of the current scene for objs.
    * modifiers get applied, meshes become single-user, UV layer 'UV2' is created, obj['lightmap'] = '<name>_lm<i>' is set (exported as extras).
    * per object options: o['lm_scale'] density multiplier (0.3 for ceilings, 2 for hero spots), o['lm_group'] = int to force an atlas.
    * everything else visible to render still casts shadows and bounces light. Lights that will be real-time in game: hide_render them first.
    Writes <name>_lm<i>.webp  = sRGB( L / range ), L = Cycles diffuse light without albedo (irradiance / pi)
           <name>_dir<i>.webp = g*0.25+0.5, tangent-space gradient so normal maps respond: light(n) = L * (1 + g . (n - (0,0,1)))
           <name>_lm.json     = manifest for engine/bakedlight.js.  three.js equivalent: lightMapIntensity = PI * range."""
    t0 = time.time(); sc = bpy.context.scene; out_dir = Path(out_dir); out_dir.mkdir(parents=True, exist_ok=True); dev = M.gpu(); objs = [o for o in objs if o.type == 'MESH' and len(o.data.polygons)]
    for o in objs: apply_modifiers(o)
    bins = [[0., []] for _ in range(atlases)]
    for o in sorted(objs, key=lambda o: -area(o)):
        k = int(o['lm_group']) % atlases if 'lm_group' in o else min(range(atlases), key=lambda i: bins[i][0]); bins[k][0] += area(o) * float(o.get('lm_scale', 1))**2; bins[k][1].append(o)
    bins = [b for b in bins if b[1]]; joined = []; hidden = [(o, o.hide_render) for o in objs]
    for k, (_, b) in enumerate(bins):
        j = _join(b, f'pq_lm{k}'); me = j.data; l = me.uv_layers.new(name='UV2', do_init=False); me.uv_layers.active = l; select([j]); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=np.radians(60), island_margin=0, area_weight=0, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT'); keep_strips(me); select([j]); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
        n = len(me.loops); src = np.empty(n, np.int32); me.attributes['pq_src'].data.foreach_get('value', src); sca = np.array([float(o.get('lm_scale', 1)) for o in b], F)
        if (sca != 1).any(): uv = np.empty(n * 2, F); me.uv_layers['UV2'].uv.foreach_get('vector', uv); uv = (uv.reshape(-1, 2) * sca[src][:, None]).ravel(); me.uv_layers['UV2'].uv.foreach_set('vector', uv)
        select([j]); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
        bpy.ops.uv.pack_islands(rotate=True, rotate_method='CARDINAL', margin_method='FRACTION', margin=margin_px / size, shape_method='CONCAVE' if len(me.polygons) < 60000 else 'CONVEX'); bpy.ops.object.mode_set(mode='OBJECT')
        uv = np.empty(n * 2, F); me.uv_layers['UV2'].uv.foreach_get('vector', uv); uv = uv.reshape(-1, 2); lp = np.empty(n, np.int32); me.attributes['pq_loop'].data.foreach_get('value', lp)
        for q, o in enumerate(b):
            m = src == q; dst = np.zeros((len(o.data.loops), 2), F); dst[lp[m]] = uv[m]; ul = o.data.uv_layers.get('UV2') or o.data.uv_layers.new(name='UV2', do_init=False); ul.uv.foreach_set('vector', dst.ravel()); o['lightmap'] = f'{name}_lm{k}'; o.data.uv_layers.active_index = 0
            if o.data.uv_layers.find('UV2') != 1: print(f'[bake] WARNING {o.name}: UV2 is layer {o.data.uv_layers.find("UV2")}, must be 1 (keep only UVMap + UV2)')
        u3 = np.empty(n, np.int32); me.loops.foreach_get('vertex_index', u3); tri = me.calc_loop_triangles(); tv = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('loops', tv); p = uv[tv].reshape(-1, 3, 2); ua = .5 * np.abs(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])).sum(); wa = sum(area(o) for o in b)
        print(f'[bake] atlas {k}: {len(b)} objects, {wa:.0f} m2, {ua * 100:.0f}% used, {size * np.sqrt(ua / wa):.1f} texels/m'); joined.append(j)
    for o in objs: o.hide_render = True
    mats = {m for o in sc.objects if o.type in ('MESH', 'CURVE') and not o.hide_render for m in [s.material for s in o.material_slots] if m}; ov = MatOverride(mats); cy = sc.cycles; keep = (cy.samples, cy.use_adaptive_sampling, cy.sample_clamp_indirect, cy.diffuse_bounces, cy.max_bounces, cy.caustics_reflective, cy.caustics_refractive, cy.use_denoising)
    cy.use_adaptive_sampling = False; cy.sample_clamp_indirect = 6; cy.max_bounces = 6; cy.diffuse_bounces = 5; cy.caustics_reflective = cy.caustics_refractive = False; cy.use_denoising = False; man = dict(name=name, encoding='srgb(L/range)', atlases=[]); raw = []
    def run(j, sz, spp, v):
        im = new_image('pq_bake', sz); ov.basis(v); ov.target(im); cy.samples = spp; select([j]); j.data.uv_layers.active = j.data.uv_layers['UV2']
        for l in j.data.uv_layers: l.active_render = l.name == 'UVMap'
        bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=max(4, margin_px * 2), margin_type='EXTEND', use_clear=True, uv_layer='UV2'); a = pixels(im).copy(); bpy.data.images.remove(im); cov = a[..., 3] > .5; a = fill_empty(np.nan_to_num(a[..., :3]), cov); return denoise(a) * exposure, cov
    try:
        for k, j in enumerate(joined):
            t = time.time(); L, cov = run(j, size, samples, (0, 0, 1)); g = None; print(f'[bake] coverage incl. margin {cov.mean() * 100:.0f}%')
            if directional:
                h = size // 2; E = [run(j, h, dir_samples, B[i])[0] for i in range(3)]; E0 = X.down(L, 2); lum = np.array([.2126, .7152, .0722], F); e0 = E0 @ lum; eps = max(float(np.percentile(e0, 60)) * .01, 1e-5); r = np.stack([(e @ lum + eps) / (e0 + eps) for e in E], -1) - 1; g = np.clip(r @ np.linalg.inv(B - np.array([0, 0, 1])).T, -2, 2)
            raw.append((L, g, cov)); print(f'[bake] atlas {k} {time.time() - t:.0f}s on {dev}')
    finally:
        ov.restore(); (cy.samples, cy.use_adaptive_sampling, cy.sample_clamp_indirect, cy.diffuse_bounces, cy.max_bounces, cy.caustics_reflective, cy.caustics_refractive, cy.use_denoising) = keep
        for j in joined: me = j.data; bpy.data.objects.remove(j); bpy.data.meshes.remove(me)
        for o, hr in hidden: o.hide_render = hr
    lit = np.concatenate([L.max(-1)[c][::7] for L, _, c in raw]); R = float(rng or max(min(np.percentile(lit, 99.7), 7 * np.percentile(lit, 88)), .05))
    for k, (L, g, _) in enumerate(raw):
        e = dict(file=f'{name}_lm{k}.webp', range=round(R, 5), size=size); save_webp(out_dir / e['file'], srgb(L / R), quality)
        if g is not None: e['dir'] = f'{name}_dir{k}.webp'; save_webp(out_dir / e['dir'], g * .25 + .5, 86)
        man['atlases'].append(e)
    (out_dir / f'{name}_lm.json').write_text(json.dumps(man)); print(f'[bake] {name}: {len(raw)} atlas(es), range {R:.3f}, {time.time() - t0:.0f}s'); return man

def preview_lightmap(objs, out_dir, name):
    """swap in unlit base*lightmap materials to eyeball the bake inside Blender (destructive; run on a copy)"""
    man = json.loads((Path(out_dir) / f'{name}_lm.json').read_text())
    for o in objs:
        a = man['atlases'][int(o['lightmap'].rsplit('_lm', 1)[1])]
        for s in o.material_slots:
            m = s.material = s.material.copy(); nt = m.node_tree; p = principled(m)[0]; t = nt.nodes.new('ShaderNodeTexImage'); t.image = M.image(Path(out_dir) / a['file']); u = nt.nodes.new('ShaderNodeUVMap'); u.uv_map = 'UV2'; nt.links.new(u.outputs[0], t.inputs[0]); mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1; nt.links.new(t.outputs[0], mx.inputs[6]); bc = p.inputs['Base Color']
            if bc.links: nt.links.new(bc.links[0].from_socket, mx.inputs[7])
            e = nt.nodes.new('ShaderNodeEmission'); e.inputs[1].default_value = a['range']; nt.links.new(mx.outputs[2], e.inputs[0]); nt.links.new(e.outputs[0], next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL').inputs[0])

# ---------------------------------------------------------------- light probes for characters, instanced props, foliage
def bake_probes(out_file, bounds, step=2.0, heights=(0.4, 1.8), samples=128):
    """Irradiance probe grid. bounds = (xmin, ymin, xmax, ymax) in Blender metres. JSON in game axes; sampled by ProbeGrid in engine/bakedlight.js."""
    sc = bpy.context.scene; M.gpu(); xs = np.arange(bounds[0], bounds[2] + 1e-3, step); ys = np.arange(bounds[1], bounds[3] + 1e-3, step); P = [(x, y, z) for z in heights for y in ys for x in xs]; D = [(1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1), (0, 0, -1)]; n = len(P) * 6; S = int(np.ceil(np.sqrt(n))); px = 4; size = S * px; V, Fc, U = [], [], []
    for a, p in enumerate(P):
        for b, d in enumerate(D):
            d = np.array(d, float); q = np.cross(d, (0, 0, 1) if abs(d[2]) < .5 else (0, 1, 0)); r = np.cross(d, q); c = np.array(p) + d * .01; i = len(V); V += [tuple(c + (-q + r) * .01), tuple(c + (-q - r) * .01), tuple(c + (q - r) * .01), tuple(c + (q + r) * .01)]; f = [i, i + 1, i + 2, i + 3]; nn = np.cross(np.array(V[i + 1]) - V[i], np.array(V[i + 2]) - V[i + 1]); f = f if nn @ d > 0 else f[::-1]; Fc.append(f); k = a * 6 + b; X0, Y0 = k % S, k // S; U += [((X0 + s) / S, (Y0 + t) / S) for s, t in ((0, 0), (1, 0), (1, 1), (0, 1))]
    me = bpy.data.meshes.new('pq_probe'); me.from_pydata(V, [], Fc); me.uv_layers.new(name='UVMap').uv.foreach_set('vector', np.array(U, F).ravel()); o = bpy.data.objects.new('pq_probe', me); sc.collection.objects.link(o); m = bpy.data.materials.new('pq_probe'); m.use_nodes = True; me.materials.append(m)
    for v in ('visible_diffuse', 'visible_glossy', 'visible_transmission', 'visible_shadow', 'visible_volume_scatter'): setattr(o, v, False)
    ov = MatOverride([m]); im = new_image('pq_probe', size); ov.target(im); k0 = (sc.cycles.samples, sc.cycles.use_denoising); sc.cycles.samples = samples; sc.cycles.use_denoising = False; select([o]); bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=0, use_clear=True); a = pixels(im)[..., :3].reshape(S, px, S, px, 3).mean((1, 3)).reshape(-1, 3)[:n].reshape(-1, 6, 3); sc.cycles.samples, sc.cycles.use_denoising = k0; bpy.data.images.remove(im); bpy.data.objects.remove(o); bpy.data.meshes.remove(me); bpy.data.materials.remove(m)
    g = np.stack([a[:, 0], a[:, 1], a[:, 4], a[:, 5], a[:, 3], a[:, 2]], 1)   # +x -x +y(up) -y +z(-By) -z in game axes
    Path(out_file).write_text(json.dumps(dict(origin=[float(xs[0]), float(heights[0]), float(-ys[0])], step=step, nx=len(xs), nz=len(ys), heights=list(heights), order='heights,ys(-z),xs,[+x,-x,+y,-y,+z,-z],rgb', data=[round(float(v), 4) for v in g.ravel()]))); print(f'[bake] {len(P)} probes -> {out_file}')

# ---------------------------------------------------------------- props: high to low / unique atlas with AO + edge wear
def _emit(mats, pick):
    undo = []
    for m in mats:
        nt = m.node_tree; out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'); e = nt.nodes.new('ShaderNodeEmission'); s = pick(m, nt)
        if hasattr(s, 'links'): nt.links.new(s, e.inputs[0])
        else: e.inputs[0].default_value = s
        old = out.inputs[0].links[0].from_socket if out.inputs[0].links else None; nt.links.new(e.outputs[0], out.inputs[0]); undo.append((nt, out, old, e))
    return undo
def _unemit(u):
    for nt, out, old, e in u: nt.nodes.remove(e); old and nt.links.new(old, out.inputs[0])

def bake_prop(lows, out_dir, name, size=1024, highs=None, cage=.02, wear=.6, grime=.6, wear_color=None, grime_color='#231c15', edge=.012, ao_dist=.35, samples=48, keep_uv=False, quality=84, ground=True):
    """Bake lows (list, share one atlas) into <name>_basecolor/_normal/_orm.webp and assign a single material 'name'.
    Sources are the lows' own node materials, or highs (list) projected on them. AO goes to ORM.r and tints grime; convex edges get wear
    (lighter, smoother, metal shows). Returns the material. lows must have applied scale."""
    t0 = time.time(); sc = bpy.context.scene; M.gpu(); out_dir = Path(out_dir); out_dir.mkdir(parents=True, exist_ok=True); lows = [apply_modifiers(o) for o in lows]; src = highs or lows; mats = {s.material for o in src for s in o.material_slots if s.material}; cy = sc.cycles; k0 = (cy.samples, cy.use_denoising); cy.use_denoising = False
    for o in lows:
        if not o.material_slots: o.data.materials.append(_grey()); mats.add(_grey())
    if not keep_uv: smart_uv(lows, 'Atlas', margin=4 / size)
    lay = 'UVMap' if keep_uv else 'Atlas'; lm = {s.material for o in lows for s in o.material_slots if s.material}; tn = []
    for m in lm: t = m.node_tree.nodes.new('ShaderNodeTexImage'); m.node_tree.nodes.active = t; tn.append((m.node_tree, t))
    def run(kind, spp, fill=(0, 0, 0, 0), **k):
        im = new_image('pq_p', size, fill=fill); [setattr(t, 'image', im) for _, t in tn]; [setattr(nt.nodes, 'active', t) for nt, t in tn]; cy.samples = spp
        for i, o in enumerate(lows):
            o.data.uv_layers.active = o.data.uv_layers[lay]
            if highs: select([h for h in highs if h.get('for', o.name) == o.name] + [o], o)
            else: select([o], o)
            bpy.ops.object.bake(type=kind, use_clear=i == 0, margin=8, use_selected_to_active=bool(highs), cage_extrusion=cage, max_ray_distance=cage * 2.5 if highs else 0, uv_layer=lay, **k)
        a = pixels(im)[..., :3].copy(); bpy.data.images.remove(im); return a
    def inp(key): return lambda m, nt: (lambda i: i.links[0].from_socket if i.links else (tuple(i.default_value) if hasattr(i.default_value, '__len__') else (i.default_value,) * 3 + (1,)))(principled(m)[0].inputs[key]) if principled(m) else (.5, .5, .5, 1)
    def emit(pick, spp=8): u = _emit(mats, pick); a = run('EMIT', spp); _unemit(u); return a
    nrm = run('NORMAL', 16, normal_space='TANGENT'); base = emit(inp('Base Color')); rough = emit(inp('Roughness'))[..., 0]; metal = emit(inp('Metallic'))[..., 0]
    def aon(inside, dist, spp):
        def pick(m, nt): n = nt.nodes.new('ShaderNodeAmbientOcclusion'); n.inside = inside; n.only_local = inside; n.samples = 16; n.inputs['Distance'].default_value = dist; n['pq'] = 1; return n.outputs[0]
        others = [(o, o.hide_render) for o in sc.objects if o not in src]; [setattr(o, 'hide_render', True) for o, _ in others]; a = emit(pick, spp); [setattr(o, 'hide_render', h) for o, h in others]
        for m in mats: [m.node_tree.nodes.remove(n) for n in list(m.node_tree.nodes) if n.get('pq')]
        return a[..., 0]
    ao = denoise(np.repeat(aon(False, ao_dist, samples)[..., None], 3, -1))[..., 0]; ed = np.clip(1 - denoise(np.repeat(aon(True, edge, samples)[..., None], 3, -1))[..., 0], 0, 1)
    T = X.Tile(1, size, seed=sum(map(ord, name))); n1, n2 = T.fbm(6, 6, 1, gain=.6), T.fbm(40, 4, 2); W = X.step(.30, .62, ed + (n1 - .5) * .5 + (n2 - .5) * .35) * wear; G = X.sat((1 - ao) * 1.5 + (n1 - .5) * .5) * grime
    col = srgb(base); wc = X.rgb(wear_color) if wear_color else np.clip(col * 1.45 + .10, 0, 1); col = X.mix(col, wc, W); col = X.mix(col, grime_color, G * .75); col = col * (1 - .35 * (1 - ao))[..., None]; rough = X.sat(rough * (1 - .25 * W) + .2 * G); metal = X.sat(metal * (1 - .8 * G))
    for k, a, q in (('basecolor', col, quality), ('normal', nrm, 88), ('orm', np.stack([ao, np.clip(rough, .05, 1), metal], -1), 80)): save_webp(out_dir / f'{name}_{k}.webp', a, q)
    for nt, t in tn: nt.nodes.remove(t)
    mat = image_material(name, out_dir / f'{name}_basecolor.webp', out_dir / f'{name}_normal.webp', out_dir / f'{name}_orm.webp')
    for o in lows:
        me = o.data; 
        for l in [l.name for l in me.uv_layers if l.name != lay]: me.uv_layers.remove(me.uv_layers[l])
        me.uv_layers[0].name = 'UVMap'; me.materials.clear(); me.materials.append(mat); me.polygons.foreach_set('material_index', np.zeros(len(me.polygons), np.int32))
    cy.samples, cy.use_denoising = k0; print(f'[bake] prop {name} {time.time() - t0:.0f}s'); return mat

def image_material(name, base, normal=None, orm=None, alpha=None, double=False, uv='UVMap'):
    """glTF-friendly material from image files. alpha: None | cutoff (mask)"""
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; N, L = nt.nodes, nt.links; b = principled(m)[0]; u = N.new('ShaderNodeUVMap'); u.uv_map = uv
    def t(p, d): x = N.new('ShaderNodeTexImage'); x.image = M.image(p, d); L.new(u.outputs[0], x.inputs[0]); return x
    c = t(base, False); L.new(c.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .8
    if orm: o = t(orm, True); s = N.new('ShaderNodeSeparateColor'); L.new(o.outputs[0], s.inputs[0]); L.new(s.outputs[1], b.inputs['Roughness']); L.new(s.outputs[2], b.inputs['Metallic']); g = N.new('ShaderNodeGroup'); g.node_tree = M.ao_group(); L.new(s.outputs[0], g.inputs[0])
    if normal: n = t(normal, True); q = N.new('ShaderNodeNormalMap'); q.uv_map = uv; L.new(n.outputs[0], q.inputs[1]); L.new(q.outputs[0], b.inputs['Normal'])
    if alpha is not None: r = N.new('ShaderNodeMath'); r.operation = 'GREATER_THAN'; r.inputs[1].default_value = alpha; L.new(c.outputs[1], r.inputs[0]); L.new(r.outputs[0], b.inputs['Alpha'])
    m.use_backface_culling = not double; return m
