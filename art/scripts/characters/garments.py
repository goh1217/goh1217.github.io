"""Cloth folds, limb coordinates, trims, cloth simulation and small hard-surface parts shared by the characters."""
import json
from body import *
def limb(P, pts):
    """nearest position on a polyline: (arc length t, distance, index, offset vector)"""
    P = np.asarray(P, float); best = np.full(P.shape[:-1], 1e9); T = np.zeros(best.shape); O = np.zeros(P.shape); s0 = 0
    for i in range(len(pts) - 1): a, b = pts[i], pts[i + 1]; ab = b - a; L = np.linalg.norm(ab); t = np.clip((P - a) @ ab / L**2, 0 if i else -.5, 1 if i < len(pts) - 2 else 1.5); d = P - a - t[..., None] * ab; l = np.linalg.norm(d, axis=-1); m = l < best; best = np.where(m, l, best); T = np.where(m, s0 + t * L, T); O = np.where(m[..., None], d, O); s0 += L
    return T, best, O
def ridged(P, f, seed, oct=3): n = noise(P * np.asarray(f, float), 1., seed, oct, .5); return 1 - np.minimum(np.abs(n) * 2.2, 1)
def folds(P, along, spacing=.04, length=.14, seed=0, warp=.35, sharp=1.6):
    """pinched cloth folds running ACROSS `along` (unit axis or (n,3)); returns 0..1 ridges"""
    a = np.asarray(along, float); w = noise(P, 6., seed + 3, 2)[..., None] * warp * spacing * 2; p = (P * a).sum(-1); q = P - p[..., None] * a; X_ = q / length + ((p[..., None] + w) * a) / spacing; return ridged(X_, 1., seed) ** sharp
def limb_folds(P, pts, joint, seed=0, amp=.007, spacing=.035, base=.25, wid=.11):
    """compression folds around a joint (arc length) plus weak ones elsewhere"""
    t, d, o = limb(P, pts); an = np.arctan2(o[..., 0], o[..., 2]); Q = np.stack([np.cos(an) * .035, t, np.sin(an) * .035], -1); w = noise(Q, 9., seed + 2, 2) * .022; r = ridged(np.stack([Q[..., 0] / .06, (t + w + .012 * np.sin(an * 2 + seed)) / spacing, Q[..., 2] / .06], -1), 1., seed, 2) ** 1.4; m = base + (1 - base) * np.exp(-((t - joint) / wid) ** 2); return amp * m * (r - .35)
def hem_curve(P, y0, amp, seed, freq=9.):
    """ragged hem height around the body"""
    a = np.arctan2(P[..., 0], P[..., 2]); Q = np.stack([np.cos(a), np.sin(a), a * 0], -1); n = noise(Q, freq * .25, seed, 4, .6); return y0 + amp * n - amp * 1.6 * ss(.35, .75, noise(Q, freq * .6, seed + 5, 3))
def cloth_paint(base, seed, trim=None, dirt_y=None, var=.18, dirt=lin('#1a1510')):
    """vertex colour for cloth: large faded patches, fine mottling, muddy hem, optional trim(P)->mask with colour"""
    b = lin(base) if isinstance(base, str) else np.asarray(base)
    def f(P, N):
        n = noise(P, 5., seed, 4); m = noise(P, 28., seed + 4, 3); c = b * (1 + var * 1.4 * n + var * .6 * m)[:, None]
        if trim: mk, col = trim(P, N); c = c * (1 - mk[:, None]) + lin(col) * (1 + .3 * m)[:, None] * mk[:, None]
        if dirt_y: k = np.clip(ss(dirt_y[1], dirt_y[0], P[:, 1] + .05 * n + .02 * m), 0, 1)[:, None] * .75; c = c * (1 - k) + dirt * k
        return np.maximum(c, 0)
    return f
