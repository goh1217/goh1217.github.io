"""Wayfarer: hooded lamplighter. blender.mjs art/scripts/characters/wayfarer.py [-- high]   (high = look-dev render of the sources only)"""
import sys; from pathlib import Path; sys.path.insert(0, str(Path(__file__).resolve().parent))
from garments import *
M.reset(); T0 = time.time(); r = Rig(); arm_ = build_armature(r); H = r.head; LOOK = 'high' in sys.argv; h = .0045
def tick(s): print(f'[{time.time() - T0:6.1f}] {s}', flush=True)
W_ = 'human rig'; base = human(r, h, mass=1.0, hands=('fist', 'relaxed'), head=False, chest=1.02); tick('body')
armL, armR = [[H['upperarm' + S], H['forearm' + S], H['hand' + S], r.tail['hand' + S]] for S in 'LR']; legL, legR = [[H['thigh' + S], H['shin' + S], H['foot' + S]] for S in 'LR']; UA, FA = r.P['ua'], r.P['fa']; TH = np.linalg.norm(legL[1] - legL[0]); SH = np.linalg.norm(legL[2] - legL[1])
def side(P, f): return np.where(P[..., 0] > 0, f(P, 'L'), f(P, 'R'))
def arm_t(P): return np.where(P[..., 0] > 0, limb(P, armL)[0], limb(P, armR)[0])
def arm_d(P): return np.where(P[..., 0] > 0, limb(P, armL)[1], limb(P, armR)[1])
def leg_t(P): return np.where(P[..., 0] > 0, limb(P, legL)[0], limb(P, legR)[0])
is_arm = lambda P: (np.abs(P[..., 0]) - .20 - .35 * np.maximum(1.45 - P[..., 1], 0) * .55)   # >0 outside the torso column

# ---- sources (SDF)
trous = base.like(); trous.disp(lambda P: .010 + (limb_folds(P, legL, TH, 11, .013, .038, .35, .13) if False else np.where(P[..., 0] > 0, limb_folds(P, legL, TH, 11, .013, .036, .35, .13), limb_folds(P, legR, TH, 17, .013, .036, .35, .13)))); trous.inter(lambda P: np.maximum(P[..., 1] - 1.02, .34 - P[..., 1]), .004)
tunic = base.like(); quilt = lambda P: .0045 * np.abs(np.sin(np.arctan2(P[..., 0], P[..., 2] + .02) * 15)) ** .55
def tun(P):
    a = ss(-.01, .05, is_arm(P)); fL = np.where(P[..., 0] > 0, limb_folds(P, armL, UA, 5, .012, .034, .30, .10), limb_folds(P, armR, UA, 8, .012, .034, .30, .10)); return .013 + quilt(P) * (1 - a) + fL * a + .005 * folds(P, (0, 1, 0), .05, .16, 4) * (1 - a) * ss(1.22, 1.06, P[..., 1])
tunic.disp(tun, .035); tunic.inter(lambda P: np.maximum(1.0 - P[..., 1], np.where(is_arm(P) > .02, arm_t(P) - UA - .17, -1)), .004)
glove = base.like(); glove.disp(lambda P: .0022 + .0022 * folds(P, r.R['handL'][:, 1] * v(0, 1, 0) + v(0, 0, 0), .014, .05, 3)); glove.inter(lambda P: np.maximum(UA + FA * .80 - arm_t(P), .28 - np.abs(P[..., 0])), .003)
boots = base.like(); by = .47
def bo(P):
    t = leg_t(P); fl = np.where(P[..., 0] > 0, limb_folds(P, legL, TH + SH - .04, 21, .011, .030, .12, .09), limb_folds(P, legR, TH + SH - .04, 27, .011, .030, .12, .09)); return .012 + fl
boots.disp(bo); boots.inter(lambda P: P[..., 1] - by - .05 * P[..., 2] / .06 * ss(.3, .4, P[..., 1]), .004)
cuffb = base.shell(lambda P: np.abs(P[..., 1] - by + .012 - .05 * P[..., 2] / .06) - .032, .021, .010, .004, .0045); boots.union(cuffb, .004)
for S, x in (('L', 1), ('R', -1)):   # soles and heels
    an, toe = H['foot' + S], r.tail['foot' + S]; sole = Vol((an[0] - .09, -.012, -.12), (an[0] + .09, .07, .27), .0035); sole.add(cone(v(an[0], 0, -.032), v(toe[0] - x * .004, 0, .135), .043, .053), k=.02); sole.inter(lambda P: np.abs(P[..., 1] - .008) - .010, .003); hl = Vol((an[0] - .09, -.012, -.12), (an[0] + .09, .07, .27), .0035); hl.add(cone(v(an[0], 0, -.034), v(an[0], .0, -.020), .040, .040)); hl.inter(lambda P: np.abs(P[..., 1] - .006) - .020, .003); sole.union(hl, .003); globals()['sole' + S] = sole
