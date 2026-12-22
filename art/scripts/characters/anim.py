"""Pose-control animation engine: keys on controls (hips, torso, head, arm angles, weapon grip, planted feet) -> splines -> IK -> simulated cloth chains -> quaternions."""
import numpy as np, json, struct
from rig import *
FPS = 30
ANG = {'hr', 'sp', 'hd', 'nk', 'aR', 'aL', 'cR', 'cL'}
# controls (character space unless noted, all optional):
# hips (x, y, z) offset m | hr (pitch, yaw, roll) hips | sp (p, y, r) torso relative to hips | hd (p, y, r) head in character space | spin: extra whole-body pitch (roll clip)
# aR/aL (swing fwd, splay out, elbow flex, twist in) free arm angles, torso frame | cR/cL wrist (flex, deviation, twist)
# gR (x, y, z) right grip in torso frame, wR blade direction, wE edge direction, iR 0..1 weight of grip IK | eR/eL elbow pole
# L2 0..1 left hand on the weapon, Ld distance down the handle, Lr rotation about the handle | gL/iL left hand target, wL blade dir, wLe
# fL/fR (x, lift, z, pitch, yaw, roll) foot; pitch + = heel up about the ball, - = toe up about the heel | kL/kR knee pole offset x | shR/shL shoulder (up, forward)
class Track:
    def __init__(s): s.k = []
    def add(s, t, val, stop): s.k = [q for q in s.k if abs(q[0] - t) > 1e-6]; s.k.append((t, np.atleast_1d(np.array(val, float)), stop)); s.k.sort(key=lambda q: q[0])
    def __call__(s, t, dur, loop):
        K = s.k; n = len(K)
        if n == 1: return K[0][1]
        def key(i):
            if loop: w, j = divmod(i, n); return K[j][0] + w * dur, K[j][1], K[j][2]
            j = min(max(i, 0), n - 1); return K[j]
        if loop: t = (t - K[0][0]) % dur + K[0][0]
        elif t <= K[0][0]: return K[0][1]
        elif t >= K[-1][0]: return K[-1][1]
        i = max(j for j in range(n) if K[j][0] <= t + 1e-9); 
        if not loop and i == n - 1: return K[-1][1]
        a, b = key(i), key(i + 1); h = b[0] - a[0]
        def vel(j):
            c = key(j)
            if c[2] or (not loop and (j <= 0 or j >= n - 1)): return 0 * c[1]
            p, q = key(j - 1), key(j + 1); d0, d1 = (c[1] - p[1]) / max(c[0] - p[0], 1e-6), (q[1] - c[1]) / max(q[0] - c[0], 1e-6); h0, h1 = c[0] - p[0], q[0] - c[0]
            m = (d0 * h1 + d1 * h0) / (h0 + h1); lim = 2.6 * np.minimum(abs(d0), abs(d1)); return np.where(d0 * d1 <= 0, m * .25, np.clip(m, -lim, lim))   # soft monotone: no wild overshoot, authored overshoot only
        u = (t - a[0]) / h; m0, m1 = vel(i) * h, vel(i + 1) * h; return (2 * u**3 - 3 * u * u + 1) * a[1] + (u**3 - 2 * u * u + u) * m0 + (3 * u * u - 2 * u**3) * b[1] + (u**3 - u * u) * m1

class Clip:
    def __init__(s, name, dur, loop=False, base=None, **meta):
        s.name, s.dur, s.loop, s.T, s.meta, s.lag, s.fn = name, dur, loop, {}, meta, {}, None; s.wind = v(0, 0, 0); s.gravity = 9.8; s.rigv = None
        if base: s.k(0, **base)
    def k(s, t, stop=False, **c):
        for n, val in c.items(): s.T.setdefault(n, Track()).add(t, val, stop)
        return s
    def end(s, base): return s.k(s.dur, **{k: base[k] for k in s.T if k in base})
    def get(s, t):
        o = {}
        for n, tr in s.T.items():
            q = t - s.lag.get(n, 0); o[n] = tr(q if s.loop else min(max(q, 0), s.dur), s.dur, s.loop)
        if s.fn: s.fn(t, o)
        return o