def ring(P, pts, t0, half): t, d, o = limb(P, pts); return np.abs(t - t0) - half
def belt(vol, y, half, off, th, tilt=(0, 0), k=.003, rim=0.): return vol.shell(lambda P: np.maximum(np.abs(P[..., 1] - y - tilt[0] * P[..., 0] - tilt[1] * P[..., 2]) - half, np.abs(P[..., 0]) - .34), off, th, k, rim)
def grid_mesh(name, P, mat=None, keep=None):
    """(nv, nu, 3) game-space grid -> mesh"""
    nv, nu = P.shape[:2]; i = np.arange((nv - 1) * nu).reshape(nv - 1, nu)[:, :-1]; q = np.stack([i, i + 1, i + 1 + nu, i + nu], -1); q = q if keep is None else q[keep]; q = q.reshape(-1, 4); me = bpy.data.meshes.new(name); me.from_pydata([tuple(p) for p in g2b(P.reshape(-1, 3))], [], q.tolist()); me.update(); me.validate(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); mat and me.materials.append(mat); K.shade(o, 180); return o
def drop_loose(o):
    import bmesh; b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.delete(b, geom=[x for x in b.verts if not x.link_faces], context='VERTS'); b.to_mesh(o.data); b.free(); return o
def simulate(o, colliders, pins, frames=70, mass=.35, bend=.6, tension=18, thick=.012, selfcol=False, wind=None, gravity=1., shrink=0.):
    for c in colliders: c.modifiers.new('col', 'COLLISION'); c.collision.thickness_outer = thick; c.collision.cloth_friction = 12
    m = o.modifiers.new('cl', 'CLOTH'); s = m.settings; s.quality = 7; s.mass = mass; s.bending_stiffness = bend; s.tension_stiffness = s.compression_stiffness = tension; s.shear_stiffness = tension * .4; s.air_damping = 2; s.effector_weights.gravity = gravity; m.collision_settings.use_self_collision = selfcol; m.collision_settings.self_distance_min = .006; m.collision_settings.distance_min = .006; m.collision_settings.collision_quality = 3
    if shrink: s.shrink_min = shrink
    g = o.vertex_groups.new(name='pin'); 
    for w, idx in pins: g.add([int(i) for i in idx], w, 'REPLACE')
    s.vertex_group_mass = 'pin'; m.point_cache.frame_end = frames; sc = bpy.context.scene; t = time.time()
    for f in range(1, frames + 1): sc.frame_set(f)
    B.apply_modifiers(o); sc.frame_set(1); [c.modifiers.remove(c.modifiers['col']) for c in colliders]; o.vertex_groups.clear(); print(f'[cloth] {o.name} {time.time() - t:.0f}s'); return K.shade(o, 180)
def thicken(o, th=.008, sub=1, offset=0):
    if sub: K.mod(o, 'SUBSURF', levels=sub, render_levels=sub)
    m = o.modifiers.new('s', 'SOLIDIFY'); m.thickness = th; m.offset = offset; m.use_even_offset = False; B.apply_modifiers(o); K.shade(o, 180); return o
def rivets(vol, pts, r=.0045, k=.001, flat=.6): [vol.add(ell(p, (r, r, r)), k=k) for p in pts]; return vol
def surf(vol, p, n, reach=.15):
    """walk from p along -n onto the surface; returns point"""
    p = np.asarray(p, float); 
    for _ in range(30): p = p - np.asarray(n) * float(vol.sample(p[None])[0]) * .8
    return p

# ---- hard surface, built around the origin in game space
def loft(name, sections, mat=None, cap=True, closed=True):
    """sections: list of (n,3) rings (same n) -> tube mesh"""
    S = np.array(sections, float); m, n = S.shape[:2]; F_ = [[i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j] for i in range(m - 1) for j in range(n if closed else n - 1)]; me = bpy.data.meshes.new(name); f = F_ + ([list(range(n))[::-1], [(m - 1) * n + j for j in range(n)]] if cap else []); me.from_pydata([tuple(p) for p in g2b(S.reshape(-1, 3))], [], f); me.validate(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); mat and me.materials.append(mat)
    import bmesh; b = bmesh.new(); b.from_mesh(me); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(me); b.free(); K.shade(o, 35); return o
