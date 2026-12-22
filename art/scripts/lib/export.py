"""Export to GLB and ship. merge_static() -> few draw calls; export(objs, 'public/realms/x/env.glb') runs ship-glb.mjs."""
import bpy, subprocess, os, math
from pathlib import Path
from collections import defaultdict
from . import materials as M

def merge_static(objs, cell=None, name='static'):
    """join objects that share a lightmap atlas (and, with cell=metres, a grid square so frustum culling still works). Call AFTER baking.
    o['keep']=True, linked duplicates (instances), children and parents are left alone. Returns the new object list."""
    from .kit import join, freeze
    g = defaultdict(list); out = []; parents = {o.parent for o in bpy.data.objects if o.parent}
    for o in objs:
        if o.type != 'MESH' or o.get('keep') or o.data.users > 1 or o.parent or o in parents: out.append(o); continue
        c = o.matrix_world @ (sum((__import__('mathutils').Vector(b) for b in o.bound_box), __import__('mathutils').Vector()) / 8); g[(o.get('lightmap', ''), *( (math.floor(c.x / cell), math.floor(c.y / cell)) if cell else ()))].append(o)
    for i, (k, v) in enumerate(sorted(g.items(), key=lambda kv: str(kv[0]))):
        for o in v:
            freeze(o)
            for l in [l.name for l in o.data.uv_layers if l.name not in ('UVMap', 'UV2')]: o.data.uv_layers.remove(o.data.uv_layers[l])
        out.append(join(v, f'{name}_{i}'))
    return out

def fix_uv_order(o):
    """TEXCOORD_0 = UVMap, TEXCOORD_1 = UV2"""
    import numpy as np; me = o.data; n = [l.name for l in me.uv_layers]
    if 'UV2' in n and n.index('UV2') != 1:
        d = {}
        for k in n: a = np.empty(len(me.loops) * 2, np.float32); me.uv_layers[k].uv.foreach_get('vector', a); d[k] = a
        for k in n: me.uv_layers.remove(me.uv_layers[k])
        for k in ('UVMap', 'UV2'): me.uv_layers.new(name=k, do_init=False).uv.foreach_set('vector', d.get(k, d['UV2']))
    if me.uv_layers: me.uv_layers.active_index = 0; me.uv_layers[0].active_render = True

def export(objs, path, ship=True, args=(), animations=False, vcol=True):
    """objs + parents/children relation kept. extras = custom properties. args = extra ship-glb flags e.g. ['--tris','300000']"""
    from .bake import select, apply_modifiers
    path = Path(path); path = path if path.is_absolute() else M.ROOT / path; path.parent.mkdir(parents=True, exist_ok=True); raw = M.TMP / f'{path.stem}_{os.getpid()}_raw.glb'; meshes = {o for o in objs if o.type == 'MESH'}
    for o in meshes:
        if not any(m.type == 'ARMATURE' for m in o.modifiers) and o.modifiers: apply_modifiers(o)
        fix_uv_order(o)
    select(list(objs)); bpy.ops.export_scene.gltf(filepath=str(raw), export_format='GLB', use_selection=True, export_yup=True, export_extras=True, export_apply=False, export_image_format='AUTO', export_texcoords=True, export_normals=True, export_attributes=False, export_animations=animations, export_lights=False, export_cameras=False, export_vertex_color='MATERIAL' if vcol else 'NONE', export_materials='EXPORT', export_shared_accessors=True)
    print(f'[export] raw {raw.stat().st_size / 1e6:.1f} MB')
    if ship: r = subprocess.run(['node', str(M.ROOT / 'tools/dev/ship-glb.mjs'), str(raw), str(path), *map(str, args)], cwd=str(M.ROOT), capture_output=True, text=True); print(r.stdout, r.stderr[-1500:]); os.remove(raw); 
    else: path.write_bytes(raw.read_bytes()); os.remove(raw); return path
    if r.returncode: raise SystemExit(f'ship-glb failed for {path}')
    return path