wraps = base.shell(lambda P: np.maximum(np.abs(leg_t(P) - TH - .17) - .13, P[..., 1] - 1.0), .014, .006, .003) ; wraps = None
bracer = base.shell(lambda P: np.maximum(np.abs(arm_t(P) - UA - FA * .52) - .085, .3 - np.abs(P[..., 0])), .013, .0075, .003, .0042)
def strapfn(P): t = arm_t(P); return np.maximum(np.minimum(np.abs(t - UA - FA * .32), np.abs(t - UA - FA * .72)) - .0085, .3 - np.abs(P[..., 0]))
straps = base.shell(strapfn, .0215, .005, .0015)
knee = base.shell(lambda P: ell(H['shinL'] * v(np.sign(1), 1, 1) + v(0, .012, .05), (.050, .078, .052))[2](np.stack([np.abs(P[..., 0]), P[..., 1], P[..., 2]], -1)), .024, .006, .004, .0036)
tick('suit')
# skirt of the gambeson: flared, split front and back
sk = Vol((-.42, .40, -.36), (.42, 1.10, .40), h)
def skirt(P):
    y = P[..., 1]; t = np.clip((1.05 - y) / .55, 0, 1); a = np.arctan2(P[..., 0], P[..., 2]); rx, rz = .150 + .122 * t ** .85, .114 + .125 * t ** .85; n = noise(np.stack([np.cos(a) * 1.3, y * .8, np.sin(a) * 1.3], -1), 1.6, 5, 3); w = np.sin(a * 11 + 3.5 * n + 1.2 * np.sin(a * 3)) * (.004 + .024 * t) + .012 * n * t; rr = np.sqrt((P[..., 0] / rx) ** 2 + (P[..., 2] / rz) ** 2); d = (rr - 1) * np.minimum(rx, rz) - w; return d * .82
def slit(P): y = P[..., 1]; t = np.clip((1.0 - y) / .5, 0, 1); c = .012 * np.sin(y * 14); return np.where(P[..., 2] > 0, .004 + .040 * t - np.abs(P[..., 0] - .02 - c), .002 + .045 * t - np.abs(P[..., 0] + c))
skf = np.abs(skirt(sk.pts(sk.all()))); sk.d[:] = skf - .0045; bf = tunic.like(); P_ = bf.pts(bf.all()); bf.d = smin(bf.d, np.where(P_[..., 1] < 1.052, skirt(P_), .2).astype(F), .02)
belts = belt(bf, 1.030, .026, .010, .009, (.05, -.05), .003, .0025); b2 = belt(bf, .985, .013, .022, .006, (-.30, -.10), .002); belts.union(b2)
def baldric(P): return np.abs((P - v(0, 1.25, 0)) @ nrm(v(.62, .78, 0)) ) - .019
bald = tunic.shell(lambda P: np.maximum(np.maximum(baldric(P), 1.0 - P[..., 1]), np.abs(P[..., 0]) - .24), .008, .007, .002, .002); belts.union(bald)
P_ = sk.pts(sk.all()); sk.d = smax(smax(smax(sk.d, (hem_curve(P_, .565, .022, 3) - P_[..., 1]).astype(F), .004), (P_[..., 1] - 1.05).astype(F), .003), np.where(P_[..., 1] < .985, slit(P_), -.1).astype(F), .004); del P_
# ---- hood, scarf, mantle
hc = v(0, 1.685, .012); hf = Vol((-.34, 1.22, -.34), (.34, 1.95, .30), .004); hf.add(ell(hc + v(0, .015, -.008), (.122, .142, .148)), ell(hc + v(0, .055, -.075), (.092, .092, .125), rot((1, 0, 0), 24)), cone(hc + v(0, .070, -.10), hc + v(0, .010, -.200), .070, .036), k=.06); hf.add(cone(hc + v(0, -.06, -.02), v(0, 1.47, -.035), .112, .150, ((0, 0, 1), .86)), k=.06); hf.add(cone(v(-.11, 1.455, -.02), v(.11, 1.455, -.02), .085, .085), k=.08)
hf.disp(lambda P: .010 * (folds(P, nrm(v(0, .85, .5)), .055, .20, 31) - .3) * ss(1.80, 1.62, P[..., 1]) + .007 * (folds(P, nrm(v(0, .25, 1)), .06, .16, 33) - .3) * ss(.02, -.08, P[..., 2]) + .004 * noise(P, 9, 7, 2), .03)
def opening(P): q = P - (hc + v(0, -.020, .12)); y = q[..., 1]; e = np.sqrt((q[..., 0] / .080) ** 2 + (np.where(y > 0, y / .118, y / .19)) ** 2); return np.where(P[..., 2] > .0, (e - 1) * .078 + .10 * np.maximum(y - .05, 0) * np.abs(q[..., 0]) / .08, .2)
hood = hf.shell(lambda P: smax(-opening(P) + 0, 1.395 - P[..., 1] + 0 * P[..., 1], .02), -.004, .0075, .003, .0062)
face = Vol((-.13, 1.50, -.14), (.13, 1.86, .16), .0035); skull(face, r); 
sc = Vol((-.24, 1.38, -.22), (.24, 1.72, .26), .0035)
for i, (y, rx, rz, th, tl) in enumerate(((1.500, .108, .112, .036, .10), (1.545, .096, .104, .034, -.06), (1.590, .083, .098, .031, .16), (1.625, .074, .097, .022, .02))):
    a = np.linspace(0, 2 * np.pi, 40, endpoint=False); pts = np.stack([np.sin(a) * rx, y + tl * .12 * np.cos(a) + .008 * np.sin(2 * a + i) + .10 * tl * np.sin(a) * .3, np.cos(a) * rz + .006], 1); sc.add(path(pts, th * (.92 + .16 * np.sin(3 * a + i * 2)), closed=True), k=.012)
