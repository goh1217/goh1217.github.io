"""Modelling helpers. Blender axes (Z up, metres). Every builder returns a linked object with origin at its base centre, bevelled,
weighted normals, UVMap in tile units for its material (materials.py name or a bpy material). Style args: see README.md."""
import bpy, bmesh, math, random, numpy as np
from mathutils import Vector, Matrix, Quaternion, noise as mn
from mathutils.bvhtree import BVHTree
from . import materials as M
F = np.float32

# ---------------------------------------------------------------- basics
GRAIN_U = ('wood_dark', 'planks_dark', 'paint_chipped')   # grain runs along texture u; bark runs along v
def _swap(U): return [(v, u) for u, v in U]
def mat(m): return M.material(m) if isinstance(m, str) else m
def coll(name):
    c = bpy.data.collections.get(name)
    if not c: c = bpy.data.collections.new(name); bpy.context.scene.collection.children.link(c)
    return c
def mesh(name, V, Fc, m=None, smooth=40, uv=None, loc=(0, 0, 0), rot=(0, 0, 0), strip=False):
    """V (n,3), faces list. uv: per-corner array or None (box projection)"""
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(map(float, v)) for v in V], [], [tuple(int(i) for i in f) for f in Fc]); strip and me.attributes.new('lm_keep', 'INT', 'FACE').data.foreach_set('value', np.ones(len(me.polygons), np.int32)); me.validate(clean_customdata=False); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); o.location = loc; o.rotation_euler = rot
    if m is not None: me.materials.append(mat(m))
    if uv is not None: me.uv_layers.new(name='UVMap').uv.foreach_set('vector', np.asarray(uv, F).ravel())
    shade(o, smooth); 
    if uv is None: box_uv(o)
    return o
def shade(o, angle=40):
    me = o.data; me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); me.set_sharp_from_angle(angle=math.radians(angle)); return o
def verts(o): a = np.empty(len(o.data.vertices) * 3, F); o.data.vertices.foreach_get('co', a); return a.reshape(-1, 3)
def set_verts(o, a): o.data.vertices.foreach_set('co', np.asarray(a, F).ravel()); o.data.update()
def apply(o):
    from .bake import apply_modifiers; return apply_modifiers(o)
def mod(o, kind, **k):
    m = o.modifiers.new(kind, kind); [setattr(m, a, v) for a, v in k.items()]; return apply(o)
def bevel(o, w=.01, seg=2, angle=35, weighted=True):
    m = o.modifiers.new('b', 'BEVEL'); m.width = w; m.segments = seg; m.limit_method = 'ANGLE'; m.angle_limit = math.radians(angle); m.use_clamp_overlap = True; m.miter_outer = 'MITER_ARC'
    if weighted: n = o.modifiers.new('n', 'WEIGHTED_NORMAL'); n.weight = 80; n.keep_sharp = False
    o.data.polygons.foreach_set('use_smooth', np.ones(len(o.data.polygons), bool)); a = o.data.attributes.get('sharp_edge'); a and o.data.attributes.remove(a); return apply(o)
def decimate(o, tris):
    n = sum(len(p.vertices) - 2 for p in o.data.polygons); return mod(o, 'DECIMATE', ratio=max(tris / n, .01), use_collapse_triangulate=True) if n > tris else o
def join(objs, name=None):
    """merge into the first object (keeps its origin)"""
    from .bake import select; objs = [o for o in objs if o]; [apply(o) for o in objs]; select(objs, objs[0]); len(objs) > 1 and bpy.ops.object.join(); o = objs[0]; o.name = name or o.name; o.data.name = o.name; return o
def freeze(o):
    """apply rotation/scale/location into the mesh"""
    if o.data.users > 1: o.data = o.data.copy()
    o.data.transform(o.matrix_basis); o.matrix_basis = Matrix(); return o
def drop_faces(o, *dirs):
    """delete faces nobody sees, e.g. drop_faces(floor, '-z'): saves triangles and lightmap texels. Local axes."""
    D = {a: Vector([(1 if a[0] == '+' else -1) * (c == a[1]) for c in 'xyz']) for a in dirs}; bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm, geom=[f for f in bm.faces if any(f.normal.dot(d) > .98 for d in D.values())], context='FACES'); bm.to_mesh(o.data); bm.free(); return o
def place(o, loc=None, rot=None, scale=None):
    if loc is not None: o.location = loc
    if rot is not None: o.rotation_euler = rot if hasattr(rot, '__len__') else (0, 0, rot)
    if scale is not None: o.scale = scale if hasattr(scale, '__len__') else (scale,) * 3
    bpy.context.view_layer.update(); return o
def dup(o, loc=None, rot=None, scale=None, name=None):
    """linked duplicate -> exported as a GPU instance"""
    d = o.copy(); d.name = name or o.name; bpy.context.scene.collection.objects.link(d); return place(d, loc, rot, scale)

# ---------------------------------------------------------------- noise on points
def noise3(P, freq=1., seed=0, octaves=4, gain=.5):
    """vectorised gradient noise, about -1..1"""
    P = np.asarray(P, np.float64) * freq + seed * 17.31; t = 0; a = 1; tot = 0
    for o in range(octaves):
        i = np.floor(P).astype(np.int64); f = P - i; w = f * f * f * (f * (f * 6 - 15) + 10); r = 0
        for c in range(8):
            d = np.array([c & 1, c >> 1 & 1, c >> 2 & 1]); q = i + d; h = (q[..., 0] * 73856093 ^ q[..., 1] * 19349663 ^ q[..., 2] * 83492791 ^ (o * 2654435761 + seed * 7919)) & 0xffffffff; h = (h ^ h >> 13) * 1274126177 & 0xffffffff; h ^= h >> 16
            g = np.stack([(h & 1023) / 511.5 - 1, (h >> 10 & 1023) / 511.5 - 1, (h >> 20 & 1023) / 511.5 - 1], -1); k = np.where(d == 1, w, 1 - w).prod(-1); r = r + k * (g * (f - d)).sum(-1)
        t = t + r * a; tot += a; a *= gain; P = P * 2.03 + 11.7
    return t / tot * 1.6
def displace(o, amt=.02, freq=2., seed=0, octaves=4, along_normal=True, mask=None, uv=True):
    """push vertices by noise; o needs enough geometry (see subdivide)"""
    P = verts(o); n = noise3(P, freq, seed, octaves); n = n if mask is None else n * mask(P)
    if along_normal: N = np.empty(len(P) * 3, F); o.data.vertices.foreach_get('normal', N); set_verts(o, P + N.reshape(-1, 3) * n[:, None] * amt)
    else: set_verts(o, P + np.stack([n, noise3(P, freq, seed + 5, octaves), noise3(P, freq, seed + 9, octaves)], -1) * amt)
    return o
def subdivide(o, edge=.15, passes=8):
    """split edges longer than edge metres"""
    bm = bmesh.new(); bm.from_mesh(o.data)
    for _ in range(passes):
        e = [x for x in bm.edges if x.calc_length() > edge * 1.35]
        if not e: break
        bmesh.ops.subdivide_edges(bm, edges=e, cuts=1, use_grid_fill=True)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4]); bm.to_mesh(o.data); bm.free(); o.data.update(); return o

