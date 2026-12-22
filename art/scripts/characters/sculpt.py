"""SDF sculpting on voxel grids (openvdb meshing) + garments as offset shells + projection materials + high-to-low baking + skinning.
Everything is authored in GAME space (Y up, facing +Z, left = +X) and converted when a Blender mesh is made."""
import sys, os, time, math, numpy as np
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1])); sys.path.insert(0, str(Path(__file__).resolve().parent))
import bpy, openvdb
from mathutils.bvhtree import BVHTree
from lib import materials as M, kit as K, bake as B, texsynth as X
from rig import *
F = np.float32; noise = K.noise3
OUT = M.ROOT / 'public/realms/characters'; TMP = M.TMP
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def smin(a, b, k): h = np.maximum(k - np.abs(a - b), 0) / max(k, 1e-6); return np.minimum(a, b) - h * h * k * .25
def smax(a, b, k): return -smin(-a, -b, k)

# ---- primitives: (lo, hi, f(P)->d)
def cone(a, b, ra, rb, flat=None):
    """capsule with two radii. flat = (axis, s): squash the section along axis by s<1"""
    a, b = np.asarray(a, float), np.asarray(b, float); r = max(ra, rb); ax = b - a; L2 = max(ax @ ax, 1e-9)
    if flat: n = np.asarray(flat[0], float); n = n - ax * (n @ ax) / L2; n = nrm(n); q = 1 / flat[1] - 1
    def f(P):
        d = P - a; t = np.clip(d @ ax / L2, 0, 1); d = d - t[..., None] * ax
        if flat: d = d + (d @ n)[..., None] * n * q
        l = np.sqrt((d * d).sum(-1)) - (ra + (rb - ra) * t); return l * (flat[1] ** .5 if flat else 1)
    return np.minimum(a, b) - r, np.maximum(a, b) + r, f
def ell(c, r, R=None):
    c, r = np.asarray(c, float), np.asarray(r, float); R = np.eye(3) if R is None else np.asarray(R); e = np.abs(R) @ r
    def f(P): q = (P - c) @ R; k0 = np.sqrt(((q / r) ** 2).sum(-1)); k1 = np.sqrt(((q / r ** 2) ** 2).sum(-1)); return np.where(k0 < 1e-3, -r.min(), k0 * (k0 - 1) / np.maximum(k1, 1e-6))
    return c - e, c + e, f
def rbox(c, h, r=.005, R=None):
    c, h = np.asarray(c, float), np.asarray(h, float); R = np.eye(3) if R is None else np.asarray(R); e = np.abs(R) @ h
    def f(P): q = np.abs((P - c) @ R) - h + r; return np.sqrt((np.maximum(q, 0) ** 2).sum(-1)) + np.minimum(q.max(-1), 0) - r
    return c - e, c + e, f
def path(pts, rad, closed=False):
    """polyline tube with per-point radius"""
    pts = [np.asarray(p, float) for p in pts]; rad = np.broadcast_to(rad, len(pts)); cs = [cone(pts[i], pts[i + 1], rad[i], rad[i + 1]) for i in range(len(pts) - 1)]
    if closed: cs.append(cone(pts[-1], pts[0], rad[-1], rad[0]))
    def f(P): return np.minimum.reduce([c[2](P) for c in cs])
    return np.min([c[0] for c in cs], 0), np.max([c[1] for c in cs], 0), f