def ik(a, target, l1, l2, pole):
    d = target - a; L = np.linalg.norm(d); mx = (l1 + l2) * .9985; over = max(L - mx, 0)
    if L > mx: d *= mx / L; L = mx
    L = max(L, abs(l1 - l2) + .02); n = nrm(d); p = pole - n * (pole @ n); p = nrm(p) if np.linalg.norm(p) > 1e-4 else nrm(np.cross(n, v(1, 0, 0))); c = (l1 * l1 + L * L - l2 * l2) / (2 * l1 * L); j = a + n * l1 * c + p * l1 * np.sqrt(max(1 - c * c, 0)); return j, a + n * L, p, over
def slerp(a, b, t):
    d = a @ b
    if d < 0: b, d = -b, -d
    if d > .9995: return nrm(a + (b - a) * t)
    th = np.arccos(d); return (np.sin((1 - t) * th) * a + np.sin(t * th) * b) / np.sin(th)
def lerpR(A, B, t): return A if t <= 0 else B if t >= 1 else q2m(slerp(m2q(A), m2q(B), t))

class Solver:
    def __init__(s, rig):
        s.g = rig; P = rig.P; s.P = P; s.org = v(0, P['shy'], 0); s.over = s.overA = 0; s.drop = 0; s.leash = False
        for S in 'LR': pass
        s.wr = {S: rig.R['hand' + S].T @ rig.R['weapon' + S] for S in 'LR'}; s.wp = {S: rig.R['hand' + S].T @ (rig.head['weapon' + S] - rig.head['hand' + S]) for S in 'LR'}
        s.fk = {S: rig.R['forearm' + S].T @ rig.R['hand' + S] for S in 'LR'}; s.fr = {S: rig.R['foot' + S] for S in 'LR'}
        s.len = {n: np.linalg.norm(rig.tail[n] - rig.head[n]) for n in rig.names}
    def solve(s, c):
        g, P = s.g, s.P; G = lambda n, d: c.get(n, d); W, X = {}, {}; I = np.eye(3)
        W['root'], X['root'] = g.R['root'], g.head['root'].copy(); ho = np.array(G('hips', v(0, 0, 0)), float); hr = G('hr', v(0, 0, 0)); H = ypr(*hr); X['hips'] = g.head['hips'] + ho - v(0, s.drop, 0); pivot = None
        if 'spin' in c: H = rot((1, 0, 0), c['spin'][0]) @ H
        W['hips'] = H @ g.R['hips']; sp = np.array(G('sp', v(0, 0, 0)), float); hd = G('hd', v(0, 0, 0)); S1 = H @ ypr(*(sp * v(.42, .38, .42))); S2 = H @ ypr(*sp)
        def child(n, D):  # D = world delta rotation of bone n
            p = g.parent[n]; X[n] = X[p] + W[p] @ (g.R[p].T @ (g.head[n] - g.head[p])); W[n] = D @ g.R[n]
        child('spine', S1); child('chest', S2); HD = ypr(*hd); HD = rot((1, 0, 0), c['spin'][0]) @ HD if 'spin' in c else HD; HD = lerpR(S2, HD, float(np.atleast_1d(G('hw', 1.))[0])); child('neck', lerpR(S2, HD, .45)); child('head', HD)
        org = X['chest'] + S2 @ (s.org - g.head['chest']); T = S2
        weap = None
        for S, x in (('R', -1), ('L', 1)):
            sh = G('sh' + S, v(0, 0)); aa = np.array(G('a' + S, v(4, 9, 16, 0)), float); sw, spl, fl, tw = aa
            # free arm: hanging dir rotated forward by swing then out by splay
            Ru = rot((0, 0, 1), x * spl) @ rot((1, 0, 0), -sw); u = Ru @ v(0, -1, 0); Rt = rot(u, -x * tw); fz = Rt @ Ru @ v(0, 0, 1); f = nrm(np.cos(fl * D2R) * u + np.sin(fl * D2R) * fz); pole = -fz
            w = float(np.atleast_1d(G('i' + S, 1. if ('g' + S) in c else 0.))[0]); l2 = float(np.atleast_1d(G('L2', 0.))[0]) if S == 'L' else 0
            shr = rot((0, 0, 1), x * (sh[0] + .22 * max(spl - 20, 0) + .12 * max(sw - 70, 0))) @ rot((0, 1, 0), -x * sh[1] - x * .10 * np.clip(sw, -40, 100)); child('shoulder' + S, T @ shr); a = X['shoulder' + S] + W['shoulder' + S] @ (g.R['shoulder' + S].T @ (g.head['upperarm' + S] - g.head['shoulder' + S]))
            ua, fa = P['ua'], P['fa']; hand = None; tgt = a + T @ (u * ua + f * fa); pl = T @ pole
            cc = G('c' + S, v(0, 0, 0))
            def wrist(Rf): return Rf @ rot((0, 1, 0), x * cc[2]) @ rot((1, 0, 0), cc[1]) @ rot((0, 0, 1), -x * cc[0]) @ s.fk[S]
            if w > 0 or l2 > 0:
                e = T @ np.array(G('e' + S, v(x * .55, -.75, -.35)), float)
                if S == 'R' or l2 <= 0: wf = frame(T @ c['w' + S], T @ c['wE' if S == 'R' else 'wLe']); gp = org + T @ c['g' + S]
                else: wf = weap[1] @ rot((0, 1, 0), float(np.atleast_1d(G('Lr', 0.))[0])); gp = weap[0] - weap[1][:, 1] * float(np.atleast_1d(G('Ld', .16))[0]); w = l2
                Rh = wf @ s.wr[S].T; wrp = gp - Rh @ s.wp[S]; tgt = tgt + (wrp - tgt) * w; pl = pl + (e - pl) * w; hand = (Rh, w)
            tgt = v(tgt[0], max(tgt[1], .07), tgt[2]); el, wr, p, over = ik(a, tgt, ua, fa, pl)
            if el[1] < .07 and 'spin' not in c: el, wr, p, over = ik(a, tgt, ua, fa, v(x * .8, .55, 0) + nrm(pl) * .1)
            if w > .9 or l2 > .9: s.overA = max(s.overA, over)
            Ru2 = frame(el - a, -p); fy = nrm(wr - el); Rf = np.stack([Ru2[:, 0], fy, np.cross(Ru2[:, 0], fy)], 1)
            Hf = wrist(Rf); Rh = Hf if hand is None else lerpR(Hf, hand[0], hand[1])
            # share the wrist twist with the forearm
            loc = (Rf @ s.fk[S]).T @ Rh; y = s.fk[S].T @ v(0, 1, 0); q = m2q(loc); tws = 2 * np.degrees(np.arctan2(q[:3] @ y, q[3])); tws = (tws + 180) % 360 - 180; Rf = Rf @ rot((0, 1, 0), tws * .55)
            W['upperarm' + S], X['upperarm' + S] = Ru2, a; W['forearm' + S], X['forearm' + S] = Rf, el; W['hand' + S], X['hand' + S] = Rh, wr; W['weapon' + S] = Rh @ s.wr[S]; X['weapon' + S] = wr + Rh @ s.wp[S]
            if S == 'R': weap = (X['weaponR'], W['weaponR'])
        for S, x in (('L', 1), ('R', -1)):
            f = np.array(G('f' + S, v(0, 0, 0, 0, 0, 0)), float); f = np.concatenate([f, np.zeros(6 - len(f))]); rest = g.head['foot' + S]; Y = rot((0, 1, 0), f[4]); pit = f[3]; R = Y @ rot((1, 0, 0), pit) @ rot((0, 0, 1), f[5]); bl = P['ball'] if pit > 0 else -.055
            piv = v(0, -rest[1], bl); ank = v(rest[0] + f[0], rest[1] + f[1], rest[2] + f[2]) + Y @ piv - R @ piv
            if 'spin' in c or 'fk' in c:  # legs carried by the hips (roll, air)
                k = float(np.atleast_1d(G('fk', 1.))[0]); loc = X['hips'] + H @ (v(rest[0] + f[0], rest[1] + f[1], rest[2] + f[2]) - g.head['hips']); ank = ank + (loc - ank) * k; R = lerpR(R, H @ rot((1, 0, 0), pit), k)
            hj = X['hips'] + H @ (g.head['thigh' + S] - g.head['hips']); kp = float(np.atleast_1d(G('k' + S, 0.))[0]); hy = Y if 'spin' not in c else H; pole = nrm(.5 * H @ v(0, 0, 1) + .8 * hy @ v(0, 0, 1) + v(x * (.10 + kp), 0, 0))
            l1, l2_ = s.len['thigh' + S], s.len['shin' + S]
            if s.leash and 'spin' not in c and 'fk' not in c:   # out of reach even with the lowered pelvis: the foot drags along the floor
                dl = ank - hj; mx = (l1 + l2_) * .992; hz = np.hypot(dl[0], dl[2]); lim = np.sqrt(max(mx * mx - dl[1] ** 2, .01))
                if hz > lim: q = lim / hz; ank = v(hj[0] + dl[0] * q, ank[1], hj[2] + dl[2] * q)
            kn, an, p, over = ik(hj, ank, l1, l2_, pole); s.over = max(s.over, 0 if 'spin' in c or 'fk' in c else over)
            Rt = frame(kn - hj, p); sy = nrm(an - kn)
            W['thigh' + S], X['thigh' + S] = Rt, hj; W['shin' + S], X['shin' + S] = np.stack([Rt[:, 0], sy, np.cross(Rt[:, 0], sy)], 1), kn; W['foot' + S], X['foot' + S] = R @ s.fr[S], an
        return W, X