# ---------------------------------------------------------------- UVs
def box_uv(o, material=None, along=None, offset=None, scale=1., world=False, soft=0):
    """box projection at the material's true scale (UV 1 = one tile). along='x'|'y'|'z': texture u (plank direction) follows that axis.
    offset: seed or (u,v) so repeated pieces do not repeat texture. world=True keeps the texture continuous over adjoining modules.
    soft=n picks the projection axis from normals relaxed n times (rocks: fewer, larger patches)."""
    me = o.data; mats = [material or (s.material and s.material.get('pq_mat')) for s in o.material_slots] or [material]; tl = {}
    for k in mats:
        try: tl[k] = M.tile(k) if k else 1.
        except Exception: tl[k] = 1.
    n = len(me.loops); lay = me.uv_layers.get('UVMap') or me.uv_layers.new(name='UVMap'); P = verts(o)
    if world: bpy.context.view_layer.update(); W = np.array(o.matrix_world); P = P @ W[:3, :3].T + W[:3, 3]
    else: P = P * np.array(o.scale)
    vi = np.empty(n, np.int32); me.loops.foreach_get('vertex_index', vi); np_ = len(me.polygons); ls = np.empty(np_, np.int32); lt = ls.copy(); mi = ls.copy(); me.polygons.foreach_get('loop_start', ls); me.polygons.foreach_get('loop_total', lt); me.polygons.foreach_get('material_index', mi); N = np.empty(np_ * 3, F); me.polygons.foreach_get('normal', N); N = N.reshape(-1, 3)
    if soft:
        fi0 = np.repeat(np.arange(np_), lt); nv = len(me.vertices)
        for _ in range(soft): vn = np.stack([np.bincount(vi, N[fi0, k], nv) for k in range(3)], -1); N = np.stack([np.bincount(fi0, vn[vi, k], np_) for k in range(3)], -1); N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-6)
    if world: N = N @ np.linalg.inv(W[:3, :3])
    fi = np.repeat(np.arange(np_), lt); A = np.abs(N) * np.array([1, 1, 1.01]); ax = A.argmax(1)[fi]; s = np.sign(np.take_along_axis(N, A.argmax(1)[:, None], 1)[:, 0])[fi]; s = np.where(s == 0, 1, s); p = P[vi]
    u = np.where(ax == 0, p[:, 1] * s, np.where(ax == 1, -p[:, 0] * s, p[:, 0])); v = np.where(ax == 2, p[:, 1] * s, p[:, 2])
    if along:
        k = 'xyz'.index(along); ua = np.where(ax == 0, 1, 0); va = np.where(ax == 2, 1, 2); sw = va == k; u, v = np.where(sw, v, u), np.where(sw, -u, v)
    t = np.array([tl[mats[min(i, len(mats) - 1)]] for i in range(max(len(mats), 1))])[np.clip(mi, 0, len(mats) - 1)][fi] / scale
    if offset is None: offset = (0, 0)
    elif not hasattr(offset, '__len__'): r = random.Random(offset); offset = (r.random(), r.random())
    lay.uv.foreach_set('vector', np.stack([u / t + offset[0], v / t + offset[1]], -1).astype(F).ravel()); return o

# ---------------------------------------------------------------- solids
def box(name, size, m='stone_blocks', bev=.012, loc=(0, 0, 0), rot=(0, 0, 0), seg=2, along=None, seed=None):
    """size (x,y,z), sits on z=0"""
    x, y, z = size[0] / 2, size[1] / 2, size[2]; V = [(-x, -y, 0), (x, -y, 0), (x, y, 0), (-x, y, 0), (-x, -y, z), (x, -y, z), (x, y, z), (-x, y, z)]
    o = mesh(name, V, [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], m, loc=loc, rot=rot)
    if bev: bevel(o, min(bev, min(size) * .45), seg)
    return box_uv(o, along=along, offset=seed)
def stone(name, size, m='rock_mossy', seed=0, chip=.5, round_=.12, detail=.09, tris=700, loc=(0, 0, 0), rot=(0, 0, 0)):
    """worn, chipped ashlar / rubble block"""
    o = box(name, size, None, 0); subdivide(o, max(detail * max(size), .02)); h = np.array([size[0] / 2, size[1] / 2, size[2] / 2]); P = verts(o) - [0, 0, h[2]]; k = min(size); n = noise3(P / k, 1.1, seed, 4); n2 = noise3(P / k, 3.1, seed + 3, 3); r = k * np.clip(round_ * (1 + n * 1.6 * chip) + chip * .30 * np.clip(n * 2 - .55, 0, 1) + .03 * n2, .02, .48)[:, None]
    q = np.clip(P, -h + r, h - r); d = P - q; l = np.linalg.norm(d, axis=1, keepdims=True); P = q + d / np.maximum(l, 1e-6) * np.minimum(r, np.maximum(l, r)) * (l > 1e-6); P = P + (P / (np.linalg.norm(P, axis=1, keepdims=True) + 1e-6)) * (n2 * k * .035 * chip)[:, None]; set_verts(o, P + [0, 0, h[2]])
    o.data.materials.append(mat(m)); decimate(o, tris); shade(o, 38); place(o, loc, rot); return box_uv(o, offset=seed, soft=2)
def rock(name, size=1., m='rock_cliff', seed=0, planes=14, rough=.10, squash=(1, .85, .7), tris=900, sub=5, sink=.12, loc=(0, 0, 0), rot=(0, 0, 0)):
    """faceted boulder: sphere clipped by random planes, then eroded. size = longest radius"""
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1); me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); P = verts(o).astype(np.float64); r = np.random.default_rng(seed); P *= 1 + .28 * noise3(P, .8, seed, 2)[:, None]
    for _ in range(planes): n = r.normal(size=3); n /= np.linalg.norm(n); d = .55 + r.random() * .35; k = np.clip(P @ n - d, 0, None); P -= n * (k * .93)[:, None]
    nn = P / np.linalg.norm(P, axis=1, keepdims=True); P += nn * (rough * noise3(P, 2.4, seed + 1, 5) + rough * .5 * np.abs(noise3(P, 5, seed + 2, 3)))[:, None]; P = P * squash * size; P[:, 2] -= P[:, 2].min() + sink * size; set_verts(o, P); me.materials.append(mat(m)); decimate(o, tris); shade(o, 42); place(o, loc, rot); return box_uv(o, offset=seed, soft=5)
def lathe(name, prof, m='stone_blocks', seg=24, flute=0, flute_depth=.0, flute_range=None, smooth=35, loc=(0, 0, 0), rot=(0, 0, 0), cap=True, poly=None):
    """revolve [(radius,z),...] bottom to top. flute = number of flutes within flute_range (z0,z1). poly=8 -> octagonal"""
    seg = poly or (max(seg, flute * 4) if flute else seg); V = []; U = []; pr = [(max(r, 1e-4), z) for r, z in prof]; mm = mat(m); t = M.tile(mm['pq_mat']) if mm and 'pq_mat' in mm else 1.; rm = max(r for r, _ in pr); nu = max(1, round(2 * math.pi * rm / t * 2) / 2) if rm > .08 else max(.25, 2 * math.pi * rm / t); s = 0; S = [0]
    for (a, b), (c, d) in zip(pr, pr[1:]): s += math.hypot(c - a, d - b); S.append(s)
    for r, z in pr:
        for i in range(seg):
            a = 2 * math.pi * (i + (.5 if poly else 0)) / seg; k = 1 - (flute_depth * abs(math.sin(a * flute / 2))**.7 if flute and flute_range and flute_range[0] < z < flute_range[1] else 0); V.append((math.cos(a) * r * k, math.sin(a) * r * k, z))
    Fc = []
    for j in range(len(pr) - 1):
        for i in range(seg): i2 = (i + 1) % seg; Fc.append((j * seg + i, j * seg + i2, (j + 1) * seg + i2, (j + 1) * seg + i)); U += [(i / seg * nu, S[j] / t), ((i + 1) / seg * nu, S[j] / t), ((i + 1) / seg * nu, S[j + 1] / t), (i / seg * nu, S[j + 1] / t)]
    if cap:
        for j, rev in ((0, True), (len(pr) - 1, False)): f = [j * seg + i for i in range(seg)]; f = f[::-1] if rev else f; Fc.append(f); U += [(V[k][0] / t, V[k][1] / t) for k in f]
    if mm and mm.get('pq_mat') in GRAIN_U: U = _swap(U)
    return mesh(name, V, Fc, mm, smooth, U, loc, rot, True)

# ---------------------------------------------------------------- sweeps
def _frames(P, closed=False):
    P = [Vector(p) for p in P]; T = []
    for i in range(len(P)): a = P[i - 1] if i or closed else P[i]; b = P[(i + 1) % len(P)] if i < len(P) - 1 or closed else P[i]; T.append((b - a).normalized())
    n = T[0].orthogonal().normalized(); N = [n]
    for i in range(1, len(P)): n = (T[i - 1].rotation_difference(T[i]) @ N[-1]); n = (n - T[i] * n.dot(T[i])).normalized(); N.append(n)
    return P, T, N