sc.disp(lambda P: .0065 * (folds(P, nrm(v(.15, 1, .1)), .017, .13, 41, .5) - .35) + .002 * noise(P, 30, 3, 2), .02)
tick('hood')
mf = Vol((-.50, .98, -.34), (.50, 1.60, .32), .0045); mf.add(cone(v(0, 1.50, -.012), v(0, 1.33, -.015), .098, .185, ((0, 0, 1), .80)), k=.05)
for S, x in (('L', 1), ('R', -1)): a, e = H['upperarm' + S], H['forearm' + S]; mf.add(cone(v(x * .05, 1.485, -.012), a + v(x * .006, .018, 0), .072, .076), cone(a + v(x * .006, .018, 0), a + (e - a) * 1.25 + v(x * .02, 0, 0), .076, .108), k=.075)
mf.add(cone(v(0, 1.34, -.006), v(0, 1.02, -.01), .196, .225, ((0, 0, 1), .86)), k=.06); mf.add(cone(v(.0, 1.38, .050), v(.0, 1.10, .055), .105, .135, ((0, 0, 1), .8)), k=.06)
def mfold(P): a = np.arctan2(P[..., 0], P[..., 2] + .02); n = noise(P, 3.2, 9, 3); t = ss(1.50, 1.18, P[..., 1]); return (.004 + .017 * t) * np.sin(a * 12 + 3.2 * n + np.sin(a * 5)) + .006 * n
mf.disp(mfold, .04)
def mreg(P): a = np.arctan2(P[..., 0], P[..., 2] + .02); hem = 1.235 - .075 * np.cos(a) * 0 - .055 * np.abs(np.sin(a)) + hem_curve(P, 0, .014, 12) + .05 * ss(.25, 0, np.abs(a)); fr = np.where(P[..., 2] > 0, .004 + .28 * np.maximum(1.45 - P[..., 1], 0) - np.abs(P[..., 0]), -.2); return np.maximum(np.maximum(hem - P[..., 1], np.where(P[..., 1] > 1.40, .092 - np.sqrt(P[..., 0] ** 2 + (P[..., 2] * 1.05) ** 2), -.2)), fr)
mantle = mf.shell(mreg, 0., .008, .004, .0052)
clasp = Vol((-.06, 1.38, .02), (.06, 1.50, .24), .002)
tick('mantle')
# pauldron on the left shoulder: three lames
pf = Vol((.08, 1.18, -.18), (.46, 1.62, .18), .0032); pf.fill = .2; a, e = H['upperarmL'], H['forearmL']; u = nrm(e - a); mv = mf.sample; pl = None
form = Vol(pf.lo, pf.lo + pf.h * (pf.n - 1), pf.h); form.add(ell(a + u * .035 + v(.014, .030, 0), (.112, .108, .108)), cone(a + u * .05 + v(.012, .020, 0), a + u * .19 + v(.018, .014, 0), .098, .092), k=.04)
for i, (t0, t1, o_) in enumerate(((-.12, .070, .008), (.055, .118, .003), (.105, .165, -.002))):
    pt = lambda P, t0=t0, t1=t1: np.maximum(np.abs((P - a) @ u - (t0 + t1) / 2) - (t1 - t0) / 2, -.02 - (P - a) @ nrm(np.cross(u, v(0, 0, 1)) * -1 * np.sign(np.cross(u, v(0, 0, 1))[1] * -1)) )
    s_ = form.shell(pt, o_, .0055, .002, .0036); pl = s_ if pl is None else pl.union(s_)
