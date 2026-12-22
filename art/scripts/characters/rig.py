"""Shared humanoid skeleton. Pure numpy (also runs in Blender's bundled python). All data in GAME space: metres, Y up, facing +Z, character's left = +X.
Bone local axes: +Y along the bone, +Z = front (weapon sockets: +Y blade, +Z cutting edge, X flat). Blender space = (x, -z, y)."""
import numpy as np
D2R = np.pi / 180
def v(*a): return np.array(a, float)
def nrm(a): a = np.asarray(a, float); return a / max(np.linalg.norm(a), 1e-9)
def frame(y, z):
    y = nrm(y); x = nrm(np.cross(y, z)); return np.stack([x, y, np.cross(x, y)], 1)
def rot(axis, deg):
    a = nrm(axis); c, s = np.cos(deg * D2R), np.sin(deg * D2R); K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]]); return np.eye(3) + s * K + (1 - c) * K @ K
def ypr(p, y, r): return rot((0, 1, 0), y) @ rot((1, 0, 0), p) @ rot((0, 0, 1), r)   # pitch + forward, yaw + left, roll + leans right
def m2q(m):
    t = np.trace(m)
    if t > 0: s = np.sqrt(t + 1) * 2; q = [(m[2, 1] - m[1, 2]) / s, (m[0, 2] - m[2, 0]) / s, (m[1, 0] - m[0, 1]) / s, s / 4]
    else:
        i = int(np.argmax(np.diag(m))); j, k = (i + 1) % 3, (i + 2) % 3; s = np.sqrt(max(1 + m[i, i] - m[j, j] - m[k, k], 1e-12)) * 2; q = [0] * 4; q[i] = s / 4; q[3] = (m[k, j] - m[j, k]) / s; q[j] = (m[j, i] + m[i, j]) / s; q[k] = (m[k, i] + m[i, k]) / s
    q = np.array(q); return q / np.linalg.norm(q)
def q2m(q):
    x, y, z, w = q / np.linalg.norm(q); return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
def between(a, b):
    a, b = nrm(a), nrm(b); c = np.cross(a, b); s = np.linalg.norm(c); return np.eye(3) if s < 1e-7 else rot(c, np.degrees(np.arctan2(s, a @ b)))

HUMAN = dict(hips=.95, spine=1.06, chest=1.22, neck=1.465, head=1.565, top=1.80, sh=.172, shy=1.452, ua=.285, fa=.262, hand=.18, hipx=.092, hipy=.925, knee=.495, ankle=.085, foot=.19, ball=.13, arm=52.)
CALLER = dict(hips=1.27, spine=1.38, chest=1.55, neck=1.86, head=1.98, top=2.26, sh=.185, shy=1.83, ua=.47, fa=.50, hand=.30, hipx=.085, hipy=1.24, knee=.66, ankle=.10, foot=.24, ball=.16, arm=62.)