class Chains:
    """verlet cloth chains with gravity, drag from character velocity, shape memory and body capsules"""
    CAPS = [('thighL', 'shinL', .085, .07), ('thighR', 'shinR', .085, .07), ('shinL', 'footL', .065, .05), ('shinR', 'footR', .065, .05), ('hips', 'chest', .13, .13), ('chest', 'neck', .14, .10)]
    PAR = dict(cloak=(.05, .13, .024), robe=(.10, .22, .012), lantern=(.03, .05, .0), cord=(.03, .06, .01))   # shape stiffness, damping, drag per sub-step
    def __init__(s, rig): s.g = rig
    def run(s, frames, dur, loop, wind, vel=None, grav=9.8, warm=30, sub=6):
        """frames: list of (W, X); returns the same dicts with chain bones filled in"""
        g = s.g; n = len(frames); dt = 1 / FPS / sub; out = []; N = n - 1 if loop else n; seq = list(range(N)) * 3 if loop else [0] * warm + list(range(n)); st = {}
        for name, (par, nm, pts) in g.chains.items(): W, X = frames[0]; loc = [g.R[par].T @ (p - g.head[par]) for p in pts]; P0 = np.array([X[par] + W[par] @ l for l in loc]); st[name] = [P0.copy(), P0.copy(), loc, [np.linalg.norm(pts[i + 1] - pts[i]) for i in range(len(nm))]]
        rec = {}
        for q, fi in enumerate(seq):
            f0 = frames[seq[q - 1]] if q else frames[fi]; f1 = frames[fi]; vq = vel(fi / FPS) if vel else v(0, 0, 0)
            for u in range(1, sub + 1):
                a = u / sub; caps = []
                for A, B, r0, r1 in s.CAPS: caps.append((f0[1][A] + (f1[1][A] - f0[1][A]) * a, f0[1][B] + (f1[1][B] - f0[1][B]) * a, r0, r1))
                for name, (par, nm, pts) in g.chains.items():
                    P, Q, loc, L = st[name]; k = name.split('_')[0]; stiff, damp, drag = s.PAR[k]; Wp = lerpR(f0[0][par], f1[0][par], a); Xp = f0[1][par] + (f1[1][par] - f0[1][par]) * a
                    tgt = np.array([Xp + Wp @ l for l in loc]); vv = (P - Q) * (1 - damp * .35); Q[:] = P; ph = (q * sub + u) / (n * sub if loop else 45 * sub) * 2 * np.pi; side = ord(name[-1]) * 1.7
                    air = wind - vq + v(.25 * np.sin(ph * 2 + side), 0, .25 * np.sin(ph * 3 + side * 2)) * (.4 + .12 * np.linalg.norm(vq)); P += vv + v(0, -grav, 0) * dt * dt + (air * dt - vv) * drag
                    P += (tgt - P) * stiff * (np.linspace(1, .35, len(P))[:, None]); P[0] = tgt[0]
                    for _ in range(3):
                        for i in range(len(L)): d = P[i + 1] - P[i]; l = np.linalg.norm(d); P[i + 1] = P[i] + d * (L[i] / max(l, 1e-6))
                        if k != 'cord':
                            for ci, (A, B, r0, r1) in enumerate(caps):
                                ab = B - A; m = P[1:]; t = np.clip((m - A) @ ab / max(ab @ ab, 1e-9), 0, 1); c = A + t[:, None] * ab; d = m - c; l = np.linalg.norm(d, axis=1); r = r0 + (r1 - r0) * t + (.035 if k == 'cloak' else .03); hit = l < r
                                if hit.any():
                                    bias = Wp @ (v(0, 0, -1) if name[-1] in 'CLRB' and k == 'cloak' or name == 'robe_B' else v(0, 0, 1) if name == 'robe_F' else v(1, 0, 0) if name[-1] == 'L' else v(-1, 0, 0)); dd = d + bias * .06; dd /= np.maximum(np.linalg.norm(dd, axis=1, keepdims=True), 1e-6); m[hit] += ((r - l)[:, None] * dd)[hit]
                        fl = P[:, 1] < .03; P[fl, 1] = .03
            rec[fi] = {k: x[0].copy() for k, x in st.items()}
        if loop: rec[n - 1] = rec[0]
        for i, (W, X) in enumerate(frames):
            for name, (par, nm, pts) in g.chains.items():
                P = rec[i][name]; prev = W[par] @ g.R[par].T
                for j, b in enumerate(nm): d = P[j + 1] - P[j]; prev = between(prev @ (g.tail[b] - g.head[b]), d) @ prev; W[b] = prev @ g.R[b]; X[b] = P[j]
        return frames

