"""Anatomical human body as SDF, driven by the rig joints. mass 1 = athletic, gaunt 0..1 = starved (ribs, hollow belly, knobbly joints)."""
from sculpt import *
def lerp(a, b, t): return np.asarray(a, float) * (1 - t) + np.asarray(b, float) * t
def hand(vol, rig, S, curl=(20, 30, 25), spread=5., thumb=(35, 25), scale=1., k=.008, gaunt=0., claw=0., per=None):
    """five modelled fingers. curl = bend per joint in degrees (flex towards the palm). per = optional extra curl per finger"""
    x = 1 if S == 'L' else -1; W = rig.head['hand' + S]; R = rig.R['hand' + S]; L = np.linalg.norm(rig.tail['hand' + S] - W); h = R[:, 1]; th = R[:, 2]; palm = rig.palm[S]; u = L / .18; r = u * scale * (1 - .18 * gaunt)
    p = lambda a, b, c: W + h * a * u + th * b * u + palm * c * u   # along, thumbwards, palmwards
    vol.add(cone(p(-.02, 0, 0), p(.03, .002, 0), .0265 * r, .029 * r, (palm, .74)), cone(p(.025, .013, .0), p(.080, .020, -.001), .022 * r, .0185 * r, (palm, .72)), cone(p(.025, -.012, 0), p(.074, -.022, 0), .021 * r, .017 * r, (palm, .72)), cone(p(.03, .0, 0), p(.078, 0, -.002), .024 * r, .019 * r, (palm, .68)), k=.014)
    vol.add(cone(p(.018, .020, .008), p(.052, .032, .010), .0165 * r, .012 * r), cone(p(.02, -.02, .007), p(.058, -.026, .006), .013 * r, .011 * r), k=.012)
    for i, (b, a0, ln, rr) in enumerate(((.0285, .080, 1.0, 1.0), (.0095, .084, 1.1, 1.04), (-.0095, .081, 1.02, .98), (-.027, .074, .82, .86))):
        o = p(a0, b, -.002); sp = (1.5 - i) * spread; d = rot(palm, sp * x * 1.0) @ h; ax = nrm(np.cross(d, palm)); pt = o; rad = .0088 * r * rr; seg = [.043, .027, .022]; ang = 0; ex = per[i] if per else 0
        for j, (l, c) in enumerate(zip(seg, curl)):
            ang += c + ex; dd = rot(ax, ang) @ d; q = pt + dd * l * ln * u; r1 = rad * (.93 if j < 2 else .74 - .35 * claw); vol.add(cone(pt, q, rad, r1), k=k if j == 0 else .003); vol.add(ell(pt - palm * .0015, np.ones(3) * rad * (1.12 + .12 * gaunt)), k=.004); pt = q; rad = r1 * .97
        if claw: vol.add(cone(pt, pt + (rot(ax, ang + 12) @ d) * .03 * claw * u, rad * .9, .0012), k=.002)
    o = p(.022, .026, .008); d = nrm(h * .62 + th * .72 + palm * .28); q = o + d * .036 * u; vol.add(cone(o, q, .0128 * r, .0102 * r), k=.010); ax = nrm(np.cross(d, nrm(palm * .8 - th * .5))); d2 = rot(ax, thumb[0]) @ d; q2 = q + d2 * .031 * u; vol.add(cone(q, q2, .0102 * r, .0094 * r), k=.004); d3 = rot(ax, thumb[0] + thumb[1]) @ d; vol.add(cone(q2, q2 + d3 * .024 * u, .0094 * r, .0068 * r), k=.003)
    return vol
def fist(vol, rig, S, scale=1., k=.006, bar=.0165):
    """hand closed around the weapon socket axis; bar = handle radius"""
    W = rig.head['hand' + S]; Rw = rig.R['weapon' + S]; G = rig.head['weapon' + S]; bl, ed = Rw[:, 1], Rw[:, 2]; palm = rig.palm[S]; h = rig.R['hand' + S][:, 1]; u = np.linalg.norm(rig.tail['hand' + S] - W) / .18 * scale; pn = nrm(palm - bl * (palm @ bl)); fd = nrm(np.cross(pn, bl)); fd = fd if fd @ h > 0 else -fd
    p = lambda ang, rad, along: G + bl * along * u + rad * u * (np.cos(ang * D2R) * -pn + np.sin(ang * D2R) * fd)   # ang 0 = back of the hand, 90 = away from the wrist, 180 = palm side
    vol.add(cone(W - h * .02, W + h * .03 * u, .0265 * u, .029 * u, (palm, .76)), cone(W + h * .02 * u, p(30, bar / u + .014, .012), .024 * u, .019 * u), cone(W + h * .02 * u, p(30, bar / u + .014, -.022), .023 * u, .018 * u), k=.014)
    for i, (al, rr) in enumerate(((.030, 1.02), (.0105, 1.06), (-.009, 1.0), (-.0275, .9))):
        rad = .0094 * u * rr; R = bar / u + .0085 * rr; pts = [p(a, R + .004 * (a < 60), al) for a in (22, 58, 100, 140, 185, 232)]; vol.add(path(pts, [rad * 1.14, rad * 1.12, rad, rad * 1.03, rad * .95, rad * .78]), k=k * .5); vol.add(ell(pts[1], np.ones(3) * rad * 1.22), k=.004)
    t0 = W + h * .028 * u + bl * .018 * u + palm * .006 * u; pts = [t0, p(-60, bar / u + .016, .040), p(-120, bar / u + .011, .040), p(-172, bar / u + .009, .030), p(-205, bar / u + .0095, .014)]; vol.add(path(pts, [.015 * u, .0125 * u, .0112 * u, .0102 * u, .0082 * u]), k=.007); return vol