class Rig:
    """names, parent[], head[], tail[], R[] (rest world 3x3, columns = local axes), extras: chains"""
    def __init__(s, P=HUMAN, kind='humanoid', extra=True):
        s.P, s.kind = P, kind; s.names, s.parent, s.head, s.tail, s.R, s.chains = [], {}, {}, {}, {}, {}
        F = v(0, 0, 1); p = P; k = p['top'] / 1.8; b = s.bone
        b('root', None, v(0, 0, 0), v(0, .12, 0), F); b('hips', 'root', v(0, p['hips'], 0), v(0, p['spine'], .002), F); b('spine', 'hips', v(0, p['spine'], .002), v(0, p['chest'], .004), F); b('chest', 'spine', v(0, p['chest'], .004), v(0, p['neck'], -.022), F)
        b('neck', 'chest', v(0, p['neck'], -.022), v(0, p['head'], .004), F); b('head', 'neck', v(0, p['head'], .004), v(0, p['top'], .004), F)
        for S, x in (('L', 1), ('R', -1)):
            sh = v(x * p['sh'], p['shy'], -.012); b('shoulder' + S, 'chest', v(x * .022, p['shy'] - .022, 0), sh, F)
            a = p['arm']; u = v(x * np.cos(a * D2R), -np.sin(a * D2R), 0); el = sh + u * p['ua']; f = nrm(u + v(0, 0, .13)); wr = el + f * p['fa']; h = nrm(f + v(-x * .10, -.05, .02)); b('upperarm' + S, 'shoulder' + S, sh, el, F); b('forearm' + S, 'upperarm' + S, el, wr, F); b('hand' + S, 'forearm' + S, wr, wr + h * p['hand'], F)
            Rh = s.R['hand' + S]; palm = nrm(np.cross(h, Rh[:, 2]) * x); s.palm = getattr(s, 'palm', {}); s.palm[S] = palm; g = wr + h * .088 * p['hand'] / .18 + palm * .034 * p['hand'] / .18; bl = nrm(Rh[:, 2] + .30 * h); b('weapon' + S, 'hand' + S, g, g + bl * .15, h)
            hj = v(x * p['hipx'], p['hipy'], 0); kn = v(x * (p['hipx'] + .008), p['knee'], .016 * k); an = v(x * (p['hipx'] + .010), p['ankle'], -.022 * k); toe = an + v(x * .018, -p['ankle'] + .018, p['foot']); b('thigh' + S, 'hips', hj, kn, F); b('shin' + S, 'thigh' + S, kn, an, F); b('foot' + S, 'shin' + S, an, toe, v(0, 1, 0))
        if extra and kind == 'humanoid':
            for S, x in (('C', 0), ('L', .185), ('R', -.185)): s.chain('cloak_' + S, 'chest', [v(x, 1.41, -.135 + .02 * bool(x)), v(x * 1.15, 1.06, -.175), v(x * 1.25, .72, -.205), v(x * 1.35, .36, -.235)], v(0, 0, -1) * -1)
            for S, d in (('F', v(0, 0, 1)), ('B', v(0, 0, -1)), ('L', v(1, 0, 0)), ('R', v(-1, 0, 0))): r0, r1, r2 = (.125, .165, .20) if d[2] else (.165, .195, .225); s.chain('robe_' + S, 'hips', [d * r0 + v(0, .99, 0), d * r1 + v(0, .74, 0), d * r2 + v(0, .48, 0)], F)
            s.chain('lantern', 'hips', [v(-.205, .965, .055), v(-.215, .72, .06)], F, single=True)
        if kind == 'caller':
            for S, a in (('A', v(.03, 1.92, .10)), ('B', v(-.10, 1.72, .12)), ('D', v(.09, 1.30, -.13))): s.chain('cord_' + S, 'head' if S == 'A' else 'chest' if S == 'B' else 'hips', [a, a + v(0, -.24, .02), a + v(0, -.48, .02), a + v(0, -.72, .02)], F)
    def bone(s, n, par, h, t, z): s.names.append(n); s.parent[n] = par; s.head[n] = np.array(h, float); s.tail[n] = np.array(t, float); s.R[n] = frame(s.tail[n] - s.head[n], z)
    def chain(s, name, par, pts, z, single=False):
        nm = [name] if single else [f'{name}{i + 1}' for i in range(len(pts) - 1)]; s.chains[name] = (par, nm, [np.array(p, float) for p in pts])
        for i, n in enumerate(nm): s.bone(n, par if i == 0 else nm[i - 1], pts[i], pts[i + 1], z)
    def local(s, n):
        """rest local TRS (translation, quaternion xyzw) relative to the parent, as glTF stores it"""
        p = s.parent[n]
        if p is None: return s.head[n], m2q(s.R[n])
        return s.R[p].T @ (s.head[n] - s.head[p]), m2q(s.R[p].T @ s.R[n])
def g2b(p): p = np.asarray(p, float); return np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1)
def b2g(p): p = np.asarray(p, float); return np.stack([p[..., 0], p[..., 2], -p[..., 1]], -1)
G2B = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], float)

def build_armature(rig, name='rig'):
    """Blender armature with exactly the rest matrices above"""
    import bpy; from mathutils import Matrix, Vector
    a = bpy.data.armatures.new(name); o = bpy.data.objects.new(name, a); bpy.context.scene.collection.objects.link(o); bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.mode_set(mode='EDIT')
    for n in rig.names:
        e = a.edit_bones.new(n); L = float(np.linalg.norm(rig.tail[n] - rig.head[n])); m = np.eye(4); m[:3, :3] = G2B @ rig.R[n]; m[:3, 3] = g2b(rig.head[n]); e.head = (0, 0, 0); e.tail = (0, L, 0); e.matrix = Matrix(m); e.length = L
        if rig.parent[n]: e.parent = a.edit_bones[rig.parent[n]]; e.use_connect = False
    bpy.ops.object.mode_set(mode='OBJECT'); return o
