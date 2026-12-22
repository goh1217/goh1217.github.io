"""The Tithe King, 2.6 m: gilded ruined plate, crown grown into the helm, coin-chain cape, greatsword. Authored at 1.80 m, exported at scale 1.44"""
import sys; from pathlib import Path; sys.path.insert(0, str(Path(__file__).resolve().parent))
from plate import *
M.reset(); r = Rig(); c = Char('tithe_king', r); H = r.head; h = .0045; LOOK = 'high' in sys.argv; rng = np.random.default_rng(5)
base = human(r, h, mass=1.32, hands=('fist', 'relaxed'), head=False, chest=1.10); arm = c.weights(base); c.tick('body')
c.mats.update(gilt=pmat('tk_gilt', 'steel_worn', scale=1.5, sat=.2, bump=1.4, gain=1.15), gold=pmat('tk_gold', 'gold_tarnished', scale=2.0, bump=1.2), cloth=pmat('tk_cloth', 'cloth_heavy', scale=2.4, sat=.2, bump=1.5), mail=pmat('tk_mail', 'steel_worn', scale=3, sat=.3), leather=pmat('tk_leather', 'leather_worn', scale=1.8, sat=.5), blade=pmat('tk_blade', 'steel_worn', scale=1.4, bump=1.5))
GOLD, IRON, SOOT = v(1.05, .66, .24), v(.30, .27, .25), v(.10, .085, .08)
def gilt(regs, seed=3, worn=.55): return two_tone(GOLD * .80, GOLD * 1.12, regs, .010, seed, .45, wearc=IRON, wear_amt=worn)
# under-layer: mail hauberk
mail = base.like(); mp = lambda P: .0032 * (np.sin(P[..., 1] * 2 * np.pi / .0135 + np.pi * (np.floor(np.arctan2(P[..., 0], P[..., 2]) * 14 / np.pi) % 2)) * np.abs(np.sin(np.arctan2(P[..., 0], P[..., 2] + .01) * 14)) ** .6)
mail.disp(lambda P: .008 + mp(P) * (np.abs(P[..., 0]) < .26) + .003 * noise(P, 60, 3, 2)); c.high('mail', mail, 'mail', metal((.23, .205, .19), 4, .35), drop=300)
pl = Plate(c, base, off=.018, th=.007, rim=.0058, seed=4).limb_plates(flute=.004); foot = pl.foot; c.high('limbs', pl.vol, 'gilt', gilt(pl.regs, 5), drop=120); c.tick('limbs')
# cuirass: broad, fluted, keel
fm = Vol((-.34, .90, -.30), (.34, 1.60, .32), .0036); fm.add(ell((0, 1.335, 0), (.198, .165, .168)), ell((0, 1.41, -.010), (.185, .10, .140)), cone(v(0, 1.22, .0), v(0, 1.05, .0), .160, .166, ((0, 0, 1), .82)), k=.05); fm.add(cone(v(0, 1.44, .100), v(0, 1.16, .162), .030, .018), k=.05)
fm.disp(lambda P: .0045 * np.maximum(np.cos(np.arctan2(P[..., 0], P[..., 2]) * 22), -.2) * ss(1.36, 1.26, P[..., 1]) * ss(1.09, 1.14, P[..., 1]) - .016 * np.exp(-((P - v(.095, 1.33, .14)) ** 2).sum(-1) / .0016), .03)
def cu(P): x, y, z = P[..., 0], P[..., 1], P[..., 2]; return np.maximum.reduce([1.065 - y, .108 - np.sqrt(x ** 2 + ((y - 1.515) * .95) ** 2), .088 - np.sqrt((y - 1.405) ** 2 + (z + .01) ** 2) - .5 * np.maximum(.20 - np.abs(x), 0), .040 + .03 * noise(P, 19, 7, 3) - np.sqrt(((P - v(-.13, 1.18, .11)) ** 2).sum(-1))])
gC = grooves(cu); cui = fm.shell(cu, .004, .0065, .002, .0058, offn=lambda P: gC(P) + dents(P, 7))
def gor(P): y = P[..., 1]; return np.maximum(np.abs(y - 1.505 - .04 * (P[..., 2] < 0)) - .042, -.5)
gf = Vol((-.20, 1.40, -.20), (.20, 1.64, .20), .0036); gf.add(cone(v(0, 1.42, -.006), v(0, 1.60, .0), .142, .108)); gg = gf.shell(gor, .0, .006, .002, .0055); 
cui2 = [(cu,)]; c.high('cuirass', cui, 'gilt', gilt(cui2, 8, .7), drop=200); c.high('gorget', gg, 'gilt', gilt([(gor,)], 9))
# great seal on the breast: a coin with radiating rays
seal = lathe_y('seal', [(.002, .004), (.018, .004), (.020, .007), (.026, .007), (.028, .003), (.046, .003), (.050, .008), (.056, .008), (.059, .002), (.059, -.004), (.002, -.004)], seg=36); put(seal, frame(v(0, .16, 1), v(0, 1, 0)), v(0, 1.355, .200)); c.both('seal', seal, 'gold', 1.15, 300, 'chest')
# faulds and tassets
ff = Vol((-.36, .60, -.33), (.36, 1.12, .35), .004); ff.add(cone(v(0, 1.10, .0), v(0, .74, -.005), .168, .262, ((0, 0, 1), .86)), k=.01); up = v(0, 1, 0)
fspans = [(1.02, 1.085), (.965, 1.035), (.905, .980)]; fa = lames(c, ff, v(0, 0, 0), up, fspans, lambda P: P[..., 0] * 0 - 1, off0=-.004, seed=11); fregs = [((lambda P, a=a, b=b: np.abs(P[..., 1] - (a + b) / 2) - (b - a) / 2),) for a, b in fspans]
def tas(P, sg): a = np.arctan2(P[..., 0], P[..., 2]) - sg * .62; w = .42; y = P[..., 1]; return np.maximum(np.maximum(np.abs(a) * .24 - w * .24, y - .93), .69 + .10 * (np.abs(a) / w) ** 2 + .02 * noise(P, 20, 3, 2) - y)
def tasb(P, sg): a = np.arctan2(P[..., 0], P[..., 2]) - sg * 1.75; w = .46; y = P[..., 1]; return np.maximum(np.maximum(np.abs(a) * .25 - w * .25, y - .93), .72 + .08 * (np.abs(a) / w) ** 2 + .03 * noise(P, 16, 5, 2) - y)
ts = None
for g in (lambda P: tas(P, 1), lambda P: tas(P, -1), lambda P: tasb(P, 1), lambda P: tasb(P, -1)):
    gg_ = grooves(g); s_ = ff.shell(g, -.012, .006, .002, .0052, offn=lambda P: gg_(P) + dents(P, 21) + .006 * np.exp(-(((np.arctan2(P[..., 0], P[..., 2]) % 1.13) - .56) / .05) ** 2)); ts = s_ if ts is None else ts.union(s_); fregs.append((g,))