def bake(clip, rig, solver=None):
    s = solver or Solver(rig); n = int(round(clip.dur * FPS)) + 1; ctl = [clip.get(min(i / FPS, clip.dur) if not clip.loop else (i % (n - 1)) / (n - 1) * clip.dur) for i in range(n)]; drop = np.zeros(n); worst = 0; ov = np.zeros(n); arms = 0
    for it in range(6):   # lower the pelvis (smoothly) wherever a planted foot is out of reach
        fr = []; drop = np.minimum(drop, .11); s.leash = it == 5
        for i in range(n): s.over = s.overA = 0; s.drop = drop[i]; fr.append(s.solve(ctl[i])); ov[i] = s.over; arms = max(arms, s.overA)
        if it == 0: worst = ov.max()
        if ov.max() < .002: break
        need = ov * 1.25; ext = lambda a, k: np.concatenate([a[-1 - k:-1], a, a[1:k + 1]]) if clip.loop else np.pad(a, k, 'edge'); mx = np.max([np.roll(ext(need, 3), q)[3:-3] for q in range(-2, 3)], 0); k = np.array([1, 3, 4, 3, 1]) / 12; drop = drop + np.convolve(ext(mx, 2), k, 'valid')
    s.drop = 0; s.leash = False
    ch = Chains(rig); vel = clip.meta.get('velfn'); ch.run(fr, clip.dur, clip.loop, clip.wind, vel, clip.gravity); Q = {}; T = {}
    for b in rig.names:
        p = rig.parent[b]; q = []
        for W, X in fr: m = m2q(W[b]) if p is None else m2q(W[p].T @ W[b]); q.append(m if not q or m @ q[-1] >= 0 else -m)
        Q[b] = np.array(q)
    T['hips'] = np.array([X['hips'] - 0 for W, X in fr]); T['hips'] = (T['hips'] - rig.head['root']) @ rig.R['root']; return dict(name=clip.name, n=n, dur=(n - 1) / FPS, Q=Q, T=T, over=worst, left=ov.max(), drop=drop.max(), arms=arms, frames=fr)

