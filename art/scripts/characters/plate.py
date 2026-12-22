"""Plate armour on any humanoid body: every piece is an offset shell cut by a region, with rolled rims, engraved borders and dents."""
from garments import *
def axis_t(P, a, b): d = b - a; L = np.linalg.norm(d); return (P - a) @ (d / L) / L
def grooves(reg, at=(.011, .0155), w=.0014, depth=.0016):
    return lambda P: -depth * sum(np.exp(-((reg(P) + a) / w) ** 2) for a in at)
def dents(P, seed, amt=.004): return -amt * ss(.35, .75, noise(P, 7., seed, 2)) - .0012 * noise(P, 22, seed + 1, 2)
class Plate:
    def __init__(s, c, base, off=.014, th=.0065, rim=.0052, eng=True, seed=0): s.c, s.b, s.o, s.th, s.rim, s.eng, s.seed, s.regs, s.vol = c, base, off, th, rim, eng, seed, [], None; s.H = c.rig.head; s.r = c.rig
    def add(s, reg, form=None, off=None, rim=None, extra=None, th=None, k=.002, merge=True):
        f = form or s.b; g = grooves(reg) if s.eng else (lambda P: 0 * P[..., 0]); o = f.shell(reg, s.o if off is None else off, th or s.th, k, s.rim if rim is None else rim, offn=lambda P: g(P) + dents(P, s.seed) + (extra(P) if extra else 0)); s.regs.append((reg, f, s.o if off is None else off))
        if merge: s.vol = o if s.vol is None else s.vol.union(o) if (o.n == s.vol.n).all() else big_union(s.vol, o)
        return o
    def limb_plates(s, upper=True, spike=0., arms=True, legs=True, flute=.0):
        H, r = s.H, s.r; UA, FA = r.P['ua'], r.P['fa']
        for S, x in (('L', 1), ('R', -1)):
            sd = lambda P, x=x: -x * P[..., 0]
            if arms:
                a, e, w = H['upperarm' + S], H['forearm' + S], H['hand' + S]; fr = r.R['forearm' + S][:, 2]
                t1 = lambda P, a=a, e=e: (P - a) @ nrm(e - a); t2 = lambda P, e=e, w=w: (P - e) @ nrm(w - e)
                if upper: s.add(lambda P: np.maximum.reduce([np.abs(t1(P) - UA * .60) - UA * .22, sd(P) + .16, t2(P) + .012]))
                s.add(lambda P: np.maximum.reduce([np.abs(t2(P) - FA * .54) - FA * .33, sd(P) + .2]), extra=(lambda P: flute * np.abs(np.sin(np.arctan2((P - e) @ fr, (P - e) @ np.cross(nrm(w - e), fr)) * 5))) if flute else None)
                s.add(lambda P, w=w, e=e: np.maximum(np.abs(t2(P) - FA * .90) - .026, sd(P) + .2), off=s.o + .010 , extra=lambda P: .18 * np.maximum(t2(P) * -1 + FA * .90, 0) * 1.)       # gauntlet cuff flare
                el = Vol(e - .10, e + .10, .0035); el.add(ell(e - fr * .006, (.056, .062, .060)), k=.02); back = -fr; s.add(lambda P, e=e: np.maximum((P - e) @ fr - .012, .0 * P[..., 0] - 1), el, .004); 
                fan = ell(e + nrm(np.cross(nrm(e - a), fr)) * x * .058 + fr * .004, (.013, .042, .040), frame(nrm(e - a), fr)[:, [0, 1, 2]]); fv = Vol(e - .13, e + .13, .0035); fv.add(fan); s.vol = big_union(s.vol, fv)
                h0 = H['hand' + S]; hd = r.R['hand' + S][:, 1]; bk = -r.palm[S]; s.add(lambda P, h0=h0, hd=hd, bk=bk: np.maximum.reduce([np.abs((P - h0) @ hd - .040) - .036, -(P - h0) @ bk + .004, sd(P) + .3]), off=.006, th=.005, rim=.003)
            if legs:
                h, kn, an, toe = H['thigh' + S], H['shin' + S], H['foot' + S], r.tail['foot' + S]; my = lambda P, x=x: -x * P[..., 0]
                s.add(lambda P: np.maximum.reduce([np.abs(P[..., 1] - .68) - .125, my(P) - .0, -.035 - P[..., 2] - .5 * np.maximum(x * P[..., 0] - .10, 0)])); s.add(lambda P: np.maximum(np.abs(P[..., 1] - .285) - .150 - .02 * ss(.0, .06, P[..., 2]), my(P)), extra=lambda P, kn=kn: .010 * np.exp(-((P[..., 0] - kn[0]) / .012) ** 2) * (P[..., 2] > 0))
                kv = Vol(kn - .12, kn + .12, .0035); kv.add(ell(kn + v(0, .0, .008), (.062, .070, .066)), k=.02); kv.add(cone(kn + v(0, .035, .066), kn + v(0, -.035, .066), .008, .008), k=.03); s.add(lambda P, kn=kn: .012 - (P[..., 2] - kn[2]), kv, .005)
                for dy in (.062, -.062): s.add(lambda P, kn=kn, dy=dy: np.maximum(np.abs(P[..., 1] - kn[1] - dy) - .020, .004 - (P[..., 2] - kn[2])), kv, .001)
                fv = Vol((an[0] - .10, -.01, -.14), (an[0] + .10, .20, .30), .0035); fv.add(ell(v(an[0], .045, an[2] - .015), (.046, .052, .052)), cone(v(an[0], .070, an[2] + .01), v(toe[0], .032, an[2] + .13), .048, .036), ell(v(toe[0], .030, an[2] + .175), (.046, .030, .062)), k=.03); fv.inter(lambda P: .004 - P[..., 1], .004)
                for i in range(5): z = an[2] + .045 + i * .036; s.add(lambda P, z=z: np.maximum(np.abs(P[..., 2] - z + .22 * (P[..., 1] - .05)) - .021, .012 - P[..., 1]), fv, .010 - i * .0012, rim=.003, th=.005)
                s.add(lambda P: np.maximum(P[..., 2] - an[2] - .040, .010 - P[..., 1]) + 0 * P[..., 0] + .0 + np.maximum(P[..., 1] - .13, 0), fv, .008); s.foot = fv
        return s