def lathe_y(name, prof, mat=None, seg=20):
    """profile [(r, y)] around the Y axis"""
    a = np.arange(seg) / seg * 2 * np.pi; return loft(name, [np.stack([np.cos(a) * r, a * 0 + y, np.sin(a) * r], 1) for r, y in prof], mat)
def put(o, R=None, loc=(0, 0, 0), s=1.): set_gverts(o, (gverts(o) * s) @ (np.eye(3) if R is None else np.asarray(R)).T + np.asarray(loc)); return o
def bev(o, w=.0015, seg=2): return K.bevel(o, w, seg, 30, weighted=False)
def blade(name, L=.92, w=.052, t=.010, mat=None, fuller=.6, tip=.12, taper=.72, y0=0., n=26, notch=0., seed=0):
    """double-edged blade along +Y, edges on +-Z. fuller = groove length share"""
    rng = np.random.default_rng(seed); ys = np.linspace(0, 1, n); S = []
    for y in ys:
        l = y * L; e = 1 - (1 - taper) * y; k = 1. if l < L - tip else max((L - l) / tip, .0) ** .62; ww = w / 2 * e * k + .0006; tt = t / 2 * (1 - .35 * y) * max(k, .15); g = .52 * ss(0, .03, y) * (1 - ss(fuller - .06, fuller, y)); nn = notch * rng.random() ** 4 * (.15 < y < .95); nm = notch * rng.random() ** 4 * (.15 < y < .95); S.append([(0 + tt * (1 - g), 0), (tt * (1 - g * .55), ww * .26), (tt * .86, ww * .42), (0, ww - nn), (-tt * .86, ww * .42), (-tt * (1 - g * .55), ww * .26), (-tt * (1 - g), 0), (-tt * (1 - g * .55), -ww * .26), (-tt * .86, -ww * .42), (0, -ww + nm), (tt * .86, -ww * .42), (tt * (1 - g * .55), -ww * .26)])
    return loft(name, [[(x, y0 + yy * L, z) for x, z in s] for s, yy in zip(S, ys)], mat)

def finish(name, pairs, rig, skins, sockets=None, glows=(), kind='humanoid', scale=1., size=2048, budget=25000, mb=2.5, tex=2048, **bk):
    """assign weights, checkpoint to <TMP>/<name>_pre.blend, then bake + join + export (bake_stage; rerun alone with `run.sh post <name>`).
    skins: low name -> weights fn(P). sockets: node name -> (bone, [low names], shift x) rigid child nodes authored in socket space. glows: [(object, bone, node name)] emissive meshes"""
    sockets = sockets or {}; soc = {n for b, l, x in sockets.values() for n in l}
    for lo, hs in pairs:
        if lo.name not in soc: groups(lo, rig, skins[lo.name](gverts(lo)))
    for o, b, n in glows: groups(o, rig, rigid(rig, b)(gverts(o)) if isinstance(b, str) else b(gverts(o))); o.name = o.data.name = n
    print('[tris]', {o.name: tris(o) for o, _ in pairs}, 'total', sum(tris(o) for o, _ in pairs) + sum(tris(o) for o, _, _ in glows))
    bpy.context.scene['pq'] = json.dumps(dict(name=name, pairs=[(o.name, [h.name for h in hs]) for o, hs in pairs], sockets=sockets, glows=[n for _, _, n in glows], kind=kind, scale=scale, size=size, budget=budget, mb=mb, tex=tex, bk=bk)); bpy.ops.wm.save_as_mainfile(filepath=str(TMP / f'{name}_pre.blend'), compress=False); return bake_stage()