def write_glb(path, rig, clips):
    """nodes with rest TRS + one animation per clip. Rotations as normalised int16, constant tracks collapse to one key"""
    nodes = []; idx = {n: i for i, n in enumerate(rig.names)}
    for n in rig.names: t, q = rig.local(n); d = dict(name=n, translation=[float(x) for x in t], rotation=[float(x) for x in q]); ch = [idx[c] for c in rig.names if rig.parent[c] == n]; ch and d.update(children=ch); nodes.append(d)
    B = bytearray(); views, acc, anims, times = [], [], [], {}
    def put(a, typ, comp, norm=False, mm=False):
        while len(B) % 4: B.append(0)
        o = len(B); B.extend(a.tobytes()); views.append(dict(buffer=0, byteOffset=o, byteLength=a.nbytes)); d = dict(bufferView=len(views) - 1, componentType=comp, count=len(a), type=typ); norm and d.update(normalized=True); mm and d.update(min=[float(a.min())], max=[float(a.max())]); acc.append(d); return len(acc) - 1
    def tm(n):
        if n not in times: times[n] = put((np.arange(n) / FPS).astype(np.float32), 'SCALAR', 5126, mm=True)
        return times[n]
    for c in clips:
        sm, ch = [], []
        for b in rig.names:
            if b not in c['Q']: continue
            q = c['Q'][b]; rest = rig.local(b)[1]; const = np.abs(q - q[0]).max() < 6e-4
            if const and b == 'root': continue
            if const: q = q[:1]
            sm.append(dict(input=tm(len(q)), output=put(np.round(np.clip(q, -1, 1) * 32767).astype(np.int16), 'VEC4', 5122, True), interpolation='LINEAR')); ch.append(dict(sampler=len(sm) - 1, target=dict(node=idx[b], path='rotation')))
        sm.append(dict(input=tm(c['n']), output=put(c['T']['hips'].astype(np.float32), 'VEC3', 5126), interpolation='LINEAR')); ch.append(dict(sampler=len(sm) - 1, target=dict(node=idx['hips'], path='translation'))); anims.append(dict(name=c['name'], samplers=sm, channels=ch))
    js = json.dumps(dict(asset=dict(version='2.0', generator='pq anim.py'), scene=0, scenes=[dict(nodes=[idx['root']])], nodes=nodes, animations=anims, accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(B))]), separators=(',', ':')).encode()
    while len(js) % 4: js += b' '
    while len(B) % 4: B.append(0)
    with open(path, 'wb') as f: f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(B))); f.write(struct.pack('<I4s', len(js), b'JSON')); f.write(js); f.write(struct.pack('<I4s', len(B), b'BIN\0')); f.write(B)