tick('pauldron')

# ---- high meshes and paint
mats = dict(cloak=pmat('w_cloak', 'cloth_heavy', scale=2.6, sat=.2, bump=1.6), tunic=pmat('w_tunic', 'cloth_heavy', scale=3, sat=.3), trous=pmat('w_trous', 'cloth_heavy', scale=3.2, sat=.2), leather=pmat('w_leather', 'leather_worn', scale=1.6, sat=.7, bump=1.3), steel=pmat('w_steel', 'steel_worn', scale=1.6), brass=pmat('w_brass', 'gold_tarnished', scale=2.2), dark=pmat('w_dark', None, color=(.006, .006, .007), rough=1, vcol=False))
hi = {}
def mk(n, vol, mat, fn=None, **k): o = vol.mesh(n, mats[mat], **k); fn and paint(o, fn); not fn and paint(o, lambda P, N: np.ones(len(P))); hi[n] = o; return o
seam = lambda P, w=.004: np.exp(-(np.abs(P[..., 0]) / w) ** 2)
mk('h_trous', trous, 'trous', cloth_paint((.30, .27, .24), 3, dirt_y=(.35, .75)), drop=300)
def tunpaint(P, N): q = 1 - np.abs(np.sin(np.arctan2(P[:, 0], P[:, 2] + .02) * 15)) ** .5; return cloth_paint((.50, .43, .32), 5)(P, N) * (1 - .45 * q * (is_arm(P) < 0))[:, None]
mk('h_tunic', tunic, 'tunic', tunpaint, drop=300); mk('h_skirt', sk, 'tunic', cloth_paint((.44, .37, .275), 6, trim=lambda P, N: (np.clip(ss(.045, .038, P[:, 1] - hem_curve(P, .565, .022, 3)) * ss(.012, .018, P[:, 1] - hem_curve(P, .565, .022, 3)), 0, 1), '#5e3a1e'), dirt_y=(.55, .80)), drop=300)
lth = lambda c, s: cloth_paint(c, s, var=.22)
mk('h_glove', glove, 'leather', lth((.70, .48, .34), 8), drop=200); mk('h_boots', boots, 'leather', cloth_paint((.62, .50, .42), 9, dirt_y=(.0, .22), var=.25), drop=200); [mk('h_sole' + S, globals()['sole' + S], 'leather', lth((.22, .19, .17), 2)) for S in 'LR']
mk('h_bracer', bracer, 'leather', lth((.80, .56, .40), 10), drop=100); mk('h_straps', straps, 'leather', lth((.32, .24, .19), 11), drop=50); mk('h_belts', belts, 'leather', lth((.60, .42, .30), 12), drop=100); mk('h_knee', knee, 'steel', lambda P, N: .62 + .2 * noise(P, 14, 3)[:, None] + np.zeros((1, 3)), drop=50)
cl = '#5b6f7c'; trimhood = lambda P, N: (np.clip(ss(.028, .023, opening(P)) * ss(.008, .012, opening(P)), 0, 1), '#a97836')
mk('h_hood', hood, 'cloak', cloth_paint(lin(cl) * 1.05, 21, trim=trimhood), drop=300); mk('h_face', face, 'dark'); mk('h_scarf', sc, 'cloak', cloth_paint(lin('#a5522f') * 1.15, 22), drop=100)
trimm = lambda P, N: (np.clip(ss(-.046, -.040, mreg(P)) * ss(-.012, -.018, mreg(P)) * (.6 + .4 * np.sign(np.sin(np.arctan2(P[:, 0], P[:, 2]) * 70))) , 0, 1), '#b0803c')
mk('h_mantle', mantle, 'cloak', cloth_paint(lin(cl) * .92, 23, trim=trimm), drop=300); mk('h_pauld', pl, 'steel', lambda P, N: .72 + .25 * noise(P, 11, 5)[:, None] + np.zeros((1, 3)), drop=100)
tick('high meshes')
# cloak: cloth simulation over the clothed body
cf = Vol((-.45, .02, -.45), (.45, 1.56, .35), .012); cf.add(cone(v(0, 1.28, -.025), v(0, .10, -.055), .226, .272, ((0, 0, 1), .84)), k=.02); cf.add(cone(v(-.13, 1.42, -.03), v(.13, 1.42, -.03), .105, .105), k=.10); cf.union(mf.like().inter(lambda P: P[..., 2] - .10) if False else cf, 0); co = cf.mesh('collider', smooth=3); co = K.decimate(co, 5000)
nu, nv = 104, 96; u = np.linspace(-1, 1, nu); w = np.linspace(0, 1, nv); U, V_ = np.meshgrid(u, w); ang = U * 1.62; top = np.stack([np.sin(ang) * .152, 1.487 - .012 * np.cos(ang * 1.2) - .028 * np.abs(U) ** 3, -np.cos(ang) * .122 - .020], -1); ln = 1.20 - .10 * np.abs(U) ** 2; q_ = np.clip(V_ / .10, 0, 1); rx = .152 + .16 * V_ + .11 * q_; rz = .122 + .145 * V_ + .11 * q_; P0 = np.stack([np.sin(ang) * rx, top[..., 1] - ln * V_ * .985, -np.cos(ang) * rz - .025], -1); rp = .026 * np.sin(U * 21 + 1.4 * np.sin(U * 5) + 1.2 * V_) * V_ ** .6; P0[..., 0] += np.sin(ang) * rp; P0[..., 2] -= np.cos(ang) * rp
cloak = grid_mesh('cloaksim', P0); pin = np.arange(nu); simulate(cloak, [co], [(1., pin), (.55, pin + nu)], frames=50, mass=.4, bend=2.5, tension=30, thick=.012); Pc = gverts(cloak).reshape(nv, nu, 3); np.save(TMP / 'cloak.npy', Pc); tick('cloak sim')
bpy.data.objects.remove(cloak); [bpy.data.objects.remove(o) for o in (co,)]
Pc = np.array([Pc[max(0, 0)]] + [Pc[i] for i in range(1, nv)]); hem = 1 - (.010 + .04 * np.clip(noise(np.stack([u * 5, u * 0, u * 0], -1), 1.3, 4, 4, .65), 0, 1) + .07 * (np.abs(noise(np.stack([u * 9, u * 0, u * 0 + 4], -1), 1., 6, 2)) > .55)); keep = (V_[:-1, :-1] < hem[:-1]) & ~((noise(Pc[:-1, :-1], 9, 3, 3) > .72) & (V_[:-1, :-1] > .80))
ck = grid_mesh('h_cloak', Pc, mats['cloak'], keep); drop_loose(ck); ck_low0 = ck.copy(); ck_low0.data = ck.data.copy(); bpy.context.scene.collection.objects.link(ck_low0); ck_low0.name = 'l_cloak'; thicken(ck, .007, 1); hv = np.stack(np.meshgrid(u, w), -1)
def ctrim(P, N): return np.zeros(len(P)), '#000000'
paint(ck, cloth_paint(lin(cl) * .85, 24, dirt_y=(.28, .72), var=.24)); hi['h_cloak'] = ck
thicken(ck_low0, .006, 0); ck_low0 = K.decimate(ck_low0, 3000)
tick('cloak')
# ---- props: buckles, clasp, pouch, flask, lantern, scabbard
hp = {}
def prop(o, mat, tone=1., n=None, seed=1): o.data.materials.clear(); o.data.materials.append(mats[mat]); paint(o, lambda P, N: np.asarray(tone) * (1 + .25 * noise(P, 20, seed))[:, None]); hp[o.name] = (o, n); return o
def ringbox(name, w_, h_, t, d): o = loft(name, [[(x * (w_ / 2 - (t if q else 0)), y * (h_ / 2 - (t if q else 0)), z * d / 2) for x, y in ((1, 1), (-1, 1), (-1, -1), (1, -1))] for q, z in ((0, -1), (0, 1), (1, 1), (1, -1), (0, -1))], cap=False); return bev(o, .0012)
sb = surf(bf, (0.0, 1.030, .3), (0, 0, 1)); put(prop(ringbox('p_buckle', .062, .066, .010, .009), 'brass', 1.1, 160), rot((1, 0, 0), -6), sb + v(0, 0, .026))
sb2 = surf(tunic, (-.02, 1.27, .3), (0, 0, 1)); put(prop(ringbox('p_buckle2', .046, .050, .008, .007), 'brass', 1.0, 120), rot((0, 0, 1), -38) , surf(tunic, (.0 + .03, 1.226, .3), (0, 0, 1)) + v(0, 0, .021))
cla = lathe_y('p_clasp', [(.0, -.004), (.030, -.004), (.031, .0), (.027, .003), (.024, .002), (.021, .005), (.012, .010), (.006, .012), (.0, .0125)][1:-1], seg=24); put(prop(cla, 'brass', 1.15, 260), rot((1, 0, 0), 78), v(0, 1.452, .122))
pv = Vol((-.05, -.07, -.04), (.05, .05, .05), .0025); pv.add(rbox((0, -.01, 0), (.042, .046, .024), .014), k=.0); pv.disp(lambda P: .004 * noise(P, 22, 3, 3)); fl_ = pv.shell(lambda P: np.maximum(-.004 + (P[..., 1] * -1 - .012), -P[..., 2] - .03), .003, .005, .002, .0022); pv.union(fl_); po = pv.mesh('p_pouch'); q_ = surf(tunic, (.12, .985, .3), nrm(v(.4, 0, 1))); put(prop(po, 'leather', (.62, .46, .34), 420), rot((0, 1, 0), 38), surf(bf, (.128, .975, .3), nrm(v(.35, 0, 1))) + v(.010, -.012, .030))
fk = lathe_y('p_flask', [(.004, -.062), (.022, -.062), (.031, -.054), (.034, -.030), (.031, -.004), (.018, .016), (.0095, .026), (.0095, .040), (.013, .041), (.013, .050), (.004, .052)], seg=20); put(prop(fk, 'leather', (.42, .52, .40), 260), rot((0, 0, 1), 8), (surf(bf, (-.085, .935, .3), nrm(v(-.3, 0, 1))) + v(-.008, 0, .036))); hp['p_flask'][0].data.materials[0] = pmat('w_glaze', 'leather_worn', scale=3, sat=.2, rough=.35, bump=.3)
fk2 = lathe_y('p_flaskband', [(.0355, -.026), (.0355, -.016), (.033, -.016), (.033, -.026)], seg=20); put(prop(fk2, 'brass', 1., 80), rot((0, 0, 1), 8), (surf(bf, (-.085, .935, .3), nrm(v(-.3, 0, 1))) + v(-.008, 0, .036)))
# scabbard on the left hip, tilted back
Rs = frame(nrm(v(.10, -.80, -.58)), v(1, 0, .1)); ss0 = v(.195, .985, .055)
def scab(P): return P
sec = lambda y, a_, b_: [(np.cos(t) * a_, y, np.sin(t) * b_) for t in np.linspace(0, 2 * np.pi, 14, endpoint=False)]
put(prop(loft('p_scab', [sec(y, a_, b_) for y, a_, b_ in ((0, .013, .033), (.02, .013, .033), (.45, .0115, .029), (.78, .010, .024), (.86, .006, .012), (.875, .002, .004))]), 'leather', (.34, .27, .24), 300), Rs, ss0)
for i, (y, l_, a_, b_) in enumerate(((-.005, .05, .0155, .0365), (.22, .022, .0145, .0335), (.76, .125, .0125, .0265))):
    c_ = [sec(y, a_ * .9, b_ * .95), sec(y + .003, a_, b_), sec(y + l_ - .003, a_ * (1 if i < 2 else .55), b_ * (1 if i < 2 else .5)), sec(y + l_, a_ * (.9 if i < 2 else .3), b_ * (.95 if i < 2 else .25))]; put(prop(loft(f'p_scabm{i}', c_), 'brass', .9, 120), Rs, ss0)