class Vol:
    def __init__(s, lo, hi, h=.005, fill=.2):
        s.lo, s.h = np.asarray(lo, float), h; s.n = np.ceil((np.asarray(hi, float) - s.lo) / h).astype(int) + 1; s.d = np.full(s.n, fill, F); s.fill = fill
    def like(s, d=None): o = Vol.__new__(Vol); o.lo, o.h, o.n, o.fill = s.lo, s.h, s.n, s.fill; o.d = (s.d if d is None else d).copy(); return o
    def box(s, lo, hi, pad): a = np.clip(np.floor((np.asarray(lo) - pad - s.lo) / s.h).astype(int), 0, s.n - 1); b = np.clip(np.ceil((np.asarray(hi) + pad - s.lo) / s.h).astype(int) + 1, 1, s.n); return tuple(slice(i, j) for i, j in zip(a, b))
    def pts(s, sl): g = [s.lo[i] + s.h * np.arange(sl[i].start, sl[i].stop) for i in range(3)]; return np.stack(np.meshgrid(*g, indexing='ij'), -1).astype(F)
    def all(s): return tuple(slice(0, int(n)) for n in s.n)
    def add(s, *prims, k=.015, op='u'):
        for lo, hi, f in prims:
            if (np.asarray(hi) < s.lo).any() or (np.asarray(lo) > s.lo + s.h * s.n).any(): continue
            sl = s.box(lo, hi, max(k, .03) + s.h * 3); 
            if min(q.stop - q.start for q in sl) <= 0: continue
            d = f(s.pts(sl)).astype(F); c = s.d[sl]; s.d[sl] = smin(c, d, k) if op == 'u' else smax(c, -d, k) if op == 's' else smax(c, d, k)
        return s
    def band(s, w=.02): i = np.nonzero(np.abs(s.d) < w); P = (s.lo + s.h * np.stack(i, -1)).astype(F); return i, P
    def disp(s, fn, w=.025):
        """push the surface outward by fn(P) metres"""
        i, P = s.band(w); s.d[i] -= np.asarray(fn(P), F); return s
    def inter(s, fn, k=.004):
        """intersect with a region function (negative = keep), evaluated near the surface"""
        i, P = s.band(.06); r = np.full(s.d.shape, s.fill, F); r[i] = smax(s.d[i], fn(P).astype(F), k); s.d = np.where(s.d < -.05, s.fill, r); return s
    def shell(s, region, off, th, k=.004, rim=0., offn=None):
        """plate of thickness th floating `off` above this surface where region(P) < 0. rim>0 adds a rolled edge of that radius. offn(P) adds local offset."""
        o = s.like(); w = max(off, 0) + th + .05; i, P = s.band(w); d = s.d[i] - off; d = d - (offn(P).astype(F) if offn else 0); r = region(P).astype(F); q = smax(np.abs(d) - th / 2, r, k)
        if rim: q = np.minimum(q, np.sqrt(d * d + r * r) - rim)
        o.d[:] = s.fill; o.d[i] = np.minimum(q, s.fill); return o
    def union(s, o, k=0.): s.d = smin(s.d, o.d, k) if k else np.minimum(s.d, o.d); return s
    def sub(s, o, k=.003): s.d = smax(s.d, -o.d, k); return s
    def sample(s, P):
        q = (np.asarray(P) - s.lo) / s.h; q = np.clip(q, 0, s.n - 1.001); i = q.astype(int); f = q - i; r = 0
        for c in range(8): d = np.array([c & 1, c >> 1 & 1, c >> 2 & 1]); r = r + s.d[tuple((i + d).T)] * np.where(d, f, 1 - f).prod(-1)
        return r
    def grad(s, P, e=None): e = e or s.h * 1.5; G = np.stack([s.sample(P + np.eye(3)[k] * e) - s.sample(P - np.eye(3)[k] * e) for k in range(3)], -1); return G / np.maximum(np.linalg.norm(G, axis=-1, keepdims=True), 1e-6)
    def mesh(s, name, mat=None, smooth=2, adapt=0., drop=0):
        """smooth = taubin passes; drop = delete islands with fewer verts"""
        g = openvdb.FloatGrid(1.0); d = s.d.copy(); 
        for ax in range(3): d[tuple(slice(None) if a != ax else 0 for a in range(3))] = np.maximum(d[tuple(slice(None) if a != ax else 0 for a in range(3))], .001); d[tuple(slice(None) if a != ax else -1 for a in range(3))] = np.maximum(d[tuple(slice(None) if a != ax else -1 for a in range(3))], .001)
        b = s.h * 4; g.background = b; g.copyFromArray(np.clip(d, -b, b).astype(F), tolerance=0.); P, T, Q = g.convertToPolygons(0., adapt); P = s.lo + P * s.h; return raw_mesh(name, P, T, Q, mat, smooth, drop)

def raw_mesh(name, P, T, Q, mat=None, smooth=0, drop=0):
    """fast mesh from game-space arrays"""
    P = np.asarray(P, float); T = np.asarray(T, np.int64).reshape(-1, 3); Q = np.asarray(Q, np.int64).reshape(-1, 4)
    if len(P) == 0: raise SystemExit(f'empty mesh {name}')
    if smooth or drop:
        E = np.concatenate([Q[:, [0, 1]], Q[:, [1, 2]], Q[:, [2, 3]], Q[:, [3, 0]]] + ([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]] if len(T) else []))
    if drop:
        lab = np.arange(len(P)); 
        for _ in range(4000):
            m = np.minimum(lab[E[:, 0]], lab[E[:, 1]]); n = lab.copy(); np.minimum.at(n, E[:, 0], m); np.minimum.at(n, E[:, 1], m); n = n[n]; n = n[n]
            if (n == lab).all(): break
            lab = n
        cnt = np.bincount(lab, minlength=len(P)); keep = cnt[lab] >= drop; mp = np.cumsum(keep) - 1; P = P[keep]; Q = mp[Q[keep[Q].all(1)]]; T = mp[T[keep[T].all(1)]] if len(T) else T; E = mp[E[keep[E].all(1)]]
    if smooth:
        n = len(P); dg = np.bincount(E.ravel(), minlength=n).astype(float); dg = np.maximum(dg, 1)
        for i in range(smooth * 2):
            L = np.stack([np.bincount(E[:, 0], P[E[:, 1], k], n) + np.bincount(E[:, 1], P[E[:, 0], k], n) for k in range(3)], -1) / dg[:, None] - P; P = P + L * (.5 if i % 2 == 0 else -.46)
    me = bpy.data.meshes.new(name); me.vertices.add(len(P)); me.vertices.foreach_set('co', g2b(P).astype(F).ravel()); nl = len(Q) * 4 + len(T) * 3; me.loops.add(nl); me.loops.foreach_set('vertex_index', np.concatenate([Q[:, ::-1].ravel(), T[:, ::-1].ravel()]).astype(np.int32)); np_ = len(Q) + len(T); me.polygons.add(np_); st = np.concatenate([np.arange(len(Q)) * 4, len(Q) * 4 + np.arange(len(T)) * 3]).astype(np.int32); me.polygons.foreach_set('loop_start', st); me.update(calc_edges=True); me.validate()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); mat and me.materials.append(mat)
    n = len(me.polygons); a = np.empty(n, F); C = np.empty(n * 3, F); N = C.copy(); me.polygons.foreach_get('area', a); me.polygons.foreach_get('center', C); me.polygons.foreach_get('normal', N); s = float((C.reshape(-1, 3) * N.reshape(-1, 3)).sum(1) @ a)
    if s < 0: me.flip_normals()
    return o