def bake_stage(**over):
    q = json.loads(bpy.context.scene['pq']); q.update(over); O = bpy.data.objects; pairs = [(O[a], [O[b] for b in l]) for a, l in q['pairs']]; name = q['name']; rig = RIGS[q['kind']](); arm = next(o for o in O if o.type == 'ARMATURE'); soc = {n for b, l, x in q['sockets'].values() for n in l}; bn = [a for a, _ in q['pairs'] if a not in soc]
    bake_char(pairs, name, q['size'], **q['bk']); out = []
    def attach(o): m = o.modifiers.new('rig', 'ARMATURE'); m.object = arm; o.parent = arm; return o
    B.select([O[n] for n in bn], O[bn[0]]); bpy.ops.object.join(); b = bpy.context.view_layer.objects.active; b.name = b.data.name = name; out.append(attach(b))
    for node, (bone, l, x) in q['sockets'].items(): os_ = [O[n] for n in l]; [put(o, None, (-x, 0, 0)) for o in os_]; B.select(os_, os_[0]); bpy.ops.object.join(); s = bpy.context.view_layer.objects.active; s.name = s.data.name = node; out.append(bone_child(s, arm, rig, bone))
    out += [attach(O[n]) for n in q['glows']]; bpy.data.materials[name].use_backface_culling = True; ship(out, arm, name, q['scale'], q['budget'], q['mb'], q['tex'])
RIGS = dict(humanoid=lambda: Rig(HUMAN), caller=lambda: Rig(CALLER, 'caller'))
def rigid(rig, bone):
    def f(P): W = np.zeros((len(P), len(rig.names)), F); W[:, rig.names.index(bone)] = 1; return W
    return f
def blendw(*parts):
    """weighted mix of (mask fn, weight fn)"""
    def f(P): W = sum(w(P) * m(P)[:, None] for m, w in parts); return W / np.maximum(W.sum(1, keepdims=True), 1e-6)
    return f
def bone_child(o, arm, rig, bone):
    """parent a mesh (authored in socket-local space: +Y blade, +Z edge) to a bone so it becomes a child node of that joint"""
    from mathutils import Matrix; o.parent = arm; o.parent_type = 'BONE'; o.parent_bone = bone; L = float(np.linalg.norm(rig.tail[bone] - rig.head[bone])); C = Matrix([[1, 0, 0, 0], [0, 0, 1, 0], [0, -1, 0, 0], [0, 0, 0, 1]]); o.matrix_parent_inverse = Matrix.Translation((0, -L, 0)) @ C; o.matrix_basis = Matrix(); return o

# ---- shared builders
class Char:
    """bookkeeping: high objects, low objects, weights"""
    def __init__(s, name, rig, kind='humanoid'): s.name, s.rig, s.kind, s.hi, s.lows, s.skins, s.mats, s.t = name, rig, kind, {}, [], {}, {}, time.time(); s.body = None; s.socks = {}; s.glows = []
    def tick(s, m): print(f'[{time.time() - s.t:6.1f}] {m}', flush=True)
    def high(s, n, vol, mat, fn=None, drop=100, **k):
        o = vol.mesh('h_' + n, s.mats[mat], drop=drop, **k) if isinstance(vol, Vol) else vol; o.name = 'h_' + n
        if not isinstance(vol, Vol): o.data.materials.clear(); o.data.materials.append(s.mats[mat])
        paint(o, fn if callable(fn) else (lambda P, N: np.asarray(1. if fn is None else fn) * (1 + .22 * noise(P, 18, len(n)))[:, None] * np.ones((1, 3)))); s.hi[n] = o; return o
    def low(s, n, src, count, highs, skin, cage=None, drop=100, smooth=2):
        """src: Vol or object (copied)"""
        if isinstance(src, Vol): o = src.mesh('l_' + n, smooth=smooth, drop=drop)
        else: o = src.copy(); o.data = src.data.copy(); bpy.context.scene.collection.objects.link(o)
        o = K.decimate(o, count) if tris(o) > count else o; o.name = 'l_' + n; o.data.materials.clear(); K.shade(o, 180); s.lows.append((o, [s.hi[h] for h in highs])); s.skins[o.name] = rigid(s.rig, skin) if isinstance(skin, str) else skin
        if cage: o['cage'] = cage
        return o
    def both(s, n, src, mat, tone, count, skin, cage=.006): s.high(n, src, mat, tone); return s.low(n, src, count, [n], skin, cage)
    def socket(s, node, bone, parts, x):
        """parts: [(object in socket space, material, tone, low count)]"""
        nm = []
        for o, mat, tone, cnt in parts: n = o.name; s.high(n, o, mat, tone); lo = s.low(n, o, cnt, [n], 'root', .005); put(lo, None, (x, 0, 0)); put(o, None, (x, 0, 0)); nm.append(lo.name)
        s.socks[node] = (bone, nm, x)
    def finish(s, **k): s.tick('lows'); finish(s.name, s.lows, s.rig, s.skins, s.socks, s.glows, s.kind, **k); s.tick('done')
    def look(s, views, size=(400, 720), env=.45):
        """render the high meshes only"""
        for o, _ in s.lows: o.hide_render = True
        for node, (bone, nm, x) in s.socks.items():
            for n in nm: h = bpy.data.objects[n.replace('l_', 'h_', 1)]; put(h, None, (-x, 0, 0)); put(h, s.rig.R[bone], s.rig.head[bone])
        studio(env=env); shots(TMP / f'{s.name}_high.jpg', views, size); s.tick('render')
    def weights(s, vol, extra_no=()):
        r = s.rig; a = build_armature(r); px = proxy_weights(vol, r, a, [b for b in r.names if not b.startswith(('root', 'weapon', 'cloak', 'robe', 'lantern', 'cord')) and b not in extra_no]); s.body = lambda P: transfer(px, P); return a
    def cloth(s, chains, top): return lambda P: (lambda W, tp: W + tp[:, None] * s.body(P))(*chain_weights(P, s.rig, chains, top, None))