def tubeg(name, pts, rad, seg=6): o = K.tube(name, [tuple(g2b(np.asarray(p, float))) for p in pts], rad, None, seg, smooth=60); return o
put(prop(tubeg('p_frog', [ss0 + Rs @ v(0, .015, .035), ss0 + Rs @ v(-.02, -.03, .02), v(.172, 1.03, .03)], .007), 'leather', (.4, .3, .24), 60))
# lantern (own bone): brass cage, glass, flame
Lh = H['lantern']; LR = np.eye(3); lc = Lh + v(-.012, -.175, .012); B1 = .040
def lan(o, tone=1., n=None, m='brass'): return put(prop(o, m, tone, n), None, lc)
lan(lathe_y('p_lbase', [(.002, -.072), (.044, -.072), (.048, -.068), (.048, -.060), (.043, -.056), (.043, -.050), (.036, -.046), (.002, -.046)], seg=12), 1., 200)
lan(lathe_y('p_ltop', [(.002, .046), (.040, .046), (.049, .050), (.049, .056), (.036, .066), (.026, .082), (.024, .090), (.028, .092), (.026, .098), (.010, .106), (.006, .112), (.002, .112)], seg=12), 1., 260)
for i in range(4): t = np.pi / 4 + i * np.pi / 2; lan(tubeg(f'p_lpost{i}', [(np.cos(t) * B1, -.05, np.sin(t) * B1), (np.cos(t) * (B1 + .004), 0, np.sin(t) * (B1 + .004)), (np.cos(t) * B1, .05, np.sin(t) * B1)], .0036, 6), 1., 24)
a_ = np.linspace(0, np.pi, 12); lan(tubeg('p_lring', np.stack([np.cos(a_) * .034, .100 + np.sin(a_) * .050, a_ * 0], 1), .0032, 6), 1., 90); put(prop(tubeg('p_lhang', [Lh + v(.03, .03, -.01), Lh + v(0, .0, 0), lc + v(0, .150, 0)], .0045, 6), 'leather', (.4, .3, .25), 50))
glass = lathe_y('glow', [(.002, -.046), (.030, -.046), (.0335, -.03), (.0335, .03), (.030, .046), (.002, .046)], seg=12); put(glass, None, lc); gm = bpy.data.materials.new('w_glow'); gm.use_nodes = True; gb = B.principled(gm)[0]; gb.inputs['Base Color'].default_value = (.9, .45, .12, 1); gb.inputs['Emission Color'].default_value = (1, .50, .14, 1); gb.inputs['Emission Strength'].default_value = 6; gb.inputs['Roughness'].default_value = .3; glass.data.materials.append(gm)
tick('props')
# ---- sword (socket space)
sw = {}
def spart(o, mat, tone, n): o.data.materials.clear(); o.data.materials.append(mats[mat]); paint(o, lambda P, N: np.asarray(tone) * (1 + .25 * noise(P, 16, 4))[:, None]); sw[o.name] = (o, n); return o
spart(blade('s_blade', .90, .050, .0105, y0=.085, notch=.004, seed=3), 'steel', 1.05, 420)
g_ = [(y, a__, b__) for y, a__, b__ in ((-.105, .0135, .0135), (-.09, .0125, .0135), (-.02, .0135, .0155), (.05, .0125, .0145), (.066, .0145, .017))]; spart(loft('s_grip', [[(np.cos(t) * a__ * (1 + .06 * np.sin(y * 260 + t)), y, np.sin(t) * b__ * (1 + .06 * np.sin(y * 260 + t))) for t in np.linspace(0, 2 * np.pi, 12, endpoint=False)] for y, a__, b__ in [(y, np.interp(y, [q[0] for q in g_], [q[1] for q in g_]), np.interp(y, [q[0] for q in g_], [q[2] for q in g_])) for y in np.linspace(-.105, .066, 30)]]), 'leather', (.36, .26, .22), 220)
gz = np.linspace(-1, 1, 15); spart(bev(loft('s_guard', [[(sx * (.010 + .004 * abs(q) ** 3), .076 + sy * (.0085 + .003 * abs(q) ** 4) + .020 * abs(q) ** 2.2, q * .105) for sx, sy in ((1, 1), (-1, 1), (-1, -1), (1, -1))] for q in gz]), .002), 'brass', .95, 240)
spart(put(lathe_y('s_pommel', [(.004, -.024), (.017, -.021), (.0235, -.010), (.0245, .0), (.0235, .010), (.014, .019), (.012, .026)], seg=14), None, v(0, -.128, 0)), 'brass', .95, 180)
tick('sword')
for o in list(bpy.data.objects):
    if o.name.startswith('l_'): o.hide_render = True