def torso(vol, rig, mass=1., gaunt=0., k=.03, chest=1.):
    P = rig.P; H = rig.head; q = P['top'] / 1.8; m = (.88 + .12 * mass) * (1 - .10 * gaunt) * q; hy, sy, cy, ny = P['hips'], P['spine'], P['chest'], P['neck']; sh = P['shy']; T = ny - cy; e = lambda c, r, R=None: ell(c, np.asarray(r) * v(m, q, m), R)
    vol.add(e((0, hy + .005 * q, -.005), (.150, .098, .105)), e((0, sy + .03 * q, .0), (.124 - .012 * gaunt, .10, .088 - .016 * gaunt)), k=k)                       # pelvis, waist
    vol.add(cone(v(0, sy, 0), v(0, cy, -.006), .110 * m * (1 - .12 * gaunt), .118 * m, ((0, 0, 1), .78)), k=k)
    vol.add(e((0, cy + T * .42, -.010), (.148 * chest, T * .60 / q, .112 * chest)), e((0, cy + T * .75, -.022), (.132 * chest, T * .34 / q, .092 * chest)), k=k)                 # rib cage
    for x in (1, -1):
        s = v(x, 1, 1); a = H['upperarmL'] * v(x, 1, 1); t = H['thighL'] * s
        if gaunt < .8: vol.add(ell(v(x * .068 * m, cy + T * .60, .068 * m), v(.076, .055, .034) * m * (1 - .4 * gaunt), rot((0, 0, 1), x * 14)), k=.02)                                     # pecs
        vol.add(cone(v(x * .03, ny + .035 * q, -.030), a + v(-x * .02, .030 * q, -.012), .038 * m, .030 * m), k=.03)            # trapezius
        vol.add(cone(v(x * .105 * m, cy + T * .10, -.045 * m), a + v(-x * .040, -.035 * q, -.012), .045 * m, .040 * m), k=.03)       # lats
        vol.add(ell(v(x * .070 * m, cy + T * .55, -.092 * m), v(.055, .085, .028) * m, rot((0, 0, 1), -x * 12)), k=.02)              # shoulder blades
        vol.add(cone(v(x * .016, sh + .008, .045 * m), a + v(-x * .025, .022, .012), .0105 * q, .0095 * q), k=.012 if gaunt > .3 else .02)      # clavicle
        vol.add(ell(v(x * .062 * m, hy - .055 * q, -.058 * m), v(.072, .082, .066) * m * (1 - .35 * gaunt)), k=.03)                # glutes
        vol.add(ell(v(x * .098 * m, hy + .050 * q, .038 * m), v(.022, .034, .026) * m), k=.02)                                 # iliac crest
    if gaunt < .5:
        for i in range(3):
            for x in (1, -1): vol.add(ell(v(x * .030 * m, cy + (.03 - i * .055) * q, (.088 - .006 * i) * m), v(.029, .025, .016) * m), k=.012)
    return vol
def ribs(P, rig, amt=.007, n=9):
    """displacement for exposed ribs, spine and sunken belly"""
    p = rig.P; q = p['top'] / 1.8; cy, ny = p['chest'], p['neck']; x, y, z = P[..., 0], P[..., 1], P[..., 2]; ang = np.arctan2(np.abs(x), z); yy = y + .055 * q * np.cos(ang) * (z > -.3) + .02 * np.abs(x) / .15; t = (yy - (cy - .02 * q)) / ((ny - cy) * .98); m = ss(-.02, .1, t) * (1 - ss(.72, .95, t)) * ss(.018, .05, np.abs(x)); r = (.5 + .5 * np.cos(t * n * 2 * np.pi)) ** 1.6 - .45
    sp = ss(.016, .004, np.abs(x)) * (z < -.02) * (.5 + .5 * np.cos(y / (.034 * q) * 2 * np.pi)) * .006; belly = -.022 * ss(cy - .02 * q, cy - .07 * q, y) * ss(p['hips'] - .02, p['hips'] + .06 * q, y) * (z > 0) * ss(.11, .04, np.abs(x)); return amt * r * m + sp * ss(p['hips'], p['hips'] + .1, y) + belly