def gverts(o): return b2g(K.verts(o))
def gnorm(o): a = np.empty(len(o.data.vertices) * 3, F); o.data.vertices.foreach_get('normal', a); return b2g(a.reshape(-1, 3))
def set_gverts(o, P): K.set_verts(o, g2b(P))
def from_kit(o, Rm=None, loc=(0, 0, 0)):
    """move a kit object (built around the origin in Blender space) by a game-space rotation/position; bakes the transform"""
    K.freeze(o); P = gverts(o); Rm = np.eye(3) if Rm is None else Rm; set_gverts(o, P @ np.asarray(Rm).T + np.asarray(loc)); return o
def tris(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)

def paint(o, fn, name='Col'):
    """vertex colour from fn(P, N) -> (n,3) linear multiplier (may exceed 1)"""
    P, N = gverts(o), gnorm(o); c = np.asarray(fn(P, N), F); c = np.broadcast_to(c if c.ndim > 1 else c[:, None], (len(P), 3)); a = o.data.attributes.get(name) or o.data.attributes.new(name, 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.concatenate([c, np.ones((len(P), 1))], 1).astype(F).ravel()); return o
def lin(h): c = X.rgb(h); return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)

def pmat(name, src=None, tint=(1, 1, 1), scale=1., bump=1., rough=1., metal=None, color=None, vcol=True, emit=None, sat=1., gain=1., bumpscale=None, rough_set=None):
    """projection material: library set `src` box-projected in object space (no UVs, no seams), bump from its height map, vertex colour Col"""
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; N, L = nt.nodes, nt.links; b = next(n for n in N if n.type == 'BSDF_PRINCIPLED')
    if src:
        tl = M.tile(src) / scale; g = N.new('ShaderNodeNewGeometry'); mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1 / tl,) * 3; tc = N.new('ShaderNodeTexCoord'); L.new(tc.outputs['Object'], mp.inputs[0])
        def tex(f, data): t = N.new('ShaderNodeTexImage'); t.image = M.image(M.OUT / src / f, data); t.projection = 'BOX'; t.projection_blend = .25; L.new(mp.outputs[0], t.inputs[0]); return t
        c = tex('basecolor.webp', False).outputs[0]
        if sat != 1 or gain != 1: h = N.new('ShaderNodeHueSaturation'); h.inputs['Saturation'].default_value = sat; h.inputs['Value'].default_value = gain; L.new(c, h.inputs['Color']); c = h.outputs[0]
        o = tex('orm.webp', True); sp = N.new('ShaderNodeSeparateColor'); L.new(o.outputs[0], sp.inputs[0]); r = N.new('ShaderNodeMath'); r.operation = 'MULTIPLY'; r.inputs[1].default_value = rough; r.use_clamp = True; L.new(sp.outputs[1], r.inputs[0]); L.new(r.outputs[0], b.inputs['Roughness'])
        if metal is None: L.new(sp.outputs[2], b.inputs['Metallic'])
        else: b.inputs['Metallic'].default_value = metal
        if bump: hgt = tex('height.webp', True); bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = min(bump, 1); bp.inputs['Distance'].default_value = M.info(src).get('heightRange', .01) / scale * max(bump, 1); L.new(hgt.outputs[0], bp.inputs['Height']); L.new(bp.outputs[0], b.inputs['Normal'])
    else: q = N.new('ShaderNodeRGB'); q.outputs[0].default_value = (*(color or (.5, .5, .5)), 1); c = q.outputs[0]; b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal or 0
    def mul(a, w, const): x = N.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.clamp_result = False; x.inputs[0].default_value = 1; L.new(a, x.inputs[6]); (L.new(w, x.inputs[7]) if w else setattr(x.inputs[7], 'default_value', (*const, 1))); return x.outputs[2]
    if tuple(tint) != (1, 1, 1): c = mul(c, None, tint)
    if vcol: a = N.new('ShaderNodeVertexColor'); a.layer_name = 'Col'; c = mul(c, a.outputs[0], None)
    L.new(c, b.inputs['Base Color']); 
    if emit: b.inputs['Emission Color'].default_value = (*emit[:3], 1); b.inputs['Emission Strength'].default_value = emit[3]
    return m