def strip(c, n, mat, paintfn, y0, y1, w0, w1, zf, bone_chain, seed=0, folds_=3, depth=.018, tatter=.25, count=500, x0=0., n_=(46, 70), th=.006, top=None):
    """hanging ragged cloth panel. zf(x, y) = surface z (negative side for the back)"""
    u = np.linspace(-1, 1, n_[0]); w = np.linspace(0, 1, n_[1]); U, V_ = np.meshgrid(u, w); y = y0 + (y1 - y0) * V_; hw = (w0 + (w1 - w0) * V_) / 2; x = x0 + U * hw; nn = noise(np.stack([U * 1.5, V_ * 1.2, U * 0 + seed], -1), 1.2, seed, 3); fd = depth * (.25 + .75 * V_) * np.sin(U * folds_ * 3.1 + 2.4 * nn + seed) + .4 * depth * nn; sg = np.sign(zf(0., (y0 + y1) / 2)); z = zf(x, y) + sg * (.012 + np.abs(depth) * .6) + sg * fd; P = np.stack([x + .25 * fd, y, z], -1); hem = 1 - tatter * np.clip(.35 + 1.3 * noise(np.stack([u * 4, u * 0, u * 0 + seed], -1), 1.2, seed + 3, 4, .65), 0, 1); hole = noise(np.stack([x * 14, y * 9, x * 0 + seed], -1), 1., seed + 5, 3) > .62; k = (V_[:-1, :-1] < hem[:-1]) & ~(hole[:-1, :-1] & (V_[:-1, :-1] > .4)); o = drop_loose(grid_mesh(n, P, None, k)); lo = o.copy(); lo.data = o.data.copy(); bpy.context.scene.collection.objects.link(lo); thicken(o, th, 1); thicken(lo, th * .9, 0); c.high(n, o, mat, paintfn); c.low(n, lo, count, [n], c.cloth([bone_chain], top or (lambda P: ss(y0 - .10, y0 - .02, P[:, 1]))), .014); bpy.data.objects.remove(lo); return o