def big_union(a, b):
    """merge a small local volume into a large one by resampling"""
    sl = a.box(b.lo, b.lo + b.h * (b.n - 1), 0); P = a.pts(sl); d = b.sample(P.reshape(-1, 3)).reshape(P.shape[:-1]); a.d[sl] = np.minimum(a.d[sl], d.astype(F)); return a
def lames(c, form, axis_o, axis_d, spans, extra_reg, th=.006, rim=.0042, seed=0, off0=.0, step=.0035, eng=True):
    """overlapping bands along an axis"""
    out = None
    for i, (a, b) in enumerate(spans):
        reg = lambda P, a=a, b=b: np.maximum(np.abs((P - axis_o) @ axis_d - (a + b) / 2) - (b - a) / 2, extra_reg(P)); g = grooves(reg) if eng else (lambda P: 0 * P[..., 0]); s = form.shell(reg, off0 + step * (len(spans) - i), th, .002, rim, offn=lambda P: g(P) + dents(P, seed + i)); out = s if out is None else out.union(s)
    return out
def sharp(c, p=3.): return lambda P: (lambda W: W / np.maximum(W.sum(1, keepdims=True), 1e-9))(c.body(P) ** p)
def two_tone(panel, trim, regs, width=.0095, seed=3, soot=.4, var=.22, wearc=None, wear_amt=0.):
    """panel colour inside a plate, trim colour along its rim; regs from Plate.regs or [(reg,..)]"""
    def f(P, N):
        k = np.zeros(len(P)); 
        for g, *_ in regs: q = g(P); k = np.maximum(k, ss(-width - .0015, -width + .0015, q) * (q < .014))
        n = noise(P, 8, seed, 4); m = noise(P, 30, seed + 2, 3); c = np.asarray(panel) * (1 - k[:, None]) + np.asarray(trim) * k[:, None]; c = c * (1 + var * n + .1 * m)[:, None]
        if wearc is not None: w = (ss(.10, .5, n + .5 * m) * wear_amt)[:, None]; c = c * (1 - w) + np.asarray(wearc) * w
        s = (soot * ss(.7, .05, P[:, 1] + .15 * n) + .5 * soot * ss(.1, .6, -n))[:, None]; return np.maximum(c * (1 - .7 * s), .003)
    return f