# ---- skinning
def proxy_weights(vol, rig, arm, bones):
    """heat weights on a coarse closed body mesh; returns (BVH, weights per vertex, faces) for transfer"""
    o = vol.mesh('proxy', smooth=3, drop=200); o = K.decimate(o, 12000); K.shade(o, 180); keep = {}
    for b in arm.data.bones: keep[b.name] = b.use_deform; b.use_deform = b.name in bones
    B.select([o, arm], arm); bpy.ops.object.parent_set(type='ARMATURE_AUTO'); [setattr(arm.data.bones[k], 'use_deform', True) for k in keep]
    W = np.zeros((len(o.data.vertices), len(rig.names)), F); ix = {g.index: rig.names.index(g.name) for g in o.vertex_groups if g.name in rig.names}
    for i, vt in enumerate(o.data.vertices):
        for g in vt.groups:
            if g.group in ix: W[i, ix[g.group]] = g.weight
    bad = W.sum(1) < 1e-4; print(f'[skin] proxy {len(W)} verts, {bad.sum()} unweighted'); P = gverts(o); me = o.data; me.calc_loop_triangles(); tr = np.array([t.vertices[:] for t in me.loop_triangles]); W[bad] = nearest_bone(P[bad], rig, bones) if bad.any() else 0; W /= np.maximum(W.sum(1, keepdims=True), 1e-6)
    t = BVHTree.FromPolygons([tuple(p) for p in P], [tuple(map(int, x)) for x in tr]); bpy.data.objects.remove(o); return t, W, tr, P
def nearest_bone(P, rig, bones):
    W = np.zeros((len(P), len(rig.names)), F); D = np.stack([cone(rig.head[b], rig.tail[b], 0, 0)[2](P) for b in bones], 1); W[np.arange(len(P)), [rig.names.index(bones[i]) for i in D.argmin(1)]] = 1; return W
def transfer(px, P):
    t, W, tr, V = px; out = np.zeros((len(P), W.shape[1]), F)
    for i, p in enumerate(P):
        c, n, f, d = t.find_nearest(p); a = tr[f]; A, Bb, C = V[a[0]], V[a[1]], V[a[2]]; v0, v1, v2 = Bb - A, C - A, np.array(c) - A; d00, d01, d11, d20, d21 = v0 @ v0, v0 @ v1, v1 @ v1, v2 @ v0, v2 @ v1; dn = d00 * d11 - d01 * d01; q = (d11 * d20 - d01 * d21) / dn if abs(dn) > 1e-14 else 0; r = (d00 * d21 - d01 * d20) / dn if abs(dn) > 1e-14 else 0; bc = np.clip([1 - q - r, q, r], 0, 1); out[i] = bc @ W[a] / max(bc.sum(), 1e-6)
    return out
def chain_weights(P, rig, chains, top, parent, soft=.06):
    """weights of cloth on parallel bone chains. chains: names; blends sideways between chains by distance and down each chain by arc length. top(P) -> 0..1 share kept on the parent"""
    out = np.zeros((len(P), len(rig.names)), F); D, Wc = [], []
    for c in chains:
        par, nm, pts = rig.chains[c]; pts = np.array(pts); best = np.full(len(P), 1e9); w = np.zeros((len(P), len(nm)), F); y = P[:, 1]; seg = np.array([p[1] for p in pts])
        # position down the chain from height
        t = np.interp(-y, -seg, np.arange(len(seg))); ax = np.stack([np.interp(t, np.arange(len(seg)), pts[:, k]) for k in range(3)], -1); D.append(np.linalg.norm((P - ax) * v(1, 0, 1), axis=1))
        for i in range(len(nm)): lo = ss(i - .35, i + .35, t) if i else np.ones(len(P)); hi = 1 - ss(i + .65, i + 1.35, t) if i < len(nm) - 1 else 1; w[:, i] = lo * hi
        Wc.append(w / np.maximum(w.sum(1, keepdims=True), 1e-6))
    D = np.stack(D, 1); k = 1 / (D + .02) ** 3; k /= k.sum(1, keepdims=True); tp = np.clip(top(P), 0, 1)
    for j, c in enumerate(chains):
        for i, n in enumerate(rig.chains[c][1]): out[:, rig.names.index(n)] += k[:, j] * Wc[j][:, i] * (1 - tp)
    return out, tp
def bind(o, rig, arm, W, limit=4):
    if arm is None: return groups(o, rig, W, limit)
    groups(o, rig, W, limit); m = o.modifiers.new('rig', 'ARMATURE'); m.object = arm; o.parent = arm; return o
