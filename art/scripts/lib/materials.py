"""Tileable PBR material sets. Bake:  node tools/dev/blender.mjs art/scripts/lib/materials.py -- [names|all] [--res 1024] [--ss 2] [--sheet out.png] [--out dir]
Use in Blender:  from lib import materials as M;  mat = M.material('stone_blocks', tint=(1,1,1), rough=1.0)"""
import bpy, sys, os, json, time, subprocess, numpy as np
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from lib import recipes, texsynth as X
ROOT = Path(__file__).resolve().parents[3]; OUT = ROOT / 'public/realms/materials'; LIB = Path(__file__).resolve().parent
TMP = Path(os.environ.get('PQ_TMP') or (Path(os.environ.get('TEMP', '/tmp')) / 'pq-art')); TMP.mkdir(parents=True, exist_ok=True)

def node(script, arg):
    f = TMP / f'job-{os.getpid()}.json'; f.write_text(json.dumps(arg)); subprocess.run(['node', str(script), '@' + str(f)], check=True, cwd=str(ROOT))

def synth(name, res=1024, ss=2, out=None):
    fn, metres, opt = recipes.R[name]; t = time.time(); T = X.Tile(metres, res * ss, seed=sum(map(ord, name)))
    r = fn(T); h = r['h'].astype(X.F); h = h - h.mean(); ao = T.ao(h, r.get('ao_r', (.004, .015, .05)), r.get('ao_k', 1.4)); full = lambda a: a if getattr(a, 'ndim', 0) == 2 else np.full_like(h, a)
    col = np.clip(r['col'], 0, 1) * (1 - .28 * (1 - ao))[..., None]; nrm = T.normal(h, r.get('strength', 1.0)); orm = np.stack([ao, np.clip(full(r['rough']), .04, 1), full(r['metal'])], -1)
    if ss > 1: col, nrm, orm, h = (X.down(a, ss) for a in (col, nrm, orm, h))
    nrm = nrm / np.linalg.norm(nrm, axis=-1, keepdims=True); lo, hi = np.percentile(h, [.1, 99.9]); d = Path(out or OUT) / name; d.mkdir(parents=True, exist_ok=True); jobs = []
    for k, a, q in (('basecolor', col, 80), ('normal', nrm * .5 + .5, 82), ('orm', orm, 72), ('height', np.clip((h - lo) / (hi - lo), 0, 1), 85)):
        p = TMP / f'{name}_{k}_{os.getpid()}.png'; X.png(p, a); jobs.append({'in': str(p), 'out': str(d / f'{k}.webp'), 'q': q, 'quiet': True, **({'size': 512, 'gray': True} if k == 'height' else {})})
    node(LIB / 'webp.mjs', jobs); [os.remove(j['in']) for j in jobs]
    info = dict(tile=metres, heightRange=round(float(hi - lo), 4), avg=[round(float(x), 3) for x in col.mean((0, 1))], size=res); (d / 'info.json').write_text(json.dumps(info))
    kb = sum(f.stat().st_size for f in d.glob('*.webp')) // 1024; print(f'[mat] {name} {time.time() - t:.1f}s {kb} KB range {info["heightRange"]} m')

def index():
    j = {d.name: json.loads((d / 'info.json').read_text()) for d in sorted(OUT.iterdir()) if (d / 'info.json').exists()}; (OUT / 'materials.json').write_text(json.dumps(j, indent=0))

def info(name): return json.loads((OUT / name / 'info.json').read_text())
def tile(name): return info(name)['tile']

def image(path, data=False):
    im = bpy.data.images.load(str(path), check_existing=True); im.colorspace_settings.name = 'Non-Color' if data else 'sRGB'; p = Path(path); im.name = f'{p.parent.name}_{p.stem}' if p.stem in ('basecolor', 'normal', 'orm') else p.stem; return im

def ao_group():
    g = bpy.data.node_groups.get('glTF Material Output')
    if not g: g = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree'); g.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
    return g

def material(name, tint=None, rough=1.0, normal=1.0, scale=1.0, alias=None, vcol=None, root=None, emission=None, uv='UVMap'):
    """Principled material from a baked set. UVs are expected in TILE units (use kit.box_uv(obj, name)). tint multiplies base colour (exports as
    baseColorFactor), vcol = name of a colour attribute multiplied in (exports as COLOR_0). Same args -> same datablock, so meshes batch."""
    key = alias or '_'.join([name] + ([('%02x%02x%02x' % tuple(int(c * 255) for c in tint))] if tint else []) + ([f'r{rough:g}'] if rough != 1 else []) + (['v'] if vcol else []))
    m = bpy.data.materials.get(key)
    if m: return m
    d = Path(root or OUT) / name; m = bpy.data.materials.new(key); m.use_nodes = True; m['pq_mat'] = name; nt = m.node_tree; N, L = nt.nodes, nt.links; b = next(n for n in N if n.type == 'BSDF_PRINCIPLED')
    uvn = N.new('ShaderNodeUVMap'); uvn.uv_map = uv; vec = uvn.outputs[0]
    if scale != 1: mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (scale, scale, 1); L.new(vec, mp.inputs[0]); vec = mp.outputs[0]
    def tex(f, data):
        t = N.new('ShaderNodeTexImage'); t.image = image(d / f, data); L.new(vec, t.inputs[0]); return t
    c = tex('basecolor.webp', False).outputs[0]
    def mulc(a, other, const=None):
        x = N.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; L.new(a, x.inputs[6]); (L.new(other, x.inputs[7]) if const is None else setattr(x.inputs[7], 'default_value', (*const, 1))); return x.outputs[2]
    if vcol: a = N.new('ShaderNodeVertexColor'); a.layer_name = vcol; c = mulc(c, a.outputs[0])
    if tint: c = mulc(c, None, tint)
    L.new(c, b.inputs['Base Color']); o = tex('orm.webp', True); s = N.new('ShaderNodeSeparateColor'); L.new(o.outputs[0], s.inputs[0]); L.new(s.outputs[2], b.inputs['Metallic'])
    if rough != 1: q = N.new('ShaderNodeMath'); q.operation = 'MULTIPLY'; q.inputs[1].default_value = rough; L.new(s.outputs[1], q.inputs[0]); L.new(q.outputs[0], b.inputs['Roughness'])
    else: L.new(s.outputs[1], b.inputs['Roughness'])
    n = tex('normal.webp', True); nm = N.new('ShaderNodeNormalMap'); nm.uv_map = uv; nm.inputs[0].default_value = normal; L.new(n.outputs[0], nm.inputs[1]); L.new(nm.outputs[0], b.inputs['Normal'])
    g = N.new('ShaderNodeGroup'); g.node_tree = ao_group(); L.new(s.outputs[0], g.inputs[0])
    if emission: b.inputs['Emission Color'].default_value = (*emission[:3], 1); b.inputs['Emission Strength'].default_value = emission[3]
    return m