if LOOK:
    for o, _ in sw.values(): pass
    Rw = r.R['weaponR']; [put(o, Rw, H['weaponR']) for o, _ in sw.values()]
    studio(env=.45); shots(TMP / 'way_high.jpg', turn(.95, 4.4, 4, 25) + [((.45, 1.75, 1.35), (0, 1.52, 0)), ((.6, 1.0, 1.4), (0, 1.0, 0)), ((-1.1, .9, .9), (-.15, .85, 0))], (400, 720)); tick('render'); sys.exit(0)

# ---- low meshes
suit = tunic.like(); [suit.union(o) for o in (trous, glove, boots, belts, bracer, straps, knee)]; lows = []
def L(vol_or, n, name, highs, cage=None, **k):
    o = vol_or.mesh(name, smooth=2, **k) if isinstance(vol_or, Vol) else vol_or; o = K.decimate(o, n) if tris(o) > n else o; o.name = name; o.data.materials.clear(); K.shade(o, 180); lows.append((o, [hi[q] if isinstance(q, str) else q for q in highs])); cage and o.__setitem__('cage', cage); return o
# the hands and boots need density: decimate body regions separately through a weight group
so = suit.mesh('l_suit', smooth=2, drop=500); Pg = gverts(so); wg = so.vertex_groups.new(name='keep'); inten = np.where(np.abs(Pg[:, 0]) > .44, .45, np.where((Pg[:, 1] > 1.22) & (np.abs(Pg[:, 0]) < .22), 1., .8)); [wg.add([int(i) for i in np.nonzero(inten == q)[0]], float(q), 'REPLACE') for q in np.unique(inten) if q > 0]
md = so.modifiers.new('d', 'DECIMATE'); md.ratio = 9200 / tris(so); md.use_collapse_triangulate = True; md.vertex_group = 'keep'; md.vertex_group_factor = 1.; B.apply_modifiers(so); so.vertex_groups.clear(); L(so, 99999, 'l_suit', ['h_tunic', 'h_trous', 'h_glove', 'h_boots', 'h_belts', 'h_bracer', 'h_straps', 'h_knee'])
[L(globals()['sole' + S], 150, 'l_sole' + S, ['h_sole' + S]) for S in 'LR']; L(sk, 2300, 'l_skirt', ['h_skirt'], drop=300); L(hood, 1900, 'l_hood', ['h_hood'], drop=300); L(face, 300, 'l_face', ['h_face']); L(sc, 800, 'l_scarf', ['h_scarf'], drop=100); L(mantle, 2200, 'l_mantle', ['h_mantle'], drop=300); L(pl, 900, 'l_pauld', ['h_pauld'], drop=100); L(ck_low0, 99999, 'l_cloak', ['h_cloak'], cage=.02)
for n, (o, k) in hp.items(): lo = o.copy(); lo.data = o.data.copy(); bpy.context.scene.collection.objects.link(lo); L(lo, k or 100, 'l_' + n, [o], cage=.006)
for n, (o, k) in sw.items(): lo = o.copy(); lo.data = o.data.copy(); bpy.context.scene.collection.objects.link(lo); L(lo, k, 'l_' + n, [o], cage=.005); [put(q, None, (3, 0, 0)) for q in (lo, o)]
print('tris', {o.name: tris(o) for o, _ in lows}, sum(tris(o) for o, _ in lows)); tick('lows')
# ---- skin
bones = [b for b in r.names if not b.startswith(('root', 'weapon', 'cloak', 'robe', 'lantern'))]; px = proxy_weights(base, r, arm_, [b for b in bones if b not in ('neck', 'head')]); body = lambda P: transfer(px, P); tick('proxy')
def clothed(top_fn, chains, parent=None):
    def f(P): W, tp = chain_weights(P, r, chains, top_fn, parent); return W + tp[:, None] * body(P)
    return f