def groups(o, rig, W, limit=4):
    W = np.asarray(W, F); idx = np.argsort(-W, 1)[:, :limit]; val = np.take_along_axis(W, idx, 1); val[val < .015] = 0; val /= np.maximum(val.sum(1, keepdims=True), 1e-6); o.vertex_groups.clear(); used = sorted(set(idx[val > 0].tolist())); 
    for b in used:
        g = o.vertex_groups.new(name=rig.names[b]); r, c = np.nonzero((idx == b) & (val > 0)); q = np.round(val[r, c], 3)
        for w in np.unique(q): g.add([int(i) for i in r[q == w]], float(w), 'REPLACE')
    return o

# ---- bake
def charts(me, dev=66., relax=14, minf=.006):
    """few, large UV charts: grow regions on relaxed normals, absorb crumbs, return seam flags per edge"""
    import heapq
    nf = len(me.polygons); ls = np.empty(nf, np.int32); lt = ls.copy(); me.polygons.foreach_get('loop_start', ls); me.polygons.foreach_get('loop_total', lt); ei = np.empty(len(me.loops), np.int32); me.loops.foreach_get('edge_index', ei); fi = np.repeat(np.arange(nf), lt); N = np.empty(nf * 3, F); me.polygons.foreach_get('normal', N); N = N.reshape(-1, 3).astype(float); A = np.empty(nf, F); me.polygons.foreach_get('area', A)
    o = np.argsort(ei, kind='stable'); e, f = ei[o], fi[o]; same = e[1:] == e[:-1]; fa, fb, ee = f[:-1][same], f[1:][same], e[1:][same]; Ns = N * A[:, None]
    for _ in range(relax): S_ = np.stack([np.bincount(fa, Ns[fb, k], nf) + np.bincount(fb, Ns[fa, k], nf) for k in range(3)], -1); Ns = Ns + S_ * .5; Ns /= 2.5
    Ns /= np.maximum(np.linalg.norm(Ns, axis=1, keepdims=True), 1e-12); adj = [[] for _ in range(nf)]
    for a, b in zip(fa.tolist(), fb.tolist()): adj[a].append(b); adj[b].append(a)
    lab = np.full(nf, -1); c = 0; cs = np.cos(dev * D2R); 
    for s0 in np.argsort(-A):
        if lab[s0] >= 0: continue
        m = Ns[s0].copy(); w = 1.; hp = [(0., int(s0))]
        while hp:
            d, i = heapq.heappop(hp)
            if lab[i] >= 0 or i != s0 and (Ns[i] @ m / np.linalg.norm(m) < cs or N[i] @ m / np.linalg.norm(m) < .08): continue
            lab[i] = c; m += Ns[i] * float(A[i]) / float(A[s0]) * .5
            for j in adj[i]:
                if lab[j] < 0: heapq.heappush(hp, (1 - float(Ns[j] @ Ns[s0]) + .02 * d, j))
        c += 1
    for _ in range(12):   # absorb small charts into the neighbour with the longest shared border
        cnt = np.bincount(lab, A, minlength=c); lim = A.sum() * minf; x, y = lab[fa], lab[fb]; df = x != y; pairs = {}
        for a, b in zip(x[df].tolist(), y[df].tolist()): pairs.setdefault(a, {}); pairs[a][b] = pairs[a].get(b, 0) + 1; pairs.setdefault(b, {}); pairs[b][a] = pairs[b].get(a, 0) + 1
        mv = False
        for k in np.argsort(cnt):
            if cnt[k] <= 0 or cnt[k] > lim or k not in pairs: continue
            t = max(pairs[k], key=lambda q: pairs[k][q] * (1 if cnt[q] > lim else .5 if cnt[q] > 0 else -1))
            if cnt[t] <= 0: continue
            mk = Ns[lab == k].mean(0); mt = Ns[lab == t].mean(0)
            if mk @ mt < -.35 * np.linalg.norm(mk) * np.linalg.norm(mt): continue
            lab[lab == k] = t; cnt[t] += cnt[k]; cnt[k] = 0; mv = True; break_ = False
        if not mv: break
    seam = np.zeros(len(me.edges), bool); seam[ee[lab[fa] != lab[fb]]] = True; return seam, np.unique(lab, return_inverse=True)[1]