def tube(name, pts, radius=.02, m='iron_rusted', seg=8, strands=0, twist=0., smooth=60, caps=True, closed=False):
    """tube through points; radius number or list. strands>0 -> laid rope look, twist = turns per metre"""
    P, T, N = _frames(pts, closed); R = radius if hasattr(radius, '__len__') else [radius] * len(P); mm = mat(m); t = M.tile(mm['pq_mat']) if mm and 'pq_mat' in mm else 1.; V = []; L = [0.]
    for a, b in zip(P, P[1:] + P[:1]): L.append(L[-1] + (b - a).length)
    for i, p in enumerate(P):
        b = T[i].cross(N[i])
        for k in range(seg): a = 2 * math.pi * k / seg; r = R[i] * (1 - .28 * (1 - abs(math.cos((a - twist * 6.283 * L[i]) * strands / 2))) if strands else 1); V.append(p + (N[i] * math.cos(a) + b * math.sin(a)) * r)
    Fc = []; U = []; nu = max(.12, round(2 * math.pi * max(R) / t * 8) / 8); n = len(P)
    for i in range(n if closed else n - 1):
        for k in range(seg): k2 = (k + 1) % seg; j = (i + 1) % n; Fc.append((i * seg + k, i * seg + k2, j * seg + k2, j * seg + k)); U += [(L[i] / t, k / seg * nu), (L[i] / t, (k + 1) / seg * nu), (L[i + 1] / t, (k + 1) / seg * nu), (L[i + 1] / t, k / seg * nu)]
    if caps and not closed:
        for f in ([k for k in range(seg)][::-1], [(n - 1) * seg + k for k in range(seg)]): Fc.append(f); U += [(math.cos(k) * .05, math.sin(k) * .05) for k in range(seg)]
    if mm and mm.get('pq_mat') == 'bark': U = _swap(U)
    return mesh(name, V, Fc, mm, smooth, U, strip=True)
def sweep(name, profile, path, m='wood_dark', closed=False, up=(0, 0, 1), smooth=35):
    """mitred moulding. profile [(out,up),...] in metres (out = right of travel), path = 3D points"""
    P = [Vector(p) for p in path]; up = Vector(up); n = len(P); V = []; L = [0.]; mm = mat(m); t = M.tile(mm['pq_mat']) if mm and 'pq_mat' in mm else 1.
    for a, b in zip(P, P[1:] + P[:1]): L.append(L[-1] + (b - a).length)
    for i, p in enumerate(P):
        d0 = (p - P[i - 1]).normalized() if i or closed else None; d1 = (P[(i + 1) % n] - p).normalized() if i < n - 1 or closed else None; d0 = d0 or d1; d1 = d1 or d0; r0 = d0.cross(up).normalized(); r1 = d1.cross(up).normalized(); r = r0 + r1; r = r / max(r.dot(r0), .2)
        V += [p + r * a + up * b for a, b in profile]
    k = len(profile); S = [0.]; Fc = []; U = []
    for a, b in zip(profile, profile[1:]): S.append(S[-1] + math.dist(a, b))
    for i in range(n if closed else n - 1):
        for q in range(k - 1): j = (i + 1) % n; Fc.append((i * k + q, j * k + q, j * k + q + 1, i * k + q + 1)); U += [(L[i] / t, S[q] / t), (L[i + 1] / t, S[q] / t), (L[i + 1] / t, S[q + 1] / t), (L[i] / t, S[q + 1] / t)]
    if not closed:
        for f in ([q for q in range(k)], [(n - 1) * k + q for q in range(k)][::-1]): Fc.append(f); U += [(profile[q % k][0] / t, profile[q % k][1] / t) for q in f]
    return mesh(name, V, Fc, mm, smooth, U, strip=True)
CORNICE = [(0, 0), (.02, 0), (.02, .03), (.035, .045), (.035, .06), (.09, .12), (.11, .125), (.11, .16), (.125, .17), (.125, .19), (0, .19)]   # hangs below path: put path at ceiling - .19
SKIRTING = [(0, 0), (.022, 0), (.022, .13), (.016, .145), (.016, .16), (.006, .18), (0, .18)]
ARCHITRAVE = [(0, 0), (.02, 0), (.028, .012), (.028, .06), (.018, .07), (.018, .09), (.034, .10), (.034, .12), (0, .12)]
RAIL = [(-.02, 0), (.02, 0), (.035, .015), (.035, .04), (.02, .055), (-.02, .055), (-.035, .04), (-.035, .015), (-.02, 0)]

# ---------------------------------------------------------------- architecture
def arch_pts(w, spring, kind='gothic', n=10, rise=None):
    """outline of an opening in the XZ plane, left jamb foot -> over the top -> right jamb foot"""
    h = w / 2; P = [(-h, 0), (-h, spring)]
    if kind == 'round': P += [(-h * math.cos(a), spring + h * math.sin(a)) for a in np.linspace(0, math.pi, n * 2 + 1)[1:-1]]
    elif kind == 'gothic':
        r = rise or w * .85; R = (h * h + r * r) / (2 * h); cx = -h + R; a1 = math.atan2(r, -cx) ; L = [(cx + R * math.cos(a), spring + R * math.sin(a)) for a in np.linspace(math.pi, a1, n + 1)][1:]; P += L + [(-x, z) for x, z in L[:-1][::-1]]
    P += [(h, spring), (h, 0)]; return P