c.high('faulds', fa, 'gilt', gilt(fregs[:3], 12)); c.high('tassets', ts, 'gilt', gilt(fregs[3:], 13), drop=200); c.tick('cuirass')
# pauldrons: huge left, broken right
pv = {}
for S, x, sz in (('L', 1, 1.18), ('R', -1, 1.0)):
    a, e = H['upperarm' + S], H['forearm' + S]; u = nrm(e - a); lo = np.minimum(a, a + u * .25) - .20; hi = np.maximum(a, a + u * .25) + .20; pf = Vol(lo, hi, .0038); pf.add(ell(a + u * .015 + v(x * .012, .036, 0), v(.118, .112, .128) * sz), cone(a + u * .05 + v(x * .012, .012, 0), a + u * .24 + v(x * .012, .004, 0), .104 * sz, .086 * sz), k=.05); up_ = nrm(v(x * .75, .55, 0)); ex = lambda P, a=a, up_=up_: -.020 - (P - a) @ up_; bite = (lambda P, a=a, u=u: .060 + .03 * noise(P, 18, 5, 3) - np.sqrt(((P - (a + u * .02 + v(-.06, .10, .06))) ** 2).sum(-1))) if S == 'R' else (lambda P: P[..., 0] * 0 - 1)
    spans = [(-.16 * sz, .060), (.045, .115), (.100, .165), (.150, .215)]; reg = [((lambda P, p0=p0, p1=p1, a=a, u=u, ex=ex, bite=bite: np.maximum.reduce([np.abs((P - a) @ u - (p0 + p1) / 2) - (p1 - p0) / 2, ex(P), bite(P)])),) for p0, p1 in spans]; p_ = lames(c, pf, a, u, spans, lambda P, ex=ex, bite=bite: np.maximum(ex(P), bite(P)), th=.0065, rim=.0056, off0=.002, step=.0045, seed=30 + (x > 0))
    nk = v(x * .10, 1.50, 0); hg = pf.shell(lambda P, x=x: np.maximum(np.abs(x * P[..., 0] - .128 * (1 if S == 'L' else 1.05)) - .006, 1.44 - P[..., 1]), .030, .064, .003, 0.); hg.disp(lambda P: .003 * noise(P, 12, 4, 2)); p_.union(hg, .004) if S == 'L' else None
    c.high('pauldron' + S, p_, 'gilt', gilt(reg, 14 + (x > 0), .6), drop=300); pv[S] = p_