def arm(vol, rig, S, mass=1., gaunt=0., k=.018):
    H, x = rig.head, 1 if S == 'L' else -1; a, e, w = H['upperarm' + S], H['forearm' + S], H['hand' + S]; Rz = rig.R['upperarm' + S][:, 2]; u, f = nrm(e - a), nrm(w - e); o = nrm(np.cross(u, Rz)) ; o = o if o[0] * x > 0 else -o; q = rig.P['top'] / 1.8; L = np.linalg.norm(e - a) / .285; m = mass * (1 - .38 * gaunt) * q; j = q * (1 - .12 * gaunt)
    vol.add(cone(a, e, .040 * m, .031 * m), ell(a + u * .035 * L + o * .014 * m, v(.056, .078 * L, .055) * m, frame(u, Rz)[:, [0, 1, 2]]), k=.025)                    # deltoid
    vol.add(ell(lerp(a, e, .56) + Rz * .016 * m, v(.032, .095 * L, .031) * m, frame(u, Rz)), ell(lerp(a, e, .48) - Rz * .017 * m + o * .006, v(.034, .105 * L, .030) * m, frame(u, Rz)), k=k)   # biceps, triceps
    vol.add(cone(e, w, .031 * m, .0225 * j), ell(lerp(e, w, .26) + o * .012 * m + Rz * .008 * m, v(.031, .092 * L, .033) * m, frame(f, Rz)), ell(lerp(e, w, .30) - o * .011 * m, v(.029, .098 * L, .031) * m, frame(f, Rz)), k=k)
    vol.add(ell(e - Rz * .016 * j, v(.017, .020, .017) * j), ell(e + o * .022 * j, v(.013, .016, .015) * j), ell(w - o * .0 + Rz * -.018 * j, np.ones(3) * .011 * j), k=.012); return vol
def leg(vol, rig, S, mass=1., gaunt=0., k=.022, foot=True):
    H, x = rig.head, 1 if S == 'L' else -1; h, kn, an, toe = H['thigh' + S], H['shin' + S], H['foot' + S], rig.tail['foot' + S]; q = rig.P['top'] / 1.8; F_ = v(0, 0, 1); O = v(x, 0, 0); L = np.linalg.norm(kn - h) / .43; m = mass * (1 - .40 * gaunt) * q; j = q * (1 - .10 * gaunt); R1 = frame(kn - h, F_); R2 = frame(an - kn, F_)
    vol.add(cone(h + v(0, .02, 0), kn, .074 * m, .044 * m), ell(lerp(h, kn, .42) + F_ * .022 * m + O * .008, v(.058, .185 * L, .052) * m, R1), ell(lerp(h, kn, .48) - F_ * .024 * m, v(.055, .180 * L, .048) * m, R1), ell(lerp(h, kn, .25) - O * .022 * m, v(.045, .12 * L, .055) * m, R1), k=k)
    vol.add(ell(lerp(h, kn, .80) + F_ * .020 * m - O * .024 * m, v(.024, .055 * L, .026) * m, R1), ell(lerp(h, kn, .76) + F_ * .020 * m + O * .024 * m, v(.024, .065 * L, .026) * m, R1), k=.014)       # vasti
    vol.add(cone(kn, an, .040 * m, .0275 * j), ell(lerp(kn, an, .27) - F_ * .024 * m - O * .012 * m, v(.034, .110 * L, .036) * m, R2), ell(lerp(kn, an, .25) - F_ * .022 * m + O * .014 * m, v(.032, .098 * L, .034) * m, R2), k=.016)     # gastrocnemius
    vol.add(cone(lerp(kn, an, .08) + F_ * .022 * j, lerp(kn, an, .85) + F_ * .012 * j, .016 * j, .012 * j), ell(kn + F_ * .026 * j, v(.027, .032, .020) * j), k=.014)           # shin bone, kneecap
    vol.add(cone(lerp(kn, an, .72) - F_ * .022 * j, an - F_ * .030 * j - v(0, .02, 0), .010 * j, .011 * j), ell(an + O * .024 * j, np.ones(3) * .015 * j), ell(an - O * .024 * j + v(0, .006, 0), np.ones(3) * .015 * j), k=.012)
    if foot: feet(vol, rig, S, j)
    return vol