def prism(name, pts, depth, m=None, y=0, bev=0):
    """extrude an XZ outline along Y (centred on y)"""
    n = len(pts); V = [(x, y - depth / 2, z) for x, z in pts] + [(x, y + depth / 2, z) for x, z in pts]; a = sum(x0 * z1 - x1 * z0 for (x0, z0), (x1, z1) in zip(pts, pts[1:] + pts[:1])); f = list(range(n)); q = [f, [i + n for i in f][::-1]] if a > 0 else [f[::-1], [i + n for i in f]]; s = [(i, i + n, (i + 1) % n + n, (i + 1) % n) if a > 0 else (i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
    o = mesh(name, V, q + s, m); return bevel(o, bev) and box_uv(o) if bev else o
def cut(o, cutters, delete=True):
    """boolean difference (exact)"""
    for c in cutters if isinstance(cutters, (list, tuple)) else [cutters]:
        m = o.modifiers.new('c', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.object = c; m.solver = 'EXACT'; apply(o)
        if delete: d = c.data; bpy.data.objects.remove(c); bpy.data.meshes.remove(d)
    me = o.data; bad = [i for i, x in enumerate(me.materials) if x is None]
    if bad and len(bad) < len(me.materials):     # faces cut by a cutter without material take slot 0
        a = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get('material_index', a); a[np.isin(a, bad)] = 0; me.polygons.foreach_set('material_index', a)
        for i in bad[::-1]: me.materials.pop(index=i)
    return o
def wall(name, length, height, thick=.3, m='stone_blocks', openings=(), inner=None, bev=.012, loc=(0, 0, 0), rot=0):
    """along X, centred. openings: dicts x, w, h, z=0, kind='rect'|'round'|'gothic' (h = total height). inner: material for the -Y side... +Y keeps m"""
    o = box(name, (length, thick, height), m, 0); cs = []
    for q in openings:
        w, h, k, z = q['w'], q['h'], q.get('kind', 'rect'), q.get('z', 0); pts = [(-w / 2, 0), (-w / 2, h), (w / 2, h), (w / 2, 0)] if k == 'rect' else arch_pts(w, h - (w / 2 if k == 'round' else w * .85), k, 8); e = -.05 if z == 0 else 0; pts = [(x, zz if zz > 0 else e) for x, zz in pts]; c = prism('cut', pts, thick * 3); c.location = (q['x'], 0, z); bpy.context.view_layer.update(); cs.append(c)
    if cs: cut(o, cs)
    if bev: bevel(o, bev, 1)
    if inner:
        o.data.materials.append(mat(inner)); 
        for p in o.data.polygons:
            if p.normal.y < -.9: p.material_index = 1
    place(o, loc, rot); return box_uv(o)
def quoins(name, pts, depth, m='stone_plain', size=.32, width=.22, seed=0, gap=.004, proud=.0):
    """individual dressed stones along an outline from arch_pts: jambs + voussoirs. One mesh."""
    r = random.Random(seed); P = [Vector((x, 0, z)) for x, z in pts]; S = [0.]
    for a, b in zip(P, P[1:]): S.append(S[-1] + (b - a).length)
    def at(s):
        s = min(max(s, 0), S[-1]); i = min(next((k for k in range(1, len(S)) if S[k] >= s - 1e-6), len(S) - 1), len(S) - 1); t = (s - S[i - 1]) / max(S[i] - S[i - 1], 1e-6); return P[i - 1].lerp(P[i], t)
    def nrm(s): d = (at(s + .02) - at(s - .02)).normalized(); return Vector((-d.z, 0, d.x))
    n = max(3, round(S[-1] / size)); e = [S[-1] * i / n + (r.uniform(-.12, .12) * size if 0 < i < n else 0) for i in range(n + 1)]; out = []
    for i, (a, b) in enumerate(zip(e, e[1:])):
        w = width * (1.35 if i % 2 else 1) * r.uniform(.94, 1.06); a += gap; b -= gap; mid = (a + b) / 2; A, Bm, C = at(a), at(mid), at(b); na, nb, nc = nrm(a), nrm(mid), nrm(b); d = depth / 2 + proud + r.uniform(-.004, .008); ring = [A, Bm, C, C + nc * w, Bm + nb * w, A + na * w]; V = [(p.x, -d, p.z) for p in ring] + [(p.x, d, p.z) for p in ring]; q = mesh(f'{name}_{i}', V, [(0, 1, 4, 5), (1, 2, 3, 4), (11, 10, 7, 6), (10, 9, 8, 7)] + [(k, k + 6, (k + 1) % 6 + 6, (k + 1) % 6) for k in range(6)], m)
        bm = bmesh.new(); bm.from_mesh(q.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(q.data); bm.free(); bevel(q, .012, 2); box_uv(q, offset=seed * 100 + i); out.append(q)
    return join(out, name)
def arch(name, w, h, depth=.5, m='stone_plain', kind='gothic', width=.24, size=.32, seed=0): return quoins(name, arch_pts(w, h - (w / 2 if kind == 'round' else w * .85), kind, 10), depth, m, size, width, seed)
def column(name, height=4., radius=.28, m='stone_plain', style='gothic', seg=28, loc=(0, 0, 0), rot=0):
    """style gothic (octagonal plinth, bell capital) | doric (fluted) | turned (wood newel)"""
    r, H = radius, height
    if style == 'turned': p = [(r, 0), (r, .1 * H), (.8 * r, .12 * H), (.55 * r, .16 * H), (.7 * r, .2 * H), (.95 * r, .32 * H), (.8 * r, .5 * H), (.5 * r, .74 * H), (.75 * r, .78 * H), (.5 * r, .81 * H), (r, .86 * H), (r, H)]; return lathe(name, p, m, 16, loc=loc, rot=(0, 0, rot))
    b = .42 * r / .28; pl = lathe(name + '_p', [(r * 1.75, 0), (r * 1.75, b * .42), (r * 1.62, b * .5), (r * 1.62, b * .62)], m, poly=8, smooth=20); bevel(pl, .012); base = [(r * 1.5, b * .6), (r * 1.55, b * .68), (r * 1.5, b * .78), (r * 1.28, b * .82), (r * 1.2, b * .9), (r * 1.28, b * .97), (r * 1.24, b * 1.04), (r * 1.04, b * 1.08)]
    zc = H - .62 * r / .28; sh = [(r * (1 - .10 * t**1.6 + .015 * math.sin(math.pi * t)), b * 1.1 + (zc - b * 1.1) * t) for t in np.linspace(0, 1, 9)]; cu = .62 * r / .28
    cap = [(r * 1.02, zc + .02 * cu), (r * 1.08, zc + .06 * cu), (r * .98, zc + .11 * cu)] + [(r * (.95 + .62 * t**2.4), zc + cu * (.13 + .5 * t)) for t in np.linspace(0, 1, 6)] + [(r * 1.64, zc + cu * .68), (r * 1.58, zc + cu * .72)]; s = lathe(name, base + sh + cap, m, seg, flute=16 if style == 'doric' else 0, flute_depth=.09, flute_range=(b * 1.3, zc - .1), loc=(0, 0, 0)); ab = lathe(name + '_a', [(r * 1.78, zc + cu * .72), (r * 1.85, zc + cu * .8), (r * 1.85, zc + cu * .93), (r * 1.75, H)], m, poly=8, smooth=20); bevel(ab, .01); return place(join([s, pl, ab], name), loc, rot)
def stairs(name, width=1.6, rise=.17, run=.29, n=10, m='flagstone', side=None, worn=.02, seed=0, loc=(0, 0, 0), rot=0):
    """climbs along +Y from y=0. treads sag where feet fell; solid underneath. collider: a ramp from (0,0,0) to (0,n*run,n*rise)"""
    out = []; r = random.Random(seed)
    for i in range(n):
        o = box(f'{name}_{i}', (width * r.uniform(.995, 1.0), run + .035, rise * r.uniform(.96, 1.)), m, 0); subdivide(o, .16); P = verts(o); top = P[:, 2] > rise * .5; fr = np.clip((-P[:, 1]) / (run / 2), 0, 1); wear = np.exp(-(P[:, 0] / (width * .27))**2) * (.35 + .65 * fr) * worn + .004 * noise3(P + i, 5, seed); P[:, 2] -= wear * top; set_verts(o, P); bevel(o, .014, 2); o.location = (0, run * i + run / 2 - .017, rise * i + r.uniform(-.002, .002)); bpy.context.view_layer.update(); box_uv(o, offset=seed * 50 + i); out.append(freeze(o))
    H, L = rise * n, run * n; b = mesh(name + '_core', [(x, y, z) for x in (-width / 2 + .02, width / 2 - .02) for y, z in ((.02, 0), (L, 0), (L, H - rise - .01), (.02, .01))], [(0, 1, 2, 3)[::-1], (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], side or m); bm = bmesh.new(); bm.from_mesh(b.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(b.data); bm.free(); box_uv(b); return place(join(out + [b], name), loc, rot)
def railing(name, p0, p1, height=.95, style='iron', m=None, m2=None, spacing=None):
    """between two floor points (may slope). iron: twisted bars with collars and scrolls; wood: turned balusters; stone: balustrade"""
    a, b = Vector(p0), Vector(p1); d = b - a; L = d.length; up = Vector((0, 0, 1)); f = Vector((d.x, d.y, 0)).normalized(); out = []; m = m or {'iron': 'iron_rusted', 'wood': 'wood_dark', 'stone': 'stone_plain'}[style]; m2 = m2 or m; sp = spacing or {'iron': .13, 'wood': .15, 'stone': .30}[style]; n = max(2, round(L / sp))
    if style == 'iron':
        for i in range(n + 1):
            q = a + d * i / n; post = i % 8 == 0 or i == n; out.append(tube('r', [q, q + up * (height - (0 if post else .02))], .016 if post else .0075, m, 6 if not post else 8))
            if post: out.append(lathe('k', [(0, 0), (.02, .0), (.03, .02), (.026, .045), (.008, .06), (0, .075)], m, 8, loc=q + up * height, cap=False))
            elif i % 2: out.append(lathe('c', [(.008, 0), (.018, .012), (.02, .02), (.018, .028), (.008, .04)], m, 6, loc=q + up * height * .52, cap=False))
            if not post and i % 2 == 0:
                for s in (-1, 1): out.append(tube('s', [q + up * (height * .5) + f * (s * .052 * t * math.cos(t * 5)) + up * (.052 * t * math.sin(t * 5) + .05 * s) for t in np.linspace(.15, 1, 9)], .005, m, 4))
        for z, r in ((.08, .009), (height - .1, .008)): out.append(tube('h', [a + up * z, b + up * z], r, m, 6))
        out.append(sweep('t', RAIL, [a + up * height, b + up * height], m2))
    else:
        w = .036 if style == 'wood' else .085; z0 = .05 if style == 'wood' else .12; h = height - z0 - (.0 if style == 'wood' else .12); prof = [(w * .8, 0), (w * .8, .06 * h), (w * .4, .1 * h), (w * .65, .18 * h), (w, .32 * h), (w * .72, .5 * h), (w * .38, .76 * h), (w * .6, .8 * h), (w * .4, .84 * h), (w * .8, .92 * h), (w * .8, h)]; src = lathe('b', prof, m, 10 if style == 'wood' else 14)
        for i in range(n): c = src.copy(); c.data = src.data.copy(); bpy.context.scene.collection.objects.link(c); c.location = a + d * (i + .5) / n + up * z0; out.append(c)
        bpy.data.objects.remove(src); pr = RAIL if style == 'wood' else [(-.13, 0), (.13, 0), (.15, .03), (.15, .09), (.12, .12), (-.12, .12), (-.15, .09), (-.15, .03), (-.13, 0)]; out.append(sweep('t', pr, [a + up * (height - (0 if style == 'wood' else .12)), b + up * (height - (0 if style == 'wood' else .12))], m2)); out.append(sweep('b', [(-.03, 0), (.03, 0), (.03, z0), (-.03, z0), (-.03, 0)] if style == 'wood' else [(-.14, 0), (.14, 0), (.14, .08), (.1, .12), (-.1, .12), (-.14, .08), (-.14, 0)], [a, b], m2))
    bpy.context.view_layer.update(); return join([freeze(o) for o in out], name)
def glass(name='glass', color=(.55, .62, .58), rough=.25, emit=None):
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name); m.use_nodes = True; p = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); p.inputs['Base Color'].default_value = (*color, 1); p.inputs['Roughness'].default_value = rough; p.inputs['Alpha'].default_value = .35
    if emit: p.inputs['Emission Color'].default_value = (*emit[:3], 1); p.inputs['Emission Strength'].default_value = emit[3]; p.inputs['Alpha'].default_value = 1
    return m
def window(name, w=1.1, h=1.9, depth=.12, style='sash', m='wood_dark', pane=None, cols=2, rows=3, seed=0, missing=.0):
    """frame faces -Y, sits on z=0. sash: glazing bars + sill; gothic: stone tracery with two lancets + roundel. returns [frame, glass]"""
    r = random.Random(seed); out = []; pane = pane or glass()
    if style == 'gothic':
        sp = h - w * .85; pts = arch_pts(w, sp, 'gothic', 10); fr = tube('f', [(x, 0, z) for x, z in pts], .055, m, 8, smooth=50); out += [fr, box('sill', (w + .22, depth * 2.2, .1), m, .015, (0, -.02, -.09)), tube('mu', [(0, 0, 0), (0, 0, sp * .98)], .038, m, 8)]
        for s in (-1, 1): out.append(tube('l', [(s * w / 4 + x, 0, z) for x, z in arch_pts(w / 2, sp * .82, 'gothic', 6, w * .42)[1:-1]], .03, m, 6))
        c = (0, 0, sp + w * .33); out.append(tube('o', [(c[0] + math.cos(a) * w * .17, 0, c[2] + math.sin(a) * w * .17) for a in np.linspace(0, 6.2832, 21)[:-1]], .03, m, 6, closed=True)); out += [tube('q', [(c[0] + math.cos(k) * w * .085 + math.cos(a) * w * .062, 0, c[2] + math.sin(k) * w * .085 + math.sin(a) * w * .062) for a in np.linspace(0, 6.2832, 11)[:-1]], .012, m, 5, closed=True) for k in (0, 1.57, 3.14, 4.71)]; g = prism('g', pts, .008, pane)
        lead = [tube('lead', [(-w / 2, .0, z), (w / 2, .0, z)], .006, 'iron_rusted', 4) for z in np.arange(.22, sp, .22)]; out += lead
    else:
        t = .07; out += [box('a', (t, depth, h), m, .008, (s * (w - t) / 2, 0, 0), along='z', seed=seed + s) for s in (-1, 1)] + [box('b', (w - 2 * t, depth, t), m, .008, (0, 0, z), along='x', seed=seed + 5) for z in (0, h - t)] + [box('mid', (w - 2 * t, depth * .7, .05), m, .006, (0, 0, h * .5), along='x')] + [box('sill', (w + .16, depth * 2, .05), m, .012, (0, -depth * .35, -.05), along='x')]
        iw, ih = w - 2 * t, h - 2 * t; out += [box('v', (.022, depth * .4, ih), m, .004, (-iw / 2 + iw * i / cols, 0, t), seg=1, along='z') for i in range(1, cols)] + [box('z', (iw, depth * .38, .022), m, .004, (0, 0, t + ih * j / rows), seg=1, along='x') for j in range(1, rows)]; g = prism('g', [(-iw / 2, t), (-iw / 2, h - t), (iw / 2, h - t), (iw / 2, t)], .006, pane)
    bpy.context.view_layer.update(); f = join([freeze(o) for o in out], name); g.name = name + '_glass'; g.parent = f; return [f, g]
def door(name, w=.95, h=2.1, t=.05, style='panel', m='wood_dark', metal='gold_tarnished', frame=True, seed=0):
    """returns (leaf, frame|None). Leaf origin = hinge at floor, opens around Z; leaf spans +X. frame origin same spot. style panel|plank"""
    out = []; kn = [(.0, 0), (.024, 0), (.026, .006), (.012, .012), (.01, .03), (.022, .04), (.03, .055), (.026, .07), (.0, .078)]
    if style == 'panel':
        s, k = .115, .20; ys = [0, .22, h * .44, h * .44 + .16, h - .13, h]; out += [box('st', (s, t, h), m, .006, (x, 0, 0), along='z', seed=seed + i) for i, x in enumerate((s / 2, w - s / 2))] + [box('ra', (w - 2 * s, t * .98, ys[i + 1] - ys[i]), m, .006, (w / 2, 0, ys[i]), along='x', seed=seed + 7 + i) for i in (0, 2, 4)]
        out.append(box('mu', (.09, t * .96, h - .35), m, .006, (w / 2, 0, .2), along='z', seed=seed + 20))
        for i in (1, 3):
            z0, z1 = ys[i], ys[i + 1]; pw = (w - 2 * s - .09) / 2
            for q in (0, 1):
                x0 = s + q * (pw + .09); out.append(box('pn', (pw, t * .3, z1 - z0), m, 0, (x0 + pw / 2, 0, z0), along='z', seed=seed + 30 + i + q)); rp = box('rp', (pw - .07, t * .62, z1 - z0 - .07), m, .017, (x0 + pw / 2, 0, z0 + .035), seg=1, along='z', seed=seed + 40 + i + q); out.append(rp)
                for sy in (-1, 1): y = sy * t * .30; pr = [(0, 0), (.0, sy * .004), (.006, sy * .013), (.014, sy * .015), (.02, 0)]; path = [(x0, y, z0), (x0, y, z1), (x0 + pw, y, z1), (x0 + pw, y, z0)]; path = path[::-1] if sy > 0 else path; e = sweep('mo', [(a, abs(b)) for a, b in pr] if sy > 0 else [(a, abs(b)) for a, b in pr], path, m, True, up=(0, sy, 0)); out.append(e)
        metalp = [lathe('kb', kn, metal, 16, loc=(w - .06, sy * (t / 2), h * .47), rot=(-sy * math.pi / 2, 0, 0)) for sy in (-1, 1)] + [box('pl', (.05, .006, .2), metal, .002, (w - .06, sy * (t / 2 + .001), h * .47 - .12)) for sy in (-1, 1)]
    else:
        n = max(4, round(w / .17)); r = random.Random(seed); out += [box('pk', (w / n - .003, t * r.uniform(.9, 1.0), h - r.uniform(0, .012)), m, .006, (w * (i + .5) / n, 0, r.uniform(0, .01)), along='z', seed=seed + i) for i in range(n)]; metal = 'iron_rusted' if metal == 'gold_tarnished' else metal; metalp = []
        for z in (h * .16, h * .5, h * .84):
            for sy in (-1, 1): y = sy * (t / 2 + .003); metalp.append(prism('sp', [(0, -.028), (w * .8, -.018), (w * .84, -.035), (w * .9, 0), (w * .84, .035), (w * .8, .018), (0, .028)], .008, metal, y, .002)); metalp[-1].location.z = z; metalp += [lathe('nl', [(.012, 0), (.011, .005), (.005, .010), (0, .011)], metal, 7, loc=(x, y + sy * .003, z), rot=(-sy * math.pi / 2, 0, 0), cap=False) for x in np.arange(.06, w * .82, w * .17)]
        metalp += [tube('ring', [(w - .1 + .045 * math.cos(a), sy * (t / 2 + .014), h * .46 + .045 * math.sin(a)) for a in np.linspace(0, 6.2832, 15)[:-1]], .007, metal, 6, closed=True) for sy in (-1, 1)]
    bpy.context.view_layer.update(); leaf = join([freeze(o) for o in out + metalp], name); fr = None
    if frame:
        g = .008; d = .16; f = [box('j', (.05, d, h + .05), m, .006, (x, 0, 0), along='z', seed=seed + 60) for x in (-.025 - g, w + .025 + g)] + [box('h', (w + 2 * g + .1, d, .05), m, .006, (w / 2, 0, h + g), along='x', seed=seed + 61)]; z = h + g + .02
        for sy in (-1, 1): p = [(-g - .03, sy * d / 2, 0), (-g - .03, sy * d / 2, z), (w + g + .03, sy * d / 2, z), (w + g + .03, sy * d / 2, 0)]; pr = [(-a, b) for b, a in [(q[0], q[1]) for q in ARCHITRAVE]]; f.append(sweep('ar', ARCH_CASE if sy < 0 else [(-a, b) for a, b in ARCH_CASE][::-1], p, m, up=(0, sy, 0)))
        bpy.context.view_layer.update(); fr = join([freeze(o) for o in f], name + '_frame')
        bm = bmesh.new(); bm.from_mesh(fr.data); bm.to_mesh(fr.data); bm.free()
    return leaf, fr
ARCH_CASE = [(0, 0), (0, .016), (-.012, .022), (-.05, .022), (-.058, .014), (-.075, .014), (-.085, .03), (-.10, .03), (-.10, 0)]

# ---------------------------------------------------------------- soft and hanging things
def drape(name, w=1.2, h=2.4, m='cloth_heavy', folds=6, depth=.07, gather=.75, tatter=0., seed=0, res=(72, 40), wind=0., swag=0.):
    """hanging cloth, top edge centre at origin, falls to -Z. gather<1 = curtain narrower at the top hooks; tatter 0..1 torn hem; swag bows the hem"""
    r = np.random.default_rng(seed); nx, nz = res; u = np.linspace(0, 1, nx + 1); v = np.linspace(0, 1, nz + 1); U, Vv = np.meshgrid(u, v); W = noise3(np.stack([U * 3, Vv * .7, U * 0 + seed], -1), 1, seed, 3); ph = folds * 2 * np.pi * (U + .10 * W * (0.3 + Vv) + .04 * np.sin(5 * U + seed)); a = depth * (.55 + .45 * Vv) * (1 + .5 * noise3(np.stack([U * folds, Vv * .5, U * 0 + 9.], -1), 1, seed + 1, 2)); y = a * (np.sin(ph) + .28 * np.sin(2 * ph + 1.3 + W)) + .02 * noise3(np.stack([U * 4, Vv * 5, U * 0], -1), 1, seed + 2, 3) + wind * Vv**2 * (1 + .3 * np.sin(U * 7)); x = (U - .5) * w * (gather + (1 - gather) * Vv**.6) + .35 * a * np.cos(ph); z = -Vv * h * (1 - .012 * np.sin(ph)**2) - swag * np.sin(U * np.pi) * Vv
    keep = np.ones((nz, nx), bool)
    if tatter: t = noise3(np.stack([U * w * 5, U * 0, U * 0 + seed], -1), 1, seed + 4, 4)[0]; hem = 1 - tatter * (.12 + .5 * np.clip(t, 0, 1)); hem = np.minimum(hem, 1 - tatter * .75 * (r.random(nx + 1) > .94)); z = z * hem[None, :]; hole = noise3(np.stack([U * w * 4, Vv * h * 3, U * 0 + 3], -1), 1, seed + 6, 3); keep = ~((hole[:-1, :-1] > .62 - .15 * tatter) & (Vv[:-1, :-1] > .35))
    P = np.stack([x, y, z], -1).reshape(-1, 3); Fc = []; uv = []; t = M.tile(mat(m)['pq_mat']) if 'pq_mat' in mat(m) else 1; k = nx + 1
    for j in range(nz):
        for i in range(nx):
            if keep[j, i]: q = [(j + 1) * k + i, (j + 1) * k + i + 1, j * k + i + 1, j * k + i]; Fc.append(q); uv += [(u[c % k] * w * 1.25 / t, -v[c // k] * h / t) for c in q]
    return mesh(name, P, Fc, m, 180, uv, strip=True)
def cloth_sim(o, colliders=(), frames=60, stiff=8., pin=None):
    """drop a subdivided mesh on colliders with the cloth solver; pin = vertex indices"""
    for c in colliders: c.modifiers.new('col', 'COLLISION'); c.collision.thickness_outer = .008
    m = o.modifiers.new('cl', 'CLOTH'); m.settings.quality = 6; m.settings.mass = .4; m.settings.bending_stiffness = stiff * .1; m.settings.tension_stiffness = 20; m.collision_settings.use_self_collision = False; m.collision_settings.distance_min = .006
    if pin is not None: g = o.vertex_groups.new(name='pin'); g.add(list(pin), 1, 'REPLACE'); m.settings.vertex_group_mass = 'pin'
    m.point_cache.frame_end = frames; s = bpy.context.scene
    for f in range(1, frames + 1): s.frame_set(f)
    apply(o); s.frame_set(1); [c.modifiers.remove(c.modifiers['col']) for c in colliders]; return shade(o, 180)
def catenary(a, b, sag, n=24): a, b = Vector(a), Vector(b); return [a.lerp(b, t) - Vector((0, 0, sag * 4 * t * (1 - t))) for t in np.linspace(0, 1, n)]
def resample(P, step):
    P = [Vector(p) for p in P]; S = [0.]
    for a, b in zip(P, P[1:]): S.append(S[-1] + (b - a).length)
    n = max(1, round(S[-1] / step)); out = []; i = 0
    for k in range(n + 1):
        s = S[-1] * k / n
        while i < len(S) - 2 and S[i + 1] < s: i += 1
        out.append(P[i].lerp(P[i + 1], (s - S[i]) / max(S[i + 1] - S[i], 1e-9)))
    return out
def chain(name, pts, link=.06, wire=.007, m='iron_rusted', seg=(10, 5)):
    """oval links along points (use catenary())"""
    Q = resample(pts, link * .72); V = []; Fc = []; U = []; n, k = seg; tl = M.tile(mat(m)['pq_mat']) if 'pq_mat' in mat(m) else 1
    for i, (a, b) in enumerate(zip(Q, Q[1:])):
        c = (a + b) / 2; t = (b - a).normalized(); s = t.cross(Vector((0, 0, 1)) if abs(t.z) < .95 else Vector((1, 0, 0))).normalized(); s = s if i % 2 else t.cross(s); up = t.cross(s); base = len(V)
        for j in range(n):
            A = 2 * math.pi * j / n; ca, sa = math.cos(A), math.sin(A); q = t * ((link / 2 - link * .3) * (1 if ca > 0 else -1) + ca * link * .3) + s * sa * link * .3; rad = (t * ca + s * sa).normalized()
            for l in range(k): B_ = 2 * math.pi * l / k; V.append(c + q + (rad * math.cos(B_) + up * math.sin(B_)) * wire)
        for j in range(n):
            for l in range(k): j2, l2 = (j + 1) % n, (l + 1) % k; Fc.append((base + j * k + l, base + j2 * k + l, base + j2 * k + l2, base + j * k + l2)); u0, v0 = i * .137, i * .311; U += [(u0 + j / n * link * 2.6 / tl, v0 + l / k * wire * 6 / tl), (u0 + (j + 1) / n * link * 2.6 / tl, v0 + l / k * wire * 6 / tl), (u0 + (j + 1) / n * link * 2.6 / tl, v0 + (l + 1) / k * wire * 6 / tl), (u0 + j / n * link * 2.6 / tl, v0 + (l + 1) / k * wire * 6 / tl)]
    return mesh(name, V, Fc, m, 80, U, strip=True)
def rope(name, pts, radius=.014, m='cloth_heavy', step=None): return tube(name, resample(pts, step or radius * 1.6), radius, m, 9, strands=3, twist=.16 / radius / 1.6, smooth=80)

# ---------------------------------------------------------------- plants (atlas cells: see foliage.py CELLS)
def cards(name, quads, m=None, up_normals=.7, center=None):
    """quads: list of (cell, origin, right, up, normal_bend, segments[, tint]) -> single alpha-tested mesh, double sided, soft normals"""
    from . import foliage as FO
    m = m or FO.material(); V = []; Fc = []; U = []; N = []
    for q in quads:
        cell, o, rt, up, bend, sg = q[:6]; o, rt, up = Vector(o), Vector(rt), Vector(up); x0, y0, x1, y1 = FO.uv(cell); n = rt.cross(up).normalized(); b = len(V)
        for j in range(sg + 1):
            t = j / sg; c = o + up * t + n * (bend * t * t) - up.normalized() * (abs(bend) * .35 * t * t)
            for s in (-.5, .5): V.append(c + rt * s); w = (c - Vector(center)).normalized() if center is not None else Vector((0, 0, 1)); N.append((n * (1 - up_normals) + w * up_normals + rt.normalized() * s * .5).normalized())
        for j in range(sg): Fc.append((b + j * 2, b + j * 2 + 1, b + j * 2 + 3, b + j * 2 + 2)); U += [(x0, y0 + (y1 - y0) * j / sg), (x1, y0 + (y1 - y0) * j / sg), (x1, y0 + (y1 - y0) * (j + 1) / sg), (x0, y0 + (y1 - y0) * (j + 1) / sg)]
    o = mesh(name, V, Fc, m, 180, U); o.data.normals_split_custom_set_from_vertices([tuple(n) for n in N]); return o
def grass(name='grass', cell='grass', h=.45, w=.5, n=3, seed=0, spread=.12, lean=.12, seg=2):
    """clump of n crossed cards: make 3-4 variants and scatter() them"""
    r = random.Random(seed); q = []
    for i in range(n): a = math.pi * i / n + r.uniform(-.3, .3); s = r.uniform(.8, 1.15); q.append((cell, (r.uniform(-1, 1) * spread, r.uniform(-1, 1) * spread, -.02), (math.cos(a) * w * s, math.sin(a) * w * s, 0), (r.uniform(-1, 1) * lean, r.uniform(-1, 1) * lean, h * s), r.uniform(-.1, .1), seg))
    return cards(name, q, up_normals=.85)
def fern(name='fern', size=.6, n=9, seed=0):
    r = random.Random(seed); q = []
    for i in range(n): a = 2 * math.pi * i / n + r.uniform(-.25, .25); L = size * r.uniform(.75, 1.1); d = Vector((math.cos(a), math.sin(a), 0)); q.append(('fern', d * .02, Vector((-d.y, d.x, 0)) * L * .42, d * L * .62 + Vector((0, 0, L * r.uniform(.55, .95))), L * r.uniform(.3, .5), 5))
    return cards(name, q, up_normals=.6)
def _grow(r, p, d, rad, L, depth, o, segs, tips, wander, gravity, split, taper):
    pts, rs = [p.copy()], [rad]; n = max(3, int(5 - depth * .5)); kids = []
    for i in range(n):
        d = (d + Vector((r.gauss(0, 1), r.gauss(0, 1), r.gauss(0, 1))) * wander + Vector((0, 0, gravity * (1 if depth else .3)))).normalized(); p = p + d * L / n; pts.append(p.copy()); rs.append(rad * (1 - (1 - taper) * (i + 1) / n))
        if depth < o['levels'] and i >= (1 if depth else 2): kids += [(p.copy(), d.copy(), rs[-1])] * (1 if r.random() < split else 0)
    segs.append((pts, rs, depth))
    if depth >= o['levels']: tips.append((p, d, depth)); tips.append((pts[len(pts) // 2], d, depth)); return
    _grow(r, p, d, rs[-1] * .97, L * r.uniform(.62, .8), depth + 1, o, segs, tips, wander * 1.25, gravity, split, taper)
    for q, dd, rr in kids + [(p, d, rs[-1])]:
        ax = dd.orthogonal().normalized(); ax.rotate(Quaternion(dd, r.random() * 6.283)); nd = dd.copy(); nd.rotate(Quaternion(ax, r.uniform(.35, .95) * o['open'])); _grow(r, q, nd, rr * r.uniform(.55, .78), L * r.uniform(.58, .8), depth + 1, o, segs, tips, wander * 1.25, gravity, split, taper)
def tree(name='tree', height=6., radius=.22, levels=3, seed=0, open_=1., wander=.14, gravity=.06, split=.55, leaves='leaves', leaf_size=.9, leaf_n=2, bark='bark', roots=5, max_leaf=260):
    """returns [trunk, foliage|None]. leaves=None or 'dead' for a bare tree (twig cards). levels 2-4. gravity<0 droops"""
    r = random.Random(seed); segs, tips = [], []; _grow(r, Vector((0, 0, -.15)), Vector((r.uniform(-.1, .1), r.uniform(-.1, .1), 1)).normalized(), radius, height * .46, 0, dict(levels=levels, open=open_), segs, tips, wander, gravity, split, .62); out = []
    for pts, rs, dp in segs:
        if dp == 0: P = resample(pts, .22); rs = [radius * (1 + .9 * math.exp(-max(p.z + .15, 0) / .22) - .32 * i / len(P)) for i, p in enumerate(P)]; t = tube('t', P, rs, bark, 14); v = verts(t); c = np.array([P[min(int(np.clip(z / .22, 0, len(P) - 1)), len(P) - 1)][:] for z in v[:, 2] + .15]); a = np.arctan2(v[:, 1] - c[:, 1], v[:, 0] - c[:, 0]); k = 1 + (.32 * np.cos(a * roots + seed)) * np.exp(-np.clip(v[:, 2] + .15, 0, 9) / .35) + .10 * noise3(v, 2.2, seed); v[:, :2] = c[:, :2] + (v[:, :2] - c[:, :2]) * k[:, None]; set_verts(t, v); shade(t, 60); out.append(t)
        else: out.append(tube('b', pts, rs, bark, max(4, 9 - dp * 2), caps=False))
    for i in range(roots): a = 2 * math.pi * i / roots - seed / roots; d = Vector((math.cos(a), math.sin(a), 0)); L = radius * r.uniform(4, 7); out.append(tube('r', [d * radius * .7 + Vector((0, 0, .28 * radius / .22)), d * (radius + L * .3) + Vector((0, 0, .06)), d * (radius + L * .7) + Vector((d.y, -d.x, 0)) * r.uniform(-.2, .2) + Vector((0, 0, -.02)), d * (radius + L) + Vector((0, 0, -.12))], [radius * .55, radius * .38, radius * .22, .015], bark, 6, caps=False))
    trunk = join(out, name); fo = None
    if leaves:
        r.shuffle(tips); tips = tips[:max(1, max_leaf // leaf_n)]; cz = sum((t[0] for t in tips), Vector()) / len(tips); q = []
        for p, d, _ in tips:
            for _ in range(leaf_n): f = (d + Vector((r.gauss(0, .6), r.gauss(0, .6), r.gauss(0, .45)))).normalized(); s = leaf_size * r.uniform(.7, 1.25); rt = f.cross(Vector((r.gauss(0, 1), r.gauss(0, 1), r.gauss(0, 1)))).normalized(); q.append(('dead' if leaves == 'dead' else leaves, p - f * s * .12, rt * s, f * s, r.uniform(-.2, .2) * s, 1))
        fo = cards(name + '_leaves', q, up_normals=.75, center=cz - Vector((0, 0, height * .15))); fo.parent = trunk
    return [trunk, fo]
def ivy(name, target, start, spread=1.2, n=60, size=.28, seed=0, down=False):
    """leaf cards hugging target's surface around start (world), growing upward (or hanging)"""
    r = random.Random(seed); bpy.context.view_layer.update(); W = target.matrix_world; bv = BVHTree.FromObject(target, bpy.context.evaluated_depsgraph_get()); I = W.inverted(); R3 = W.to_3x3(); q = []; p = Vector(start)
    for i in range(n):
        t = i / n; o = Vector(start) + Vector((r.gauss(0, .33), r.gauss(0, .33), abs(r.gauss(0, .5)) * (-1 if down else 1))) * spread; h = bv.find_nearest(I @ o)
        if h[0] is None: continue
        c = W @ h[0]; nn = (R3 @ h[1]).normalized(); g = Vector((r.gauss(0, .5), r.gauss(0, .5), -1)); g = (g - nn * g.dot(nn)); g = g.normalized() if g.length > .1 else nn.orthogonal(); s = size * r.uniform(.7, 1.3); q.append(('ivy', c + nn * r.uniform(.012, .05) - g * s * .4, nn.cross(g).normalized() * -s, g * s + nn * s * .12, r.uniform(0, .1) * s, 1))
    return cards(name, q, up_normals=.0)

# ---------------------------------------------------------------- set dressing
def surface_points(o, count, seed=0, up_min=.5, mask=None):
    """area-weighted samples: (position, normal) world space on faces whose normal.z > up_min"""
    me = o.data; bpy.context.view_layer.update(); W = np.array(o.matrix_world); me.calc_loop_triangles(); t = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', t); P = verts(o) @ W[:3, :3].T + W[:3, 3]; T = P[t].reshape(-1, 3, 3); c = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); a = np.linalg.norm(c, axis=1); n = c / np.maximum(a, 1e-9)[:, None]; w = a * (n[:, 2] > up_min); r = np.random.default_rng(seed); i = r.choice(len(T), count, p=w / w.sum()); s, q = np.sqrt(r.random(count)), r.random(count); p = T[i, 0] * (1 - s)[:, None] + T[i, 1] * (s * (1 - q))[:, None] + T[i, 2] * (s * q)[:, None]; n = n[i]
    if mask is not None: k = mask(p) > r.random(count); p, n = p[k], n[k]
    return p, n
def scatter(on, sources, count, seed=0, scale=(.8, 1.25), align=.5, tilt=.08, sink=.0, up_min=.5, mask=None, min_dist=0.):
    """linked duplicates of sources on a surface (-> EXT_mesh_gpu_instancing after ship-glb). mask(points)->0..1 density"""
    P, N = surface_points(on, count, seed, up_min, mask); r = random.Random(seed); out = []; kept = []; src = sources if isinstance(sources, (list, tuple)) else [sources]
    for p, n in zip(P, N):
        p = Vector(p)
        if min_dist and any((p - k).length < min_dist for k in kept): continue
        kept.append(p); z = Vector((0, 0, 1)).lerp(Vector(n), align) + Vector((r.gauss(0, tilt), r.gauss(0, tilt), 0)); s = src[r.randrange(len(src))]; d = s.copy(); bpy.context.scene.collection.objects.link(d); d.rotation_mode = 'QUATERNION'; d.rotation_quaternion = z.to_track_quat('Z', 'Y') @ Quaternion((0, 0, 1), r.random() * 6.283); d.scale = (r.uniform(*scale),) * 3; d.location = p - z.normalized() * sink; out.append(d)
    bpy.context.view_layer.update(); return out
def rubble(name, center, radius=1., n=24, size=(.05, .28), m='stone_blocks', seed=0, floor=0., tris=120):
    """pile of chipped stones, biggest in the middle. One mesh."""
    r = random.Random(seed); out = []
    for i in range(n):
        d = abs(r.gauss(0, .42)) * radius; a = r.random() * 6.283; s = size[0] + (size[1] - size[0]) * r.random()**1.8 * max(.25, 1 - d / radius); o = stone(f'{name}{i}', (s, s * r.uniform(.6, .95), s * r.uniform(.45, .8)), m, seed * 91 + i, .8, .16, .2, tris); o.location = (center[0] + math.cos(a) * d, center[1] + math.sin(a) * d, floor + max(0, .45 * radius * (1 - d / radius / .8)) * r.random() * .6 - s * .08); o.rotation_euler = (r.gauss(0, .45), r.gauss(0, .45), r.random() * 6.283); out.append(o)
    bpy.context.view_layer.update(); return join([freeze(o) for o in out], name)
def damage(o, spots, size=.3, seed=0, m=None):
    """bite rocky chunks out at world-space spots; the broken faces get material m if given"""
    cs = []
    for i, p in enumerate(spots): c = rock(f'dmg{i}', size, m or (o.material_slots[0].material if o.material_slots else None), seed + i, 10, .12, (1, 1, 1), 260, 3, 0); c.location = Vector(p) - Vector((0, 0, size)); bpy.context.view_layer.update(); cs.append(c)
    cut(o, cs); shade(o, 35); return box_uv(o, offset=seed)
def grime(o, name='Col', dist=.6, rays=20, strength=.75, ground=None, tint=(.55, .48, .40), noise=.35, seed=0, others=(), edge=.18):
    """vertex-colour dirt: ray-cast AO + noise + optional splash band near ground z. Use with material(vcol='Col'). Subdivides to `edge` metres."""
    if edge: subdivide(o, edge)
    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); P = []; T = []; base = 0
    for x in (o, *others): v = verts(x); W = np.array(x.matrix_world); v = v @ W[:3, :3].T + W[:3, 3]; P += [tuple(map(float, q)) for q in v]; T += [tuple(base + i for i in p.vertices) for p in x.data.polygons]; base = len(P)
    bv = BVHTree.FromPolygons(P, T); n = len(o.data.vertices); N = np.empty(n * 3, F); o.data.vertices.foreach_get('normal', N); N = N.reshape(-1, 3) @ np.linalg.inv(np.array(o.matrix_world)[:3, :3]); N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-6); r = np.random.default_rng(seed); D = r.normal(size=(rays, 3)); D /= np.linalg.norm(D, axis=1, keepdims=True); ao = np.ones(n)
    for i in range(n):
        nn = N[i]; d = D + nn * 1.05; h = 0; p = Vector(P[i]) + Vector(map(float, nn)) * .006
        for q in d: h += bv.ray_cast(p, Vector(map(float, q)), dist)[0] is not None
        ao[i] = 1 - h / rays
    Q = np.array(P[:n]); k = np.clip((1 - ao) * 1.25 + noise * noise3(Q, 1.7, seed, 4) - .05, 0, 1)
    if ground is not None: k = np.maximum(k, np.clip(1 - (Q[:, 2] - ground) / .55 + .6 * noise3(Q, 2.5, seed + 2, 3), 0, 1) * .8)
    k = (k * strength)[:, None]; c = np.concatenate([(1 - k) + k * np.array(tint), np.ones((n, 1))], 1).astype(F); a = o.data.color_attributes.get(name) or o.data.color_attributes.new(name, 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', c.ravel()); o.data.color_attributes.active_color = a; o.data.color_attributes.render_color_index = 0; return o