# coins nailed on the big pauldron
a, e = H['upperarmL'], H['forearmL']; u = nrm(e - a); cp, cn = [], []
for i in range(9): t_ = -1.15 + i * .29; d = nrm(u * .42 + nrm(v(.75, .55, 0)) * np.cos(t_) * 1.0 + v(0, 0, 1) * np.sin(t_)); p = surf(pv['L'], a + d * .26, d); cp.append(p + d * .001); cn.append(d)
cs = scatter_discs('coinsL', cp, cn, [u] * 9, .0195, .0045); c.both('coinsL', cs, 'gold', 1.2, 9 * 30, 'upperarmL'); c.tick('pauldrons')
# helm: smooth mask with slits, crown of broken spires fused to it
hc = v(0, 1.700, .006); hf = Vol((-.21, 1.50, -.22), (.21, 1.98, .23), .0032); hf.add(ell(hc + v(0, .012, -.006), (.112, .135, .140)), k=.0); hf.add(cone(hc + v(0, -.02, .03), hc + v(0, -.125, .040), .098, .066), k=.05); hf.add(cone(hc + v(0, .06, .128), hc + v(0, -.10, .118), .010, .016), k=.03)
for x in (1, -1): hf.add(ell(hc + v(x * .046, -.028, .112), (.024, .020, .02)), k=.025); hf.add(cone(hc + v(x * .012, .040, .138), hc + v(x * .072, .052, .100), .010, .008), k=.014)
hf.disp(lambda P: dents(P, 40, .003))
helm = hf.shell(lambda P: np.maximum(hc[1] - .150 - P[..., 1] - .3 * np.maximum(-P[..., 2] - .02, 0), -1), .0, .006, .002, .005)
def eslit(P): q = np.abs((P - hc) * v(1, 1, 1)); x = np.abs(P[..., 0]); y = P[..., 1] - hc[1]; return np.maximum(np.abs(y - .014 - .16 * (x - .04)) - .0085 * ss(.075, .05, x) - .001, np.maximum(np.abs(x - .044) - .028, .05 - P[..., 2]))
def tears(P): x = np.abs(P[..., 0]); y = P[..., 1] - hc[1]; return np.maximum(np.minimum.reduce([np.maximum(np.abs(x - a_) - .0028, np.abs(y + .070 + .2 * a_) - l_) for a_, l_ in ((.012, .030), (.027, .036), (.042, .032), (.057, .022))]), .04 - P[..., 2])
Ph = helm.pts(helm.all()); helm.d = smax(smax(helm.d, -eslit(Ph).astype(F), .002), -tears(Ph).astype(F), .002)
crown = Vol((-.23, 1.70, -.24), (.23, 2.12, .25), .0032); band = hf.shell(lambda P: np.maximum(np.abs(P[..., 1] - hc[1] - .066 - .10 * -P[..., 2]) - .019, -1), .012, .012, .003, .006); crown = Vol((-.23, 1.70, -.24), (.23, 2.12, .25), .0032); big_union(crown, band); regB = lambda P: np.abs(P[..., 1] - hc[1] - .066 + .10 * P[..., 2]) - .019
hts = [.20, .115, .165, .06, .15, .185, .05, .17, .105, .15, .075, .16, .115]
for i, ht in enumerate(hts):
    t_ = i / 13 * 2 * np.pi; d = v(np.sin(t_), 0, np.cos(t_)); b = hc + d * v(.124, 0, .150) + v(0, .072 - .10 * d[2] * .15, 0); tip = b + v(0, ht, 0) + d * (.020 + .12 * ht) + v(rng.normal() * .012, 0, rng.normal() * .010); mid = (b + tip) / 2 + d * .012; tg = nrm(np.cross(d, v(0, 1, 0))); crown.add(cone(b - v(0, .01, 0), mid, .0125, .0095, (d, .55)), k=.012); crown.add(cone(mid, tip, .0095, .0016 if ht > .1 else .006, (d, .55)), k=.004); crown.add(ell(b + v(0, .012, 0) + d * .006, (.012, .012, .012)), k=.004)