def feet(vol, rig, S, j=1., toes=False):
    H, x = rig.head, 1 if S == 'L' else -1; an, toe = H['foot' + S], rig.tail['foot' + S]; F_ = v(0, 0, 1); L = np.linalg.norm((toe - an) * v(1, 0, 1)) / .19; O = v(x, 0, 0)
    vol.add(ell(v(an[0], .040 * j, an[2] - .022), v(.032, .040, .040) * j), cone(an + v(0, -.012, .012), v(toe[0], .030, an[2] + .13 * L), .034 * j, .024 * j), cone(v(an[0], .024, an[2]), v(toe[0] + x * .012, .022, an[2] + .125 * L), .026 * j, .022 * j), cone(v(an[0], .026, an[2]), v(toe[0] - x * .018, .024, an[2] + .135 * L), .026 * j, .024 * j), k=.022)
    if toes:
        for i in range(5): t = i / 4; b = v(toe[0] - x * .030 + x * .060 * t, .020 * j, an[2] + (.140 - .030 * t * t) * L); r = (.0135 - .005 * ss(0, .3, t)) * j; vol.add(cone(b, b + v(x * .003, .006, .024 * (1 - .3 * t)), r, r), cone(b + v(x * .003, .006, .024 * (1 - .3 * t)), b + v(x * .004, -.007, .045 * (1 - .35 * t)), r, r * .8), k=.004)
    else: vol.add(ell(v(toe[0], .024 * j, an[2] + .160 * L), v(.042, .022, .036) * j), k=.02)
    vol.inter(lambda P: -P[..., 1], .004) if False else None; return vol
def skull(vol, rig, gaunt=0., neck=True, s=1.):
    """neck and head without a face: brow, nose bridge, cheekbones, jaw only as shading"""
    P = rig.P; q = P['top'] / 1.8 * s; H = rig.head; c = v(0, P['head'] + (P['top'] - P['head']) * .56, .012 * q); 
    if neck:
        vol.add(cone(H['neck'] + v(0, -.03, -.006), v(0, P['head'] + .03 * q, .0), .058 * q * (1 - .22 * gaunt), .050 * q * (1 - .2 * gaunt)), k=.03)
        for x in (1, -1): vol.add(cone(v(x * .012, P['shy'] + .012, .040), v(x * .052 * q, P['head'] + .055 * q, -.012), .011 * q, .013 * q), k=.012)
    vol.add(ell(c + v(0, .022, -.012) * q, v(.076, .092, .097) * q), ell(c + v(0, -.045, .024) * q, v(.058, .070, .066) * q), k=.03); vol.add(ell(c + v(0, -.092, .046) * q, v(.030, .022, .030) * q), k=.02)
    for x in (1, -1):
        vol.add(ell(c + v(x * .046, -.022, .056) * q, v(.022, .014, .020) * q), k=.014); vol.add(cone(c + v(x * .052, -.075, .0) * q, c + v(x * .020, -.098, .050) * q, .013 * q, .012 * q), k=.014); vol.add(cone(c + v(x * .012, .018, .083) * q, c + v(x * .046, .018, .066) * q, .011 * q, .010 * q), k=.010)
        vol.add(ell(c + v(x * .031, -.004, .080) * q, v(.018, .013, .016) * q), k=.010, op='s'); 
        if gaunt > .3: vol.add(ell(c + v(x * .056, -.058, .050) * q, v(.018, .028, .024) * q), k=.02, op='s'); vol.add(ell(c + v(x * .080, .012, .030) * q, v(.012, .030, .032) * q), k=.02, op='s')
    vol.add(cone(c + v(0, .010, .088) * q, c + v(0, -.036, .104) * q, .0085 * q, .0125 * q), k=.010); return vol
def human(rig, h=.005, mass=1., gaunt=0., hands=('fist', 'relaxed'), feet_=True, head=True, chest=1., lo=None, hi=None, toes=False, handkw={}):
    w = 1.05 * max(abs(rig.tail['handL'][0]) + .06, .5); t = rig.P['top']; V = Vol(lo or (-w, -.02, -.30 * t / 1.8), hi or (w, t + .06, .36 * t / 1.8), h); torso(V, rig, mass, gaunt, chest=chest)
    for S in 'LR': leg(V, rig, S, mass, gaunt, foot=feet_ and not toes); toes and feet(V, rig, S, 1 - .1 * gaunt, True); arm(V, rig, S, mass, gaunt)
    if head: skull(V, rig, gaunt)
    for S, st in zip('RL', hands):
        if st == 'fist': fist(V, rig, S)
        elif st == 'relaxed': hand(V, rig, S, (18, 28, 20), 4., per=(-8, 0, 6, 12), gaunt=gaunt, **handkw)
        elif st == 'claw': hand(V, rig, S, (12, 30, 26), 9., gaunt=gaunt, **handkw)
    return V