def openness(objs, rays=18, dist=.35):
    """0..1 per face: how much of the hemisphere is free of other geometry (hidden cloth gets fewer texels)"""
    V_, T_, nf = [], [], 0; C, N = [], []
    for o in objs:
        P = K.verts(o); o.data.calc_loop_triangles(); T_ += [tuple(i + nf for i in t.vertices) for t in o.data.loop_triangles]; V_ += [tuple(p) for p in P]; nf += len(P); n = len(o.data.polygons); c, m = np.empty(n * 3, F), np.empty(n * 3, F); o.data.polygons.foreach_get('center', c); o.data.polygons.foreach_get('normal', m); C.append(c.reshape(-1, 3)); N.append(m.reshape(-1, 3))
    t = BVHTree.FromPolygons(V_, T_); g = np.random.default_rng(1).normal(size=(rays, 3)); g /= np.linalg.norm(g, axis=1, keepdims=True); out = []
    from mathutils import Vector
    for c, m in zip(C, N):
        r = []
        for p, n in zip(c, m): h = 0; q = Vector(p + n * .004); [h := h + (t.ray_cast(q, Vector(nrm(d + n * 1.05)), dist)[0] is None) for d in g]; r.append(h / rays)
        out.append(np.array(r))
    return out
def unwrap(objs, margin):
    n = 0; labs = []
    for o in objs:
        me = o.data; [me.uv_layers.remove(l) for l in list(me.uv_layers)]; l = me.uv_layers.new(name='UVMap'); sm, lab = charts(me); me.edges.foreach_set('use_seam', sm); labs.append(lab); n += lab.max() + 1
    op = openness(objs); B.select(objs); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.unwrap(method='ANGLE_BASED', fill_holes=False, margin=0); bpy.ops.object.mode_set(mode='OBJECT')
    for o, lab, vis in zip(objs, labs, op):   # metric scale per chart; broken charts fall back to a planar projection
        me = o.data; m = len(me.loops); uv = np.empty(m * 2, F); me.uv_layers[0].uv.foreach_get('vector', uv); uv = uv.reshape(-1, 2).astype(float); vi = np.empty(m, np.int32); me.loops.foreach_get('vertex_index', vi); lt = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get('loop_total', lt); fi = np.repeat(np.arange(len(lt)), lt); P = K.verts(o)[vi]; A = np.empty(len(lt), F); me.polygons.foreach_get('area', A); N = np.empty(len(lt) * 3, F); me.polygons.foreach_get('normal', N); N = N.reshape(-1, 3); lc = lab[fi]
        nx = np.arange(m) + 1; e = np.cumsum(lt); nx[e - 1] = e - lt; au = np.bincount(fi, (uv[:, 0] * uv[nx, 1] - uv[nx, 0] * uv[:, 1]) / 2, len(lt)); bad = 0
        for c in range(lab.max() + 1):
            q = lc == c; f = lab == c; a3 = A[f].sum(); a2 = np.abs(au[f]).sum(); net = abs(au[f].sum()); ok = a2 > 1e-10 and np.isfinite(a2) and net > .8 * a2 and f.sum() > 2
            if ok: r = np.abs(au[f]) / a2 / np.maximum(A[f] / a3, 1e-9); ok = (r * A[f]).sum() / a3 < 3 and np.percentile(r, 98) < 12
            if not ok: bad += 1; k = nrm((N[f] * A[f][:, None]).sum(0) + 1e-9); x = nrm(np.cross(k, v(0, 0, 1) if abs(k[2]) < .9 else v(0, 1, 0))); y = np.cross(k, x); uv[q] = np.stack([P[q] @ x, P[q] @ y], 1)
            else: uv[q] = (uv[q] - uv[q].mean(0)) * np.sqrt(a3 / a2)
            uv[q] *= .42 + .58 * ss(.03, .30, float((vis[f] * A[f]).sum() / max(a3, 1e-9)))
        me.uv_layers[0].uv.foreach_set('vector', uv.astype(F).ravel()); n -= 0; bad and print('[uv]', o.name, 'planar charts', bad, 'of', lab.max() + 1)
    B.select(objs); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, margin_method='FRACTION', margin=margin, shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT'); print('[uv] charts', n)