def head_w(P): W = np.zeros((len(P), len(r.names)), F); t = ss(1.44, 1.60, P[:, 1]); n = np.clip(1 - np.abs(P[:, 1] - 1.54) / .07, 0, 1) * .5; W[:, r.names.index('head')] = t * (1 - n); W[:, r.names.index('neck')] = n; b = (1 - t) * (1 - n); return W + body(P) * b[:, None]
def mantle_w(P): W = body(P); k = ss(1.50, 1.20, P[:, 1]) * ss(.30, .12, np.abs(P[:, 0])); c = r.names.index('chest'); W *= (1 - .55 * k)[:, None]; W[:, c] += .55 * k; k2 = ss(1.43, 1.50, P[:, 1]) * .9; W *= (1 - k2)[:, None]; W[:, c] += k2; return W
skins = {'l_suit': body, 'l_soleL': rigid(r, 'footL'), 'l_soleR': rigid(r, 'footR'), 'l_skirt': clothed(lambda P: ss(.93, 1.03, P[:, 1]), ['robe_F', 'robe_B', 'robe_L', 'robe_R']), 'l_hood': head_w, 'l_face': rigid(r, 'head'), 'l_scarf': head_w, 'l_mantle': mantle_w, 'l_cloak': clothed(lambda P: ss(1.30, 1.46, P[:, 1]), ['cloak_C', 'cloak_L', 'cloak_R']), 'l_pauld': blendw((lambda P: .55 + 0 * P[:, 0], rigid(r, 'upperarmL')), (lambda P: .45 + 0 * P[:, 0], rigid(r, 'shoulderL')))}
for n in hp: skins['l_' + n] = rigid(r, 'lantern' if n.startswith('p_l') else 'chest' if n in ('p_clasp', 'p_buckle2') else 'hips')
def suit_w(P):   # legs of the suit must not follow the skirt; belts stay with the hips
    W = body(P); k = np.clip(1 - np.abs(P[:, 1] - 1.02) / .05, 0, 1) * (np.abs(P[:, 0]) < .24); H_ = np.zeros_like(W); H_[:, r.names.index('hips')] = .6; H_[:, r.names.index('spine')] = .4; return W * (1 - k)[:, None] + H_ * k[:, None]
skins['l_suit'] = suit_w
finish('wayfarer', lows, r, skins, dict(sword=('weaponR', [o.name for o, _ in lows if o.name.startswith('l_s_')], 3)), [(glass, 'lantern', 'lantern_glow')], wear=.55, grime=.38, lift=1.28); tick('done')