crown.disp(lambda P: .0014 * noise(P, 35, 6, 3)); c.high('helm', helm, 'gilt', gilt([(lambda P: hc[1] - .150 - P[..., 1],), (lambda P: eslit(P) - .011,)], 17, .45)); c.high('crown', crown, 'gold', lambda P, N: 1.15 * (1 + .25 * noise(P, 16, 2))[:, None] * np.ones((1, 3)))
eyes(c, [hc + v(.044, .014, .108), hc + v(-.044, .014, .108)], .010, (1., .42, .08), 10.)
dk = Vol(hf.lo, hf.lo + hf.h * (hf.n - 1), .005); dk.add(ell(hc + v(0, .0, -.004), (.094, .118, .118)), cone(hc, hc - v(0, .16, .0), .080, .085), k=.03); c.mats['dark'] = pmat('tk_dark', None, color=(.006, .005, .005), rough=1, vcol=False); c.high('inner', dk, 'dark'); c.low('inner', dk, 260, ['inner'], 'head'); c.tick('helm')
# loincloth panels, torn crimson and gold
crim = cloth_paint((.34, .035, .030), 11, var=.4, trim=lambda P, N: (np.clip(ss(.105, .111, np.abs(P[:, 0])) * ss(.128, .122, np.abs(P[:, 0])), 0, 1), '#b07a26'), dirt_y=(.30, .75)); zf = lambda s: (lambda x, y: s * (.162 + .085 * np.clip((1.0 - y) / .5, 0, 1)) * np.sqrt(np.clip(1 - (np.asarray(x) / .36) ** 2, .1, 1)))
strip(c, 'panelF', 'cloth', crim, 1.02, .27, .25, .27, zf(1), 'robe_F', 3, 4, .018, .32, 760); strip(c, 'panelB', 'cloth', crim, 1.02, .24, .30, .36, zf(-1), 'robe_B', 5, 4, .020, .35, 760)
# coin-chain cape
cf = Vol((-.52, .02, -.52), (.52, 1.64, .40), .012); cf.add(cone(v(0, 1.32, -.030), v(0, .06, -.075), .262, .335, ((0, 0, 1), .84)), k=.02); cf.add(cone(v(-.20, 1.44, -.03), v(.20, 1.44, -.03), .135, .135), k=.10)
Pc, uu, ww = cloak_sim('cape', cf, y0=1.535, ln=1.42, half=1.50, r0=(.185, .150), r1=(.40, .36), zc=-.035, grow=.16, ripple=.022, waves=15, frames=46, bend=6, nu=96, nv=100); keep = tattered(Pc, uu, ww, 9, .07, .09, .60, .55)
cape = cloak_parts(c, 'cape', Pc, keep, 'cloth', cloth_paint((.20, .028, .028), 24, dirt_y=(.15, .75), var=.35), 2600, lambda P: ss(1.34, 1.50, P[:, 1]), th=.008); c.tick('cape')
dP = np.cross(np.gradient(Pc, axis=1), np.gradient(Pc, axis=0)); dP /= np.maximum(np.linalg.norm(dP, axis=-1, keepdims=True), 1e-9); mid = Pc.mean((0, 1)); sg = np.sign(((Pc - v(0, 0, .3)) * dP).sum(-1).mean()); dP *= sg; pts, ns, us = [], [], []
arc = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(Pc, axis=0), axis=-1).mean(1))])
for row, yv in enumerate(np.arange(.07, arc[-1] - .03, .036)):
    j = int(np.searchsorted(arc, yv)); j = min(j, len(arc) - 1); L_ = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(Pc[j], axis=0), axis=-1))]); xs = np.arange(.02 + .017 * (row % 2), L_[-1] - .02, .034)
    for q in xs:
        i = min(int(np.searchsorted(L_, q)), len(L_) - 1); jj, ii = min(j, keep.shape[0] - 1), min(i, keep.shape[1] - 1)
        if not keep[jj, ii] or rng.random() < .05 + .42 * (yv / arc[-1]) ** 2 or noise((Pc[j, i] * v(1, 1, 1))[None], 6, 3, 2)[0] > .42: continue
        n = dP[j, i]; pts.append(Pc[j, i] + n * .0065); ns.append(nrm(n + v(0, .22, 0) + rng.normal(size=3) * .10)); us.append(v(0, 1, 0))