def soles(c, rig, mat='leather', tone=(.22, .19, .17), wide=1.):
    for S, x in (('L', 1), ('R', -1)):
        an, toe = rig.head['foot' + S], rig.tail['foot' + S]; s = Vol((an[0] - .11, -.012, -.13), (an[0] + .11, .07, .29), .0035); s.add(cone(v(an[0], 0, -.032), v(toe[0] - x * .004, 0, .135), .043 * wide, .053 * wide), k=.02); s.inter(lambda P: np.abs(P[..., 1] - .008) - .010, .003); hl = Vol(s.lo, s.lo + s.h * (s.n - 1), .0035); hl.add(cone(v(an[0], 0, -.034), v(an[0], .0, -.020), .040 * wide, .040 * wide)); hl.inter(lambda P: np.abs(P[..., 1] - .006) - .020, .003); s.union(hl, .003); c.high('sole' + S, s, mat, tone); c.low('sole' + S, s, 130, ['sole' + S], 'foot' + S)
def head_w(c, y0=1.44, y1=1.60):
    r = c.rig
    def f(P): W = np.zeros((len(P), len(r.names)), F); t = ss(y0, y1, P[:, 1]); n = np.clip(1 - np.abs(P[:, 1] - (y0 + y1) / 2 - .02) / .07, 0, 1) * .5; W[:, r.names.index('head')] = t * (1 - n); W[:, r.names.index('neck')] = n; return W + c.body(P) * ((1 - t) * (1 - n))[:, None]
    return f
def body_low(c, vol, n, highs, skin, hand=.45, x_hand=.44, name='body', core=.85):
    """body mesh decimated with more triangles in the hands and shoulders"""
    so = vol.mesh('l_tmp', smooth=2, drop=400); P = gverts(so); w = np.where(np.abs(P[:, 0]) > x_hand, hand, np.where((P[:, 1] > 1.22) & (np.abs(P[:, 0]) < .22), 1., core)); g = so.vertex_groups.new(name='keep'); [g.add([int(i) for i in np.nonzero(w == q)[0]], float(q), 'REPLACE') for q in np.unique(w)]; md = so.modifiers.new('d', 'DECIMATE'); md.ratio = n / tris(so); md.use_collapse_triangulate = True; md.vertex_group = 'keep'; md.vertex_group_factor = 1.; B.apply_modifiers(so); so.vertex_groups.clear(); c.low(name, so, 10**9, highs, skin); bpy.data.objects.remove(so)
def metal(tone, seed, rust=0., rustc=(.30, .13, .055), var=.25, soot=0.):
    """plate paint: tone, blotchy rust, soot towards the ground"""
    def f(P, N): n = noise(P, 9., seed, 4); m = noise(P, 34., seed + 2, 3); c = np.asarray(tone) * (1 + var * n + .1 * m)[:, None]; k = (rust * ss(.05, .55, n * .9 + m * .5 + .15))[:, None]; c = c * (1 - k) + np.asarray(rustc) * 1.6 * k; s = (soot * ss(.8, .1, P[:, 1] + .15 * n))[:, None]; return np.maximum(c * (1 - s * .75), .004)
    return f
def eyes(c, pts, r, color, strength, bone='head', name='eyes'):
    os_ = []
    for p in pts: V = Vol(np.asarray(p) - r * 2.2, np.asarray(p) + r * 2.2, r / 4); V.add(ell(p, (r * 1.5, r * .75, r))); o = V.mesh('eye', smooth=1); os_.append(K.decimate(o, 60))
    B.select(os_, os_[0]); len(os_) > 1 and bpy.ops.object.join(); o = os_[0]; o.data.materials.clear(); o.data.materials.append(glow_mat(name, color, strength)); c.glows.append((o, bone, name)); return o
def glow_mat(name, color, strength):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = B.principled(m)[0]; b.inputs['Base Color'].default_value = (*[x * .5 for x in color], 1); b.inputs['Emission Color'].default_value = (*color, 1); b.inputs['Emission Strength'].default_value = strength; b.inputs['Roughness'].default_value = .4; return m