def bake_char(pairs, name, size=2048, cage=.012, ray=.03, wear=.5, grime=.6, curv=9., ao_dist=.25, samples=24, wear_color=None, grime_color='#1d1712', out=None, ao_floor=0., lift=1.):
    """pairs: [(low, [highs])]. Joins nothing; all lows share one atlas. Projects highs on lows: base, rough, metal, normal, AO, edge wear. Returns material"""
    t0 = time.time(); sc = bpy.context.scene; M.gpu(); out = Path(out or OUT); out.mkdir(parents=True, exist_ok=True); lows = [p[0] for p in pairs]; highs = [h for p in pairs for h in p[1]]; unwrap(lows, 4. / size); cy = sc.cycles; cy.use_denoising = False
    tgt = bpy.data.materials.new('pq_low'); tgt.use_nodes = True; tn = tgt.node_tree.nodes.new('ShaderNodeTexImage'); tgt.node_tree.nodes.active = tn
    for o in lows + highs: o.hide_render = False
    for o in lows: o.data.materials.clear(); o.data.materials.append(tgt); o.data.polygons.foreach_set('material_index', np.zeros(len(o.data.polygons), np.int32)); o.visible_shadow = False; o.visible_diffuse = o.visible_glossy = o.visible_transmission = False; o.visible_camera = True
    mats = {s.material for h in highs for s in h.material_slots if s.material}
    def run(kind, spp, **k):
        im = B.new_image('pq_b', size); tn.image = im; cy.samples = spp
        for i, (o, hs) in enumerate(pairs):
            for h in highs: h.hide_render = h not in hs
            B.select(list(hs) + [o], o); bpy.ops.object.bake(type=kind, use_clear=i == 0, margin=0, use_selected_to_active=True, cage_extrusion=o.get('cage', cage), max_ray_distance=o.get('ray', ray), uv_layer='UVMap', **k)
        a = B.pixels(im).copy(); bpy.data.images.remove(im); return a
    def sock(m, nt, key): i = B.principled(m)[0].inputs[key]; return i.links[0].from_socket if i.links else None, i.default_value
    def base_pick(m, nt): a, d = sock(m, nt, 'Base Color'); return a or tuple(d)
    def rmc(m, nt):   # roughness, metal, pointiness in one pass
        c = nt.nodes.new('ShaderNodeCombineColor'); g = nt.nodes.new('ShaderNodeNewGeometry'); c['pq'] = g['pq'] = 1
        for k, key in enumerate(('Roughness', 'Metallic')): a, d = sock(m, nt, key); nt.links.new(a, c.inputs[k]) if a else setattr(c.inputs[k], 'default_value', d)
        nt.links.new(g.outputs['Pointiness'], c.inputs[2]); return c.outputs[0]
    def emit(pick, spp=6):
        u = B._emit(mats, pick); a = run('EMIT', spp); B._unemit(u)
        for m in mats: [m.node_tree.nodes.remove(n) for n in list(m.node_tree.nodes) if n.get('pq')]
        return a
    def joined():
        cp = []
        for o in lows: c = o.copy(); c.data = o.data.copy(); sc.collection.objects.link(c); c.visible_shadow = c.visible_diffuse = c.visible_glossy = c.visible_transmission = True; cp.append(c)
        B.select(cp, cp[0]); bpy.ops.object.join(); J = bpy.context.view_layer.objects.active; J.modifiers.clear(); return J
    def coverage():
        nt = tgt.node_tree; ot = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'); e = nt.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (1, 1, 1, 1); old = ot.inputs[0].links[0].from_socket; nt.links.new(e.outputs[0], ot.inputs[0]); im = B.new_image('pq_c', size); tn.image = im; nt.nodes.active = tn; cy.samples = 4; J = joined(); B.select([J], J); bpy.ops.object.bake(type='EMIT', use_clear=True, margin=0, uv_layer='UVMap'); a = B.pixels(im)[..., 0].copy(); bpy.data.images.remove(im); bpy.data.objects.remove(J); nt.links.new(old, ot.inputs[0]); nt.nodes.remove(e); nt.nodes.active = tn; return a > .5
    q = emit(base_pick); cov = coverage(); fill = lambda a: B.fill_empty(a[..., :3], cov); base = fill(q); r3 = fill(emit(rmc, 6)); rough, metal, pt = r3[..., 0], r3[..., 1], r3[..., 2]
    nrmm = run('NORMAL', 10, normal_space='TANGENT')[..., :3]; nrmm = np.where(cov[..., None], nrmm, np.array([.5, .5, 1], F)); miss = np.linalg.norm(nrmm * 2 - 1, axis=-1) < .6; nrmm[miss] = (.5, .5, 1)
    # ambient occlusion from the lows themselves (fast, one joined bake)
    for h in highs: h.hide_render = True
    im = B.new_image('pq_ao', size); tn.image = im; sc.world.light_settings.distance = ao_dist; cy.samples = samples
    J = joined(); [setattr(o, 'hide_render', True) for o in lows]; B.select([J], J); bpy.ops.object.bake(type='AO', use_clear=True, margin=0, uv_layer='UVMap'); bpy.data.objects.remove(J); a = B.pixels(im).copy(); bpy.data.images.remove(im); ao = B.denoise(fill(np.repeat(a[..., :1], 3, -1)))[..., 0]; print('[bake] ao', ao.mean())
    cv = (pt - .5) * curv; ed = np.clip(cv, 0, 1); cav = np.clip(-cv, 0, 1); ao = np.clip((.22 + .78 * ao) * (1 - .55 * cav), ao_floor, 1)
    T = X.Tile(1, size, seed=sum(map(ord, name))); n1, n2 = T.fbm(8, 6, 1, gain=.6), T.fbm(50, 4, 2); mt = metal > .4
    W = X.step(.30, .75, ed + (n1 - .5) * .45 + (n2 - .5) * .35) * wear * np.where(mt, 1, .45); G = X.sat((1 - ao) * 1.35 - .12 + (n1 - .5) * .45) * grime
    col = B.srgb(base); wc = X.rgb(wear_color) if wear_color else np.clip(col * 1.5 + .09, 0, 1); col = X.mix(col, wc, W); col = X.mix(col, grime_color, X.sat(G * .7)); col = col * (1 - .30 * (1 - ao))[..., None]; col = X.sat(col * lift); rough = X.sat(rough * (1 - .25 * W) + .16 * G); metal = X.sat(metal * (1 - .7 * G))
    f = lambda a: B.fill_empty(a if a.ndim == 3 else np.repeat(a[..., None], 3, -1), cov); col = f(col); orm = f(np.stack([ao, np.clip(rough, .05, 1), metal], -1))
    for k, a, qu in (('basecolor', col, 88), ('normal', nrmm, 88), ('orm', X.down(orm, 2), 78)): B.save_webp(out / f'{name}_{k}.webp', a, qu)
    mat = B.image_material(name, out / f'{name}_basecolor.webp', out / f'{name}_normal.webp', out / f'{name}_orm.webp')
    for o in lows: o.data.materials.clear(); o.data.materials.append(mat)
    bpy.data.materials.remove(tgt); print(f'[bake] {name} {time.time() - t0:.0f}s coverage {cov.mean():.2f}'); return mat