coins = scatter_discs('coins', pts, ns, us, .0170, .0035, 12, rng); c.high('coins', coins, 'gold', lambda P, N: 1.15 * (1 + .5 * noise(P, 26, 8, 2))[:, None] * v(1, .95, .85)[None]); print('coins', len(pts)); [(o.__setitem__('cage', .026), hs.append(c.hi['coins'])) for o, hs in c.lows if o.name == 'l_cape']
# hanging coin strands: real geometry at the shoulders and belt
sp_, sn, su, bw_ = [], [], [], []
def strand(p0, n, L, k): [(sp_.append(p0 + v(0, -.024 - i * .031, 0) + n * (.004 * i ** .5)), sn.append(nrm(n + v(rng.normal() * .12, .15, rng.normal() * .12))), su.append(v(0, 1, 0))) for i in range(int(L / .031))]
for x in (-.15, -.115, -.08, .08, .115, .15): strand(v(x, .975, zf(1)(x, .97) + .040), v(x * 1.2, 0, 1), rng.uniform(.10, .26), 0)
hang = scatter_discs('strands', sp_, sn, su, .0165, .004, 10, rng); c.both('strands', hang, 'gold', 1.2, len(sp_) * 22, c.cloth(['robe_F'], lambda P: P[:, 1] * 0), .006)
bl = belt(ff, 1.075, .017, .022, .010, (0, 0), .003, .003); c.high('belt', bl, 'gold', .95); c.low('belt', bl, 360, ['belt'], 'hips'); c.tick('coins')
# lows
suit = mail.like(); suit.union(pl.vol); [big_union(suit, Vol(f.lo, f.lo + f.h * (f.n - 1), f.h)) for f in ()]; body_low(c, suit, 8600, ['mail', 'limbs'], sharp(c, 2.6), hand=.6, x_hand=.46)
c.low('cuirass', cui, 1500, ['cuirass'], blendw((lambda P: ss(1.10, 1.24, P[:, 1]), rigid(r, 'chest')), (lambda P: 1 - ss(1.10, 1.24, P[:, 1]), rigid(r, 'spine'))), drop=200); c.low('gorget', gg, 420, ['gorget'], 'chest'); c.low('faulds', fa, 760, ['faulds'], 'hips')
thw = lambda P: sum(rigid(r, b)(P) * m[:, None] for b, m in (('hips', 1 - .55 * ss(.93, .72, P[:, 1])), ('thighL', .55 * ss(.93, .72, P[:, 1]) * ss(-.02, .02, P[:, 0])), ('thighR', .55 * ss(.93, .72, P[:, 1]) * ss(.02, -.02, P[:, 0])))); c.low('tassets', ts, 1150, ['tassets'], thw, drop=200)
for S in 'LR': c.low('pauldron' + S, pv[S], 1500 if S == 'L' else 1150, ['pauldron' + S], blendw((lambda P: .55 + 0 * P[:, 0], rigid(r, 'upperarm' + S)), (lambda P: .45 + 0 * P[:, 0], rigid(r, 'shoulder' + S))), drop=300)
c.low('helm', helm, 1500, ['helm'], 'head'); c.low('crown', crown, 1500, ['crown'], 'head')
# greatsword: scales-of-tribute guard, chipped gilded blade
b1 = blade('g_blade', 1.22, .098, .017, y0=.13, fuller=.72, tip=.17, taper=.80, notch=.012, seed=8, n=44); rg = lambda P: np.abs(P[:, 2]) - .021
def bpaint(P, N): n = noise(P, 9, 3, 4); k = (np.abs(P[:, 2]) < .022) * ss(1.05, .95, P[:, 1]) * ss(-.25, .15, n + .15); c_ = v(.60, .57, .55) * (1 + .3 * n)[:, None]; hot = ss(.25, .6, noise(P, 14, 9, 3))[:, None]; c_ = c_ * (1 - .6 * hot) + v(.16, .10, .08) * .6 * hot; return c_ * (1 - k[:, None]) + GOLD * 1.05 * k[:, None]
gz = np.linspace(-1, 1, 21); gd = bev(loft('g_guard', [[(sx * (.016 + .006 * abs(q) ** 2), .115 + sy * (.014 + .006 * abs(q) ** 3) - .050 * abs(q) ** 2.4 + .012 * np.cos(q * 9), q * .180) for sx, sy in ((1, 1), (-1, 1), (-1, -1), (1, -1))] for q in gz]), .003)
gc = scatter_discs('g_coin', [v(0, .115, 0) + v(s_ * .022, 0, 0) for s_ in (1, -1)] + [v(s_ * .012, .058, z) for s_ in (1, -1) for z in (.172, -.172)], [v(s_, 0, 0) for s_ in (1, -1)] + [v(s_, 0, 0) for s_ in (1, -1) for z in (0, 1)], [v(0, 1, 0)] * 6, .034, .008, 20)
gr = loft('g_grip', [[(np.cos(t) * .0165 * (1 + .07 * np.sin(y * 230 + t)), y, np.sin(t) * .0185 * (1 + .07 * np.sin(y * 230 + t))) for t in np.linspace(0, 2 * np.pi, 12, endpoint=False)] for y in np.linspace(-.32, .105, 60)]); pm = put(lathe_y('g_pommel', [(.004, -.045), (.022, -.040), (.034, -.022), (.036, 0), (.030, .018), (.018, .030), (.018, .040)], seg=16), None, v(0, -.350, 0))
c.socket('greatsword', 'weaponR', [(b1, 'blade', bpaint, 620), (gd, 'gold', 1.1, 380), (gc, 'gold', 1.2, 300), (gr, 'leather', (.30, .16, .14), 200), (pm, 'gold', 1.1, 220)], 3.)
c.tick('sword')
if LOOK: c.look(turn(1.0, 4.8, 4, 20, .1) + [((.5, 1.85, 1.35), (0, 1.62, 0)), ((.7, 1.1, 1.6), (0, 1.05, 0)), ((-.9, 1.3, -1.6), (0, 1.15, 0))]); sys.exit(0)
c.finish(scale=1.44, wear=.6, grime=.5, lift=1.12)