def cloak_sim(name, collider, y0=1.487, ln=1.2, half=1.62, r0=(.152, .122), r1=(.312, .267), zc=-.025, nu=104, nv=96, frames=50, ripple=.026, waves=21, mass=.4, bend=2.5, grow=.11, seed=0, drop0=.06):
    """long back cloak draped by the cloth solver over a simple collider. Returns the (nv, nu, 3) grid plus u, v"""
    co = collider.mesh('collider', smooth=3); co = K.decimate(co, 5000); u = np.linspace(-1, 1, nu); w = np.linspace(0, 1, nv); U, V_ = np.meshgrid(u, w); ang = U * half; q = np.clip(V_ / .10, 0, 1); rx = r0[0] + (r1[0] - r0[0] - grow * .0) * V_ + grow * q * (1 - V_) + 0; rz = r0[1] + (r1[1] - r0[1]) * V_ + grow * q * (1 - V_); y = y0 - .012 * np.cos(ang * 1.2) - drop0 * .5 * np.abs(U) ** 3 - (ln - .10 * U ** 2) * V_ * .985; P = np.stack([np.sin(ang) * rx, y, -np.cos(ang) * rz + zc], -1); rp = ripple * np.sin(U * waves + 1.4 * np.sin(U * 5 + seed) + 1.2 * V_) * V_ ** .6; P[..., 0] += np.sin(ang) * rp; P[..., 2] -= np.cos(ang) * rp
    o = grid_mesh(name, P); pin = np.arange(nu); simulate(o, [co], [(1., pin), (.55, pin + nu)], frames=frames, mass=mass, bend=bend, tension=30, thick=.012); Pc = gverts(o).reshape(nv, nu, 3); [bpy.data.objects.remove(x) for x in (o, co)]; return Pc, u, w
def tattered(Pc, u, w, seed=4, rag=.05, nick=.07, holes=.72, below=.8):
    U, V_ = np.meshgrid(u, w); hem = 1 - (.010 + rag * np.clip(noise(np.stack([u * 5, u * 0, u * 0 + seed], -1), 1.3, seed, 4, .65), 0, 1) + nick * (np.abs(noise(np.stack([u * 9, u * 0, u * 0 + seed], -1), 1., seed + 2, 2)) > .5)); return (V_[:-1, :-1] < hem[:-1]) & ~((noise(Pc[:-1, :-1], 9, seed, 3) > holes) & (V_[:-1, :-1] > below))
def cloak_parts(c, n, Pc, keep, mat, paintfn, count, top, chains=('cloak_C', 'cloak_L', 'cloak_R'), th=.007):
    o = drop_loose(grid_mesh(n, Pc, None, keep)); lo = o.copy(); lo.data = o.data.copy(); bpy.context.scene.collection.objects.link(lo); thicken(o, th, 1); thicken(lo, th * .9, 0); c.high(n, o, mat, paintfn); c.low(n, lo, count, [n], c.cloth(list(chains), top), .02); bpy.data.objects.remove(lo); return o
def scatter_discs(name, pts, nrms, ups, r=.016, t=.004, seg=14, rng=None):
    """many coins as one mesh: rim, field and a raised centre mark"""
    prof = [(0.001, .55), (.42, .62), (.50, .35), (.78, .35), (.84, .8), (.97, .8), (1., .4), (1., -.5), (.0, -.5)]; a = np.arange(seg) / seg * 2 * np.pi; ring_ = np.array([[(np.cos(x) * p, h, np.sin(x) * p) for x in a] for p, h in prof]).reshape(-1, 3) * v(r, t, r); m = len(prof); q = np.array([[i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j] for i in range(m - 1) for j in range(seg)]); V_, Q = [], []
    for i, (p, n, u) in enumerate(zip(pts, nrms, ups)): s = 1 if rng is None else rng.uniform(.8, 1.15); y = nrm(n); x = nrm(np.cross(u, y) + 1e-6); R = np.stack([x, y, np.cross(x, y)], 1); V_.append(ring_ * s @ R.T + p); Q.append(q + i * m * seg)
    o = raw_mesh(name, np.concatenate(V_), [], np.concatenate(Q)); K.shade(o, 35); return o