def gpu(scene=None):
    """Cycles on OPTIX/CUDA with CPU fallback"""
    s = scene or bpy.context.scene; s.render.engine = 'CYCLES'; p = bpy.context.preferences.addons['cycles'].preferences
    for t in ('OPTIX', 'CUDA'):
        try:
            p.compute_device_type = t; p.get_devices(); on = [d for d in p.devices if d.type == t]
            if on:
                for d in p.devices: d.use = d.type == t
                s.cycles.device = 'GPU'; return t
        except Exception: pass
    s.cycles.device = 'CPU'; return 'CPU'

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene
    if not s.world: s.world = bpy.data.worlds.new('World')
    s.world.use_nodes = True; return s

def sheet(names, out, root=None, w=1500, cols=3, samples=40):
    """contact sheet: floor/wall corner at true scale plus a sphere, warm key + cool fill at grazing angles"""
    s = reset(); gpu(s); s.cycles.samples = samples; s.cycles.use_denoising = True; s.view_settings.view_transform = 'AgX'; bg = next(n for n in s.world.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (.35, .45, .6, 1); bg.inputs[1].default_value = .35
    for i, n in enumerate(names):
        m = material(n, root=root); t = json.loads((Path(root or OUT) / n / 'info.json').read_text())['tile']; x = (i % cols) * 2.3; z = -(i // cols) * 1.75; k = 1 / t * (t if t < .9 else 1.35) ; k = {True: .5 / t, False: 1.35 / t}[t < .9] 
        me = bpy.data.meshes.new(n); W, H = 1.12, .85; vs = [(x - W, 0, z - H), (x + W, 0, z - H), (x + W, 0, z + H), (x - W, 0, z + H)]; me.from_pydata(vs, [], [(0, 1, 2, 3)]); uv = me.uv_layers.new(name='UVMap'); [setattr(uv.data[j], 'uv', ((vs[j][0] - x + W) * k, (vs[j][2] - z + H) * k)) for j in range(4)]; me.materials.append(m); o = bpy.data.objects.new(n, me); s.collection.objects.link(o)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=96, ring_count=48, radius=.42, location=(x + .6, -.45, z - .3)); q = bpy.context.object; bpy.ops.object.shade_smooth(); q.data.materials.append(m)
        for l in q.data.uv_layers[0].data: l.uv = (l.uv[0] * round(2.6 * k) , l.uv[1] * 1.3 * k)
        q.data.uv_layers[0].name = 'UVMap'
        L = bpy.data.lights.new('k', 'AREA'); L.energy = 60; L.size = .35; L.color = (1, .82, .62); lo = bpy.data.objects.new('k', L); lo.location = (x - 1.1, -1.15, z + .95); s.collection.objects.link(lo); from mathutils import Vector; lo.rotation_euler = (Vector((x + .2, 0, z - .1)) - lo.location).to_track_quat('-Z', 'Y').to_euler()
    rows = (len(names) + cols - 1) // cols; cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.data.type = 'ORTHO'; aw, ah = cols * 2.3, rows * 1.75; cam.data.ortho_scale = max(aw, ah); cam.location = ((cols - 1) * 1.15, -5, -(rows - 1) * .875); cam.rotation_euler = (1.5708, 0, 0); s.collection.objects.link(cam); s.camera = cam
    s.render.resolution_x = w; s.render.resolution_y = int(w * ah / aw); s.render.image_settings.file_format = 'JPEG'; s.render.image_settings.quality = 90; s.render.filepath = str(out); bpy.ops.render.render(write_still=True); print('[sheet]', out)

if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []; o = {}
    names = []; it = iter(a)
    for x in it: (o.__setitem__(x[2:], next(it)) if x.startswith('--') else names.append(x))
    names = list(recipes.R) if not names or names == ['all'] else names
    if 'nobake' not in o:
        bad = []
        for n in names:
            try: synth(n, int(o.get('res', 1024)), int(o.get('ss', 2)), o.get('out'))
            except Exception: import traceback; traceback.print_exc(); bad.append(n)
        names = [n for n in names if n not in bad]; print('[mat] failed:', bad) if bad else None
    if 'out' not in o: index()
    if 'sheet' in o:
        for i in range(0, len(names), 6): sheet(names[i:i + 6], str(Path(o['sheet']).with_suffix('')) + f'_{i // 6}.jpg', o.get('out'))