def low(h, n, name=None):
    """decimated copy of a high mesh"""
    o = h.copy(); o.data = h.data.copy(); o.name = name or h.name + '_low'; bpy.context.scene.collection.objects.link(o); [o.data.attributes.remove(a) for a in list(o.data.attributes) if a.name in ('Col',)]; t = tris(o); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, n / t); m.use_collapse_triangulate = True; B.apply_modifiers(o); K.shade(o, 180); return o

def ship(objs, arm, name, scale=1., tris_budget=25000, mb=2.5, tex=2048):
    """export armature + meshes, embedded textures"""
    from lib import export as E
    arm.scale = (scale,) * 3; bpy.context.view_layer.update(); return E.export([arm, *objs], OUT / f'{name}.glb', args=['--mb', mb, '--tris', tris_budget, '--tex', tex, '--draws', 8, '--no-instance'], vcol=False)

def studio(cam=(0, 1.0, 4.2), look=(0, .95, 0), lens=60, env=.5):
    """three-point light for look-dev renders in EEVEE"""
    from mathutils import Vector; s = bpy.context.scene; s.render.engine = 'BLENDER_EEVEE'; s.view_settings.view_transform = 'AgX'; s.world = s.world or bpy.data.worlds.new('w'); s.world.use_nodes = True; bg = next(n for n in s.world.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (.42, .46, .52, 1); bg.inputs[1].default_value = env
    for n, loc, e, col, sz in (('key', (2.2, 3.4, 2.6), 260, (1, .88, .72), 1.2), ('rim', (-2.4, 2.8, -2.6), 380, (.6, .75, 1), 1.0), ('fill', (-3, 1.2, 2.4), 60, (.8, .88, 1), 2)):
        if n in bpy.data.objects: continue
        l = bpy.data.lights.new(n, 'AREA'); l.energy = e; l.color = col; l.size = sz; o = bpy.data.objects.new(n, l); s.collection.objects.link(o); o.location = g2b(np.array(loc)); o.rotation_euler = (Vector(g2b(np.array(look))) - o.location).to_track_quat('-Z', 'Y').to_euler()
    c = bpy.data.objects.get('cam') or bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); c.name = 'cam'; c.name in s.collection.objects or s.collection.objects.link(c); s.camera = c; c.data.lens = lens; aim(cam, look); return c
def aim(cam, look):
    from mathutils import Vector; c = bpy.data.objects['cam']; c.location = g2b(np.array(cam, float)); c.rotation_euler = (Vector(g2b(np.array(look, float))) - c.location).to_track_quat('-Z', 'Y').to_euler()
def shots(path, views, size=(420, 700), spp=16):
    """render several (cam, look) views and tile them into one jpg"""
    s = bpy.context.scene; s.render.resolution_x, s.render.resolution_y = size; s.render.resolution_percentage = 100; s.eevee.taa_render_samples = spp; s.render.image_settings.file_format = 'PNG'; ims = []
    for i, (c, l) in enumerate(views):
        aim(c, l); s.render.filepath = str(TMP / f'sh_{os.getpid()}_{i}.png'); bpy.ops.render.render(write_still=True); im = bpy.data.images.load(s.render.filepath); ims.append(B.pixels(im)[..., :3].copy()); bpy.data.images.remove(im); os.remove(s.render.filepath)
    a = np.concatenate(ims, 1); im = bpy.data.images.new('sheet', a.shape[1], a.shape[0]); im.pixels.foreach_set(np.concatenate([a, np.ones((*a.shape[:2], 1), F)], -1).astype(F).ravel()); im.file_format = 'JPEG'; im.filepath_raw = str(path); s.render.image_settings.quality = 88; im.save(); print('[shots]', path)
def turn(h=1.0, d=4.0, n=4, start=0, tilt=.15): return [((d * np.sin(a), h + tilt, d * np.cos(a)), (0, h, 0)) for a in (np.arange(n) / n * 2 * np.pi + start * D2R)]
