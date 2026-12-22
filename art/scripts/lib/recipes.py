"""The art direction of every tileable material. Each recipe(T) returns h (metres), col (sRGB), rough, metal, and options.
v is up (gravity = -v). Register with @mat(name, tile_metres)."""
import numpy as np
from .texsynth import *
R = {}
def mat(name, metres, **o):
    def d(f): R[name] = (f, metres, o); return f
    return d
def out(h, col, rough, metal=0., **k): return dict(h=h, col=col, rough=rough, metal=metal, **k)

def _cracks(T, freq, width, seed, warp=.03, u=None, v=None):
    """0..1 mask, 1 in the crack centre. width in metres"""
    wu, wv = T.warp(freq * 2, warp / freq * 3, seed, 4); du, dv = wu - T.u, wv - T.v
    u = T.u if u is None else u; v = T.v if v is None else v
    w = T.worley(freq, seed=seed, u=u + du, v=v + dv); d = w['edge'] / freq * T.m
    return 1 - sat(d / width), w
def _pits(T, freq, seed, density=.4, r=.3):
    w = T.worley(freq, seed=seed, edges=False); return step(r, r * .3, w['f1'] / (.4 + w['id'])) * (w['id'] < density)
def _tilt(b, amt): return (b['lx'] * (b['id'] - .5) + b['ly'] * (b['id2'] - .5)) * amt

@mat('stone_blocks', 2.0)
def stone_blocks(T):
    u, v = T.warp(5, .006, 3, 4); b = T.blocks(5, (3, 4), 11, .22, .5, u, v)
    n24, n10, n4 = T.fbm(24, 4, 1), T.fbm(9, 5, 2), T.fbm(3, 5, 5); fine = T.spectral(60, 600, .9)
    chip = step(.6, .72, n10) * .022 + step(.55, .8, T.fbm(20, 3, 8, ridged=True)) * .006
    d = smin(b['dx'], b['dy'], .045) - .004 - .007 * n24 - chip
    face = bevel(d, .028 + .02 * b['id2'])
    chis = T.strokes(900, .035, .0016, 4, angle=.95, spread=.22); pits = _pits(T, 46, 6, .35) + .6 * _pits(T, 90, 7, .3)
    erode = T.fbm(7, 6, 21, gain=.6); scal = T.worley(9, seed=4, edges=False, u=u, v=v)['f1']
    surf = _tilt(b, .012) + (erode - .5) * .02 + scal * .006 - chis * .0016 * step(.35, .6, n4) - pits * .0035 + fine * .00035
    cr, _ = _cracks(T, 3, .004, 31, .05, u + b['id'], v + b['id2']); cr = cr * (b['id'] > .72)
    hs = .03 * face + surf * face - cr * .008
    mort = .004 + .006 * T.fbm(40, 4, 12) + .004 * _pits(T, 60, 13, .5) - .012 * step(.55, .7, T.fbm(6, 4, 14)) + fine * .0004
    m = step(-.0015, .0015, hs - mort); h = np.maximum(hs, mort)
    c = ramp(b['id'], [(0, '#6d6a64'), (.3, '#7f7a70'), (.55, '#8b8273'), (.8, '#75736f'), (1, '#94897a')])
    c = mix(c, '#a39680', step(.5, .8, erode) * .45); c = mix(c, '#57534e', step(.52, .25, erode) * .55)
    c = mix(c, '#7c6148', step(.55, .8, T.fbm(5, 5, 40)) * .35)
    c = overlay(c, sat(.5 + fine * .11), .5); c = mix(c, '#45413c', sat(pits * .6 + chis * .25))
    edge = sat(T.curvature(h, .012)); c = mix(c, '#b8ad9b', edge * .38 * m)
    soot = T.drip(step(.55, .8, T.fbm(6, 5, 60)), .22); soot = sat(soot * 2.2) * (.5 + .5 * n10); c = mix(c, '#2f2d2b', soot * .5)
    lich = step(.63, .7, T.fbm(8, 6, 71, gain=.62)) * m; c = mix(c, '#8c8f72', lich * .5)
    mc = overlay(mix('#8d8371', '#5d564b', T.fbm(12, 4, 15)), sat(.5 + fine * .12), .5); mc = mix(mc, '#37332d', step(.012, -.004, mort) * .75)
    c = mix(mc, c, m)
    return out(h, c, sat(.86 - .12 * edge - .06 * soot + .06 * (1 - m) + fine * .02), ao_k=1.7)

@mat('flagstone', 2.4)
def flagstone(T):
    u, v = T.warp(4, .006, 3, 4); b = T.blocks(3, (2, 3), 5, .2, .35, u, v)
    split = b['id2'] > .52; hh = b['h'] / 4
    lx2 = b['lx']; dspl = np.abs(b['lx'] - (b['id'] - .5) * .5) * b['w'] / 2; side = (b['lx'] > (b['id'] - .5) * .5)
    dx = np.where(split, np.minimum(b['dx'], dspl), b['dx']); sid = (b['id'] + np.where(split & side, .37, 0) + b['id2'] * .21) % 1
    n20, n8 = T.fbm(20, 4, 1), T.fbm(8, 5, 2); fine = T.spectral(80, 700, .9); wear = T.fbm(3, 5, 9)
    d = smin(dx, b['dy'], .03) - .003 - .006 * n20 - .02 * step(.62, .74, n8)
    cu, cv = u + np.floor(sid * 97) * .137, v + np.floor(sid * 61) * .191
    cr, w = _cracks(T, 4, .0045, 31, .06, cu, cv); has = sid > .48; cr = cr * has; shard = np.where(has, w['id'] - .5, 0)
    cr2, _ = _cracks(T, 11, .0022, 37, .06, cu, cv); cr2 = cr2 * has * step(.5, .62, T.fbm(5, 4, 33))
    chipc = step(.012, 0, w['edge'] / 4 * T.m - .006 * T.fbm(40, 3, 4)) * has * step(.5, .6, n8)
    surf = (sid - .5) * .009 + (lx2 * (sid - .5) + b['ly'] * (b['id'] - .5)) * .008 + shard * .006 + shard * w['dx'] * .012
    surf += (T.fbm(9, 6, 21, gain=.58) - .5) * .009 * (1.4 - wear) - _pits(T, 60, 6, .3) * .002 + fine * .00022 - T.strokes(300, .05, .0007, 4) * .0007
    hs = .02 * bevel(d, .02) + surf - cr * .012 - cr2 * .004 - chipc * .006
    dirt = .003 + .006 * T.fbm(30, 4, 12) + fine * .0005 - .004 * step(.5, .3, n8)
    m = step(-.0012, .0012, hs - dirt); h = np.maximum(hs, dirt)
    c = ramp(sid, [(0, '#494847'), (.25, '#5f5a52'), (.5, '#51555a'), (.75, '#6b6254'), (1, '#433f3b')])
    e = T.fbm(6, 6, 22, gain=.6); c = mix(c, '#807766', step(.5, .8, e) * .4); c = mix(c, '#33302d', step(.52, .25, e) * .6); c = mix(c, '#6a4f38', step(.58, .75, T.fbm(4, 6, 23)) * .35); c = overlay(c, T.fbm(3, 4, 24), .35)
    c = overlay(c, sat(.5 + fine * .1), .45); edge = sat(T.curvature(h, .012)); c = mix(c, '#a59c8c', edge * .4)
    c = mix(c, '#2a2622', sat(cr * .9 + cr2 * .7)); c = mix(c, '#8f867a', chipc * .45 * (1 - cr))
    dc = overlay(mix('#3f362b', '#55493a', T.fbm(14, 4, 15)), sat(.5 + fine * .14), .6); moss = step(.54, .66, T.fbm(5, 6, 44, gain=.6)); dc = mix(dc, '#4a5230', moss * .8)
    grime = sat(1 - T.blur(m.astype(F), .006)) * m; c = mix(c, '#3c342b', grime * .9); c = mix(dc, c, m)
    return out(h, c, sat(.8 - .28 * step(.45, .75, wear) * m - .1 * edge + .12 * (1 - m) + grime * .1 + fine * .02), ao_k=1.7)

def _cobble(T, f, seed, gap):
    u, v = T.warp(5, .012, seed, 3); w = T.worley(f, seed=seed, jitter=.5, u=u, v=v); r1 = (.60 + .06 * w['id'] - w['f1']) / f * T.m; d = smin(w['edge'] / f * T.m, r1, .03)
    d = d - gap - .004 * T.fbm(30, 3, seed + 1); dome = bevel(d, .055)
    return w, d, dome

@mat('ash_cobble', 2.0)
def ash_cobble(T):
    w, d, dome = _cobble(T, 14, 3, .006); fine = T.spectral(80, 700, .8)
    chip = T.worley(30, seed=9, edges=False)['f1']; e = T.fbm(10, 6, 21, gain=.6)
    hs = dome * (.03 + .014 * w['id']) + (w['dx'] * (w['id'] - .5) + w['dy'] * ((w['id'] * 7.3) % 1 - .5)) * .018 + (e - .5) * .012 + chip * .003 * dome + fine * .0003 - _pits(T, 70, 4, .3) * .002
    drift = T.fbm(3, 5, 50); ripple = T.fbm(9, 4, 52, fy=5)
    ash = .001 + .046 * step(.36, .8, drift) + .009 * ripple + T.spectral(150, 900, .5) * .00025
    m = step(-.004, .0015, ash - hs); h = smax(hs, ash, .008)
    c = ramp(w['id'], [(0, '#3a3838'), (.35, '#4b4744'), (.7, '#403e40'), (1, '#57504a')]); c = overlay(c, e, .55); c = overlay(c, sat(.5 + fine * .1), .5)
    edge = sat(T.curvature(hs, .015)); c = mix(c, '#7a736b', edge * .45)
    dust = sat(T.fbm(14, 5, 61) * 1.5 - .5) * sat((hs - T.blur(hs, .02)) * 40 + .25); c = mix(c, '#8d8983', dust * .55)
    ac = mix('#85817c', '#a7a29b', T.fbm(7, 5, 62)); ac = overlay(ac, sat(.5 + T.spectral(100, 900, .4) * .13), .5)
    bits = T.worley(110, seed=12, edges=False); char = step(.24, .16, bits['f1']) * (bits['id'] > .86); ac = mix(ac, '#1b1918', char * .9); h = h + char * m * .0015
    c = mix(c, ac, m); return out(h, c, sat(.74 + .2 * m - .12 * edge * (1 - m)), ao_k=1.5)

@mat('plaster', 2.0)
def plaster(T, dmg=.72):
    fine = T.spectral(90, 800, .8); u, v = T.warp(3, .05, 2, 4)
    trow = T.fbm(4, 5, 5, fy=11, u=u, v=v); trow2 = T.fbm(12, 4, 7, fy=5, u=v, v=u); st = T.strokes(260, .16, .0035, 6, spread=9, curve=1.4)
    hp = .006 + (trow - .5) * .006 + (trow2 - .5) * .003 + st * .0009 + fine * .00012 - _pits(T, 70, 9, .12) * .0015
    p1 = T.fbm(3, 7, 30, gain=.56); gone = p1 + .05 * (T.fbm(28, 3, 31) - .5); lip = gone - dmg
    miss = step(0, .006, lip); skim = step(-.045, -.040, lip + .05 * (T.fbm(16, 4, 34) - .5)) * (1 - miss)
    under = -.007 + .004 * T.fbm(40, 4, 33) + T.spectral(60, 500, .4) * .0006 - T.strokes(110, .3, .003, 35, angle=.5, spread=.07) * .003 - T.strokes(110, .3, .003, 36, angle=-.55, spread=.07) * .003
    cr, w = _cracks(T, 4, .0026, 37, .07); cr = cr * step(.42, .58, T.fbm(3, 4, 38)); cr3, _ = _cracks(T, 14, .0014, 39, .05); cr3 = cr3 * step(.05, -.09, np.abs(lip + .07) - .05)
    hp = hp - skim * .0018 - cr * .004 - cr3 * .0016 + step(-.03, 0, lip) * (1 - miss) * .0025; h = lerp(hp, under, miss)
    c = ramp(T.fbm(3, 6, 41, gain=.58), [(0, '#a3937a'), (.4, '#bdae93'), (.6, '#c6b99f'), (1, '#d2c8b2')])
    c = overlay(c, trow, .22); c = mix(c, '#d8cfbc', st * .25); c = mix(c, '#a99a80', skim * .5)
    stain = T.fbm(3, 6, 42); ring = np.exp(-((stain - .6) / .012)**2); c = mix(c, '#8a6c45', step(.57, .72, stain) * .45 + ring * .4)
    run = sat(T.drip(step(.62, .72, T.fbm(18, 4, 43, fy=5)), .3) * 2.5); c = mix(c, '#6f6048', run * .42)
    c = mix(c, '#4a4033', sat(cr * .85 + cr3 * .6)); edge = sat(T.curvature(hp, .008)); c = mix(c, '#e6dfcf', edge * .22)
    uc = overlay(mix('#7d6a52', '#93806a', T.fbm(9, 5, 44)), sat(.5 + T.spectral(100, 700, .4) * .14), .55); rim = step(.035, 0, lip) * miss; uc = mix(uc, '#4e4130', rim * .45)
    c = mix(c, uc, miss); return out(h, c, sat(.84 - .1 * trow + .08 * miss - .08 * run), ao_k=1.6)

def _damask(x, y):
    """ornament value 0..1 inside a cell, x,y in -1..1, symmetric in x"""
    x = np.abs(x); r = np.hypot(x, y); a = np.arctan2(x, y)
    def leaf(cx, cy, ang, L, W, curl=0.):
        c, s = np.cos(ang), np.sin(ang); px, py = x - cx, y - cy; t = (px * s + py * c) / L; q = (px * c - py * s) - curl * t * t * L
        w = W * np.sqrt(np.clip(t * (1 - t) * 4, 0, 1)) * (1 - .35 * t); return np.where((t > 0) & (t < 1), w - np.abs(q), -1), np.where((t > 0) & (t < 1), np.abs(q), 1)
    S = np.full(x.shape, -1.); V = np.zeros(x.shape)
    for p in [(0, .02, 0, .52, .13, 0), (.02, .02, .55, .46, .10, .25), (.04, 0, 1.15, .40, .085, .4), (.04, -.06, 1.8, .34, .07, .5), (.05, -.1, 2.4, .32, .06, .3), (0, -.2, 3.14, .42, .05, 0),
              (.36, .34, .5, .26, .05, -.6), (.44, .1, 1.0, .24, .045, -.6), (.4, -.22, 1.9, .24, .045, .7), (0, .58, .75, .24, .05, .5), (0, .60, 0, .26, .06, 0), (.16, -.42, 2.0, .24, .05, .8), (0, -.62, 2.3, .22, .04, .6)]:
        q, d = leaf(*p); S = np.maximum(S, q); V = np.maximum(V, (d < .008) & (q > .01))
    bud = .085 - np.hypot(x, y + .03); S = np.maximum(S, bud); V = np.maximum(V, (np.abs(bud - .035) < .012))
    og = np.abs(x - (.5 + .5 * np.cos(np.pi * y)) * .93 - .035); S = np.maximum(S, .032 - og); V = np.maximum(V, og < .008)
    bead = .035 - np.hypot(x - (.5 + .5 * np.cos(np.pi * y)) * .93 - .035, (((y * 7) % 1) - .5) / 7); S = np.maximum(S, bead)
    return S, V

@mat('plaster_ruined', 2.0)
def plaster_ruined(T): return plaster(T, .60)

@mat('wallpaper', 1.6)
def wallpaper(T, tear=.80):
    fine = T.spectral(120, 900, .7); wu, wv = T.warp(4, .002, 2, 3); K = 4
    cx = wu * K; col = np.floor(cx); lx = (cx - col) * 2 - 1; yy = (wv * 3 + (col % 2) * .5) % 1 * 2 - 1
    S, V = _damask(lx, yy); a = step(-.004, .006, S); a = a * (1 - .75 * V.astype(F)); a2 = None
    aged = T.fbm(4, 6, 5, gain=.58); base = ramp(aged, [(0, '#2f3d35'), (.45, '#43544a'), (.7, '#52604f'), (1, '#6b6b52')])
    orn = ramp(aged, [(0, '#6f6440'), (.5, '#8c7d52'), (1, '#a29364')]); wear = step(.42, .6, T.fbm(22, 5, 6, gain=.62) * .6 + T.fbm(5, 4, 7) * .4)
    c = mix(base, orn, a * (1 - .6 * wear)); stripe = .5 + .5 * np.sin(wv * 2 * np.pi * 380); c = overlay(c, stripe * .5 + .25 + fine * .06, .14)
    c = mix(c, overlay(c, np.full_like(a, 1.), .25), wear * .35)
    # tears hang from the top: warped noise biased by vertical strips
    t = T.fbm(3, 6, 30, gain=.55, fy=2) + .045 * (T.fbm(30, 3, 31) - .5) + .05 * (T.fbm(10, 3, 32, fy=2) - .5); lip = t - tear; gone = step(0, .004, lip); back = step(-.03 * T.fbm(6, 3, 33) - .002, -.0015, lip) * (1 - gone)
    seamd = np.abs(((wu * 2 + .02) % 1) - .5) * T.m / 2; seam = step(.0025, .0008, seamd); lift = step(.03, 0, seamd) * step(.45, .65, T.fbm(3, 4, 34, fy=7)); bub = step(.6, .8, T.fbm(7, 4, 35)) 
    wr = T.fbm(3, 4, 36, fy=14, ridged=True)**6
    hp = .004 + a * .0005 + fine * .00005 + lift * .003 - seam * .002 + bub * .0035 + wr * .002 + step(-.04, 0, lip) * .004
    pl = overlay(mix('#8f7f68', '#a8997f', T.fbm(9, 5, 44)), sat(.5 + fine * .12), .4); glue = T.fbm(24, 4, 45, fy=8); pl = mix(pl, '#6b5a44', step(.5, .65, glue) * .5); hu = -.001 + .003 * T.fbm(20, 5, 46) + fine * .0002
    cr, _ = _cracks(T, 6, .002, 47, .06); hu = hu - cr * .003; pl = mix(pl, '#3b3126', cr * .8)
    c = mix(c, mix('#b7a98b', '#9d8d6e', T.fbm(16, 4, 48)), back); shadow = step(.03, 0, lip) * gone; pl = mix(pl, '#4a3d2e', shadow * .6); c = mix(c, pl, gone); h = lerp(hp, hu, gone)
    stain = T.fbm(3, 6, 42); ring = np.exp(-((stain - .6) / .009)**2) + .6 * np.exp(-((stain - .66) / .007)**2); c = mix(c, '#4c3a22', step(.58, .7, stain) * .4 + sat(ring) * .4)
    run = sat(T.drip(step(.64, .72, T.fbm(20, 4, 43, fy=4)), .35) * 2.6); c = mix(c, '#2e2a1d', run * .55); mold = step(.6, .72, T.fbm(5, 7, 49, gain=.66)); c = mix(c, '#1d211b', mold * .6)
    c = mix(c, '#2a2a22', seam * .5 * (1 - gone))
    return out(h, c, sat(.78 - .22 * a * (1 - wear) * (1 - gone) + .12 * gone - .12 * run), ao_k=1.3)

def _wood(T, long, cross_m, idv, seed, rings=70., knots=True, fib=None):
    """grain for boards. long,cross uv along/across (periodic), cross_m local metres across board, idv per-board id. returns ring 0..1 (latewood=1), fibre, knot, tone"""
    off = np.floor(idv * 4093) / 4093; L = long + off; C = (idv * 13.7) % 1
    sw = T.perlin(3, 7, seed, L, np.floor(idv * 97) / 97 + cross_m * .2) * .02 + T.perlin(9, 31, seed + 1, L, off + cross_m * .5) * .004
    heart = (C - .5) * .22; z = .012 + .05 * ((idv * 29.3) % 1) + (T.perlin(2, 5, seed + 2, L, off) * .5 + .5) * .05
    kn = np.zeros_like(long)
    x = cross_m + sw - heart
    if knots:
        w = T.worley(5, 9, seed + 3, .8, L, off + cross_m * 1.1, edges=False); kd = np.sqrt((w['dx'] * T.m / 5)**2 + (w['dy'] / (9 * 1.1))**2 * 1.0); on = w['id'] > .62
        kr = np.where(on, kd, 9); kn = step(.016, .009, kr); x = x + np.where(on, .016 * np.exp(-(kr / .03)**2) * np.sign(w['dy']), 0)
        z = z + np.where(on, .03 * np.exp(-(kr / .035)**2), 0)
    r = np.sqrt(x * x + z * z) * rings * (.7 + .6 * ((idv * 5.1) % 1)); p = r % 1; ring = step(.15, .85, p) * step(1., .93, p)
    return ring, kn

@mat('planks_dark', 2.0)
def planks_dark(T):
    u, v = T.warp(3, .0015, 3, 3); b = T.blocks(13, (1, 2), 21, .12, .5, u, v, stagger=False); idv = (b['id'] * .83 + b['id2'] * .17)
    ring, kn = _wood(T, u, b['ly'] * b['h'] / 2, idv, 60); fib = T.spectral(30, 900, .55, aniso=.045); fib2 = T.spectral(8, 300, .8, aniso=.05); fine = T.spectral(150, 900, .5)
    n = T.fbm(16, 4, 1, fy=40); gap = .0022 + .0025 * b['id2']; d = np.minimum(b['dy'] - gap - .003 * step(.6, .8, n), b['dx'] - .0025)
    spl = T.fbm(4, 4, 8, fy=70, ridged=True)**10 * step(.09, 0, b['dx']) 
    face = bevel(d, .007); cup = -(b['ly']**2) * .0022 * (b['id2'] - .3)
    nail = np.zeros_like(u); nh = nail.copy()
    for sy in (-.5, .5):
        nd = np.hypot(b['dx'] - .032 - .006 * b['id2'], (b['ly'] - sy) * b['h'] / 2 - .004 * (b['id'] - .5)); nail = np.maximum(nail, step(.0062, .0048, nd)); nh = np.maximum(nh, step(.011, .006, nd))
    wear = T.fbm(3, 5, 9); scr = T.strokes(420, .10, .0008, 12, angle=0, spread=.7); dent = _pits(T, 30, 13, .1)
    hw = .014 * face + cup + (b['id'] - .5) * .003 + ring * .0009 * (1.2 - wear) + fib * .00022 + fib2 * .00025 - scr * .0008 - spl * .004 - dent * .0016 - nh * .0015 + nail * .0011 + kn * .0008
    h = np.where(d > 0, hw, -.004 + .002 * T.fbm(40, 3, 14))
    c = ramp(idv, [(0, '#2e221b'), (.3, '#3b2c22'), (.55, '#463427'), (.8, '#342b27'), (1, '#50402f')]); c = mix(c, '#1c130e', ring * .6); c = overlay(c, sat(.5 + fib * .15), .6); c = overlay(c, sat(.5 + fib2 * .12), .35)
    c = mix(c, '#1c120d', kn * .75); worn = step(.45, .7, wear) * step(.05, .4, face); c = mix(c, '#6f6050', worn * .45 * (1 - ring * .5)); c = mix(c, '#8d7763', scr * .4)
    e = sat(T.curvature(h, .004)); c = mix(c, '#83694f', e * step(.8, .3, face) * .5); c = mix(c, '#17110d', sat(spl * 1.2)); c = mix(c, '#120e0b', step(.004, -.001, d))
    halo = step(.022, .004, np.abs(nh - 1) * .02); c = mix(c, '#1d1512', nh * .6); c = mix(c, '#5a4a40', nail * .8); st = step(.62, .7, T.fbm(4, 6, 44)); c = mix(c, '#1e1510', st * .45)
    grime = T.fbm(7, 5, 45); c = mix(c, '#241b15', step(.012, 0, d) * .55)
    return out(h, c, sat(.62 - .16 * step(.4, .7, wear) + .1 * ring + .2 * step(.004, 0, d) + fine * .015 - .1 * nail + .12 * step(.5, .7, grime)), nail * .8, ao_k=1.3)

@mat('parquet', 1.5)
def parquet(T):
    n = 5; K = 4 * n; uu, vv = T.warp(4, .0012, 2, 3); X, Y = (uu % 1) * K, (vv % 1) * K; ix, iy = np.floor(X).astype(int), np.floor(Y).astype(int); fx, fy = X - ix, Y - iy
    m = (ix - iy) % (2 * n); H = m < n; lng = np.where(H, m + fx, 2 * n - 1 - m + fy); crs = np.where(H, fy, fx)
    a = np.where(H, iy, ix) % K; b = np.where(H, ix - m, iy - (2 * n - 1 - m)) % K; tab = T.rng(5).random((2, K, K)).astype(F); idv = tab[H.astype(int), a, b]
    pw = T.m / K; d = np.minimum(np.minimum(crs, 1 - crs), np.minimum(lng, n - lng)) * pw; cm = (crs - .5) * pw
    U, V = np.where(H, uu, vv), np.where(H, vv, uu); ring, kn = _wood(T, U, cm, idv, 60, 110, knots=False)
    fa, fb = T.spectral(40, 900, .5, 71, aniso=.05), T.spectral(40, 900, .5, 72, aniso=.05).T; fib = np.where(H, fa, fb)
    wear = T.fbm(3, 5, 9); g = .0008 + .0007 * idv; face = bevel(d - g, .0035); scr = T.strokes(500, .06, .0006, 12); miss = idv > .985
    hw = .006 * face + (idv - .5) * .0014 + (crs - .5) * (((idv * 7) % 1) - .5) * .0016 + ring * .0003 + fib * .00012 - scr * .0004; h = np.where(miss, -.004 + .002 * T.fbm(50, 3, 3) + fib * .0002, hw)
    c = ramp(idv, [(0, '#5a3a22'), (.25, '#6d4728'), (.5, '#7a5230'), (.75, '#64422a'), (1, '#8a6240')]); c = mix(c, '#452a17', ring * .4); c = overlay(c, sat(.5 + fib * .13), .45)
    sheen = np.where(H, .56, .44); c = overlay(c, sheen, .5); worn = step(.48, .72, wear); c = mix(c, '#93795c', worn * .4); c = mix(c, '#a98f70', scr * .3)
    c = mix(c, '#1f140c', step(.0024, 0, d - g)); c = np.where(miss[..., None], overlay(mix('#3a3027', '#4b3f33', T.fbm(20, 4, 4)), sat(.5 + fib * .1), .5), c)
    st = T.fbm(3, 6, 42); ring2 = np.exp(-((st - .62) / .006)**2); c = mix(c, '#2a1a0f', step(.6, .66, st) * .4 + ring2 * .3); dust = T.fbm(6, 5, 43)
    c = mix(c, '#6f6353', step(.55, .8, dust) * .3)
    return out(h, c, sat(.36 + .32 * worn + .12 * step(.5, .75, dust) + scr * .15 + .3 * step(.002, 0, d - g) + .3 * miss + fib * .02), ao_k=1.2)

@mat('wood_carved', 1.0)
def wood_carved(T):
    n = 2; X = (T.u * n) % 1; pid = np.floor(T.u * n); x = (X - .5) / n; y = T.v - .5   # metres, panel 0.5 x 1.0
    def frame(dx, w0, w1): return step(w0, w1, dx)
    ex = .25 - np.abs(x); ey = .5 - np.abs(y); rail = .085; mid = .205   # upper square roundel, lower linenfold
    yy = y - mid; inU = y > .115 - rail / 2 + .0
    dU = np.minimum(ex - .042, .175 - np.abs(yy + .0)); dU = np.minimum(dU, .5 - .055 - y if True else dU)
    lo_c = -.5 + .055 + (.115 - .042 + .445) / 2; lo_h = (.115 - .06 + .445) / 2 - .0; dL = np.minimum(ex - .042, lo_h - .012 - np.abs(y - lo_c + .015))
    d = np.maximum(np.minimum(ex - .042, np.minimum(y - .075, .445 - y)), np.minimum(ex - .042, np.minimum(y + .445, .018 - y)))
    ins = d > 0; mould = lerp(1., 0., step(0, .006, d)) + .55 * np.exp(-((d - .012) / .0045)**2) + .3 * np.exp(-((d - .022) / .003)**2)
    H = np.where(ins, mould * .016, .016 - .0 * d); H = np.where((d < 0) & (d > -.007), .016 + .003 * np.sqrt(sat(1 - ((d + .0035) / .0035)**2)), H)
    # roundel: quatrefoil tracery + rosette
    cx, cy = x, y - .26; r = np.hypot(cx, cy); a = np.arctan2(cy, cx); R0 = .155
    ringo = lambda rr, c, w: np.sqrt(sat(1 - ((rr - c) / w)**2))
    q = np.minimum.reduce([np.hypot(cx - .062 * np.cos(k), cy - .062 * np.sin(k)) for k in (0, 1.5708, 3.1416, 4.7124)]) - .062
    up = np.maximum(ringo(r, R0, .011) * .014, ringo(q, 0, .007) * .012); pet = np.abs(np.cos(a * 4)); ros = .038 * (.72 + .28 * pet); up = np.maximum(up, np.sqrt(sat(1 - (r / ros)**2)) * (.012 + .004 * pet) - .003 * (np.abs(np.sin(a * 4)) < .12)); up = np.maximum(up, np.sqrt(sat(1 - (r / .011)**2)) * .02)
    for k in range(4):   # leaves in the lobes and spandrels
        for ang, dist, L, W in ((k * 1.5708, .045, .062, .017), (k * 1.5708 + .7854, .175, .055, .02), (k * 1.5708 + .55, .1, .035, .009), (k * 1.5708 - .55, .1, .035, .009)):
            c_, s_ = np.cos(ang), np.sin(ang); t = ((cx * c_ + cy * s_) - dist) / L; w = -cx * s_ + cy * c_; ww = W * np.sqrt(sat(4 * t * (1 - t))) * (1 - .4 * t) * (1 + .18 * np.cos(t * 26)); up = np.maximum(up, np.where(np.abs(w) < ww, .011 * np.sqrt(sat(1 - (np.abs(w) / np.maximum(ww, 1e-4))**2)) * (.6 + .4 * t) - .003 * (np.abs(w) < .0014), 0))
    # linenfold
    ph = x / .205; f = np.abs(ph) * 2; fold = .5 + .5 * np.cos(f * np.pi * 3.0); fold = np.abs(fold * 2 - 1); fold = (1 - fold**2.2) * .010 + (.5 + .5 * np.cos(f * np.pi * 1.0)) * .006; endw = .035 + .018 * np.cos(f * np.pi * 3); yb, yt = y + .445 - .02, .018 - .02 - y; ed = np.minimum(yb, yt) - endw * .6; hem = np.exp(-((ed - .008) / .003)**2) * .002
    ln = np.where((ed > 0) & (np.abs(x) < .19), fold + .004 + hem, 0) * step(0, .003, ed)
    H = np.where(ins & (y > .05), np.maximum(H, up * step(0, .004, d)), H); H = np.where(ins & (y <= .05), np.maximum(H, ln * step(.02, .026, d) + 0), H)
    fibv = T.spectral(20, 900, .6, 5, aniso=.05).T; fibh = T.spectral(20, 900, .6, 6, aniso=.05); horiz = (~ins) & ((np.abs(y - .0465) < .03) | (np.abs(y) > .445)); fib = np.where(horiz, fibh, fibv)
    joint = np.where(~ins, np.minimum(np.abs(np.minimum(np.abs(y - .0465) - .0285, 9)), 9), 9); joint = step(.0012, .0003, np.minimum(joint, np.abs(np.abs(y) - .445))) * (~ins) * (np.abs(ex) < .042)
    dmg = T.fbm(9, 5, 11); crk = (T.fbm(9, 5, 12, fy=2, ridged=True)**14) * step(.5, .7, T.fbm(3, 3, 13)); worm = _pits(T, 90, 14, .05); wear = T.fbm(4, 5, 15)
    h = T.blur(H.astype(F), .0011) + (dmg - .5) * .0012 + fib * .00012 - crk * .004 - worm * .002 - joint * .0015 - T.strokes(120, .05, .0008, 16) * .0008
    c = ramp(T.fbm(3, 5, 20) * .6 + (pid * .37 % 1) * .4, [(0, '#26170e'), (.5, '#352115'), (1, '#442c1b')]); c = overlay(c, sat(.5 + fib * .16), .45); cav = sat(-T.curvature(h, .012)); edge = sat(T.curvature(h, .006))
    c = mix(c, '#170e08', cav * .85); c = mix(c, '#7a5836', edge * (.3 + .45 * step(.45, .65, wear))); c = mix(c, '#120b07', sat(crk + joint + worm)); dust = cav * step(.45, .7, T.fbm(6, 4, 22)); c = mix(c, '#75695a', dust * .35)
    return out(h, c, sat(.5 - .15 * edge + .25 * cav + .1 * (wear - .5) + fib * .02), ao_k=1.3)

@mat('iron_rusted', 1.0)
def iron_rusted(T):
    fine = T.spectral(100, 900, .7); u, v = T.warp(5, .03, 2, 4); n = T.fbm(4, 7, 3, gain=.6, u=u, v=v); n2 = T.fbm(14, 6, 4, gain=.62); drip = sat(T.drip(step(.6, .75, T.fbm(14, 5, 5, fy=6)), .2) * 2.4)
    rust = step(.50, .66, n * .72 + n2 * .28 + drip * .10); heavy = step(.60, .68, n * .72 + n2 * .28 + .015 * fine); lam = T.fbm(8, 6, 6, gain=.55, u=u, v=v); lay = np.floor(lam * 9) / 9 + step(.75, 1., (lam * 9) % 1) / 9
    pits = _pits(T, 60, 7, .5) + _pits(T, 120, 8, .5) * .6; scr = T.strokes(260, .16, .0009, 9, spread=9); ham = T.worley(9, seed=10, edges=False)['f1']
    h = ham * .0025 + rust * (.0006 + T.spectral(40, 700, .6) * .00035) + heavy * (lay * .006 - pits * .0022) - scr * .0003 * (1 - rust) + fine * .00006 - _pits(T, 40, 12, .2) * .001 * (1 - heavy)
    c = overlay(mix('#333436', '#504e4e', T.fbm(8, 5, 11)), sat(.5 + fine * .08), .35); c = mix(c, '#8b8784', scr * .6); fl = sat(T.curvature(h, .008)); c = mix(c, '#77736f', fl * .35)
    rc = ramp(T.fbm(12, 6, 13, gain=.65) + .1 * (lay - .5), [(.15, '#21140f'), (.38, '#3f2214'), (.52, '#5a301a'), (.66, '#784523'), (.88, '#96683d')]); rc = overlay(rc, sat(.5 + T.spectral(80, 700, .4) * .15), .5)
    c = mix(c, mix(rc, '#2e1d16', .45), rust * .92); c = mix(c, rc, heavy); c = mix(c, '#1c100b', sat(pits * heavy * .7)); c = mix(c, '#4a2716', drip * .4)
    return out(h, c, sat(.42 + .4 * rust + .1 * heavy + fine * .025 - scr * .1), sat(1 - rust * .85 - heavy) * .95, ao_k=1.4)

@mat('gold_tarnished', .8)
def gold_tarnished(T):
    fine = T.spectral(120, 900, .7); u, v = T.warp(6, .02, 2, 3); w = T.worley(15, seed=3, jitter=.85, u=u, v=v); dent = np.minimum(w['f1'], .75)**2; n = T.fbm(5, 7, 4, gain=.6); n2 = T.fbm(20, 5, 5, gain=.6)
    scr = T.strokes(500, .12, .0007, 6, spread=9); deep = T.strokes(28, .25, .0018, 7, spread=9); pits = _pits(T, 80, 8, .22)
    h = dent * .0032 + (n - .5) * .004 - scr * .00018 - deep * .0008 - pits * .0009 + fine * .000035; cav = sat(-T.curvature(h, .01) * 1.3); edge = sat(T.curvature(h, .01))
    tar = sat(step(.42, .68, n * .6 + n2 * .4) * .85 + cav * .5 - edge * .5); verd = step(.62, .72, n * .55 + n2 * .45) * (.4 + .6 * cav)
    c = ramp(T.fbm(7, 5, 9), [(0, '#b38445'), (.5, '#cc9b56'), (1, '#e2b877')]); c = mix(c, ramp(n2, [(.2, '#33241a'), (.5, '#57401f'), (.8, '#7a5a2a')]), tar * .85); c = mix(c, '#f2d58b', edge * .3 + scr * .3); c = mix(c, '#4c6a58', verd * .55); c = mix(c, '#1d1510', sat(pits * .8 + deep * .5))
    return out(h, c, sat(.24 + .34 * tar + .3 * verd + .06 * n2 + fine * .02 + scr * .06), sat(1 - .22 * tar - .75 * verd - pits * .4), ao_k=1.4)

@mat('leather_worn', .5)
def leather_worn(T):
    u, v = T.warp(9, .012, 2, 3); a = T.worley(62, seed=3, u=u, v=v); b = T.worley(110, seed=4, u=u, v=v); g = bevel(a['edge'], .32) * (.7 + .3 * a['id']); g2 = bevel(b['edge'], .3)
    cre = sat(T.fbm(6, 5, 5, ridged=True, u=u, v=v)**9 * 1.6); cre2 = sat(T.fbm(13, 4, 6, ridged=True, fy=7)**10); scr = T.strokes(170, .09, .0011, 7, spread=9); scuff = step(.58, .8, T.fbm(5, 6, 8, gain=.55)); n = T.fbm(4, 5, 9)
    h = (g * .0007 + g2 * .0002) * (1 - .5 * scuff) - cre * .0013 - cre2 * .0006 - scr * .0003 + (n - .5) * .0035 + T.spectral(120, 900, .6) * .00001
    c = ramp(n * .7 + T.fbm(12, 4, 10) * .3, [(.2, '#38241a'), (.5, '#463022'), (.8, '#553b29')]); c = mix(c, '#1a0f09', sat((1 - g) * .7 + cre * .7)); c = mix(c, '#85664a', scuff * .5 * (.3 + .7 * g)); c = mix(c, '#a5825e', scr * .5); st = step(.6, .7, T.fbm(4, 6, 12)); c = mix(c, '#1f140d', st * .22)
    return out(h, c, sat(.5 + .2 * scuff + .16 * (1 - g) + .1 * cre - .1 * step(.5, .8, n) + scr * .1), ao_k=1.2)

@mat('cloth_heavy', .5)
def cloth_heavy(T):
    K = 144; u, v = T.warp(7, .006, 2, 4); U, V = u * K, v * K; iu, iv = np.floor(U).astype(int), np.floor(V).astype(int); fu, fv = U - iu, V - iv
    r = T.rng(5); tu = r.random(K).astype(F)[iu % K]; tv = r.random(K).astype(F)[iv % K]; over = ((iu - iv) % 4) < 2     # 2/2 twill: warp thread on top
    pu, pv = np.sqrt(sat(1 - (fu * 2 - 1)**2)), np.sqrt(sat(1 - (fv * 2 - 1)**2)); warpH = pu * (.55 + .45 * np.sin(np.pi * (((iv - iu) % 4) + fv) / 2 * .5 + .4)); weftH = pv * .9
    th = np.where(over, warpH * (.8 + .4 * tu), weftH * (.7 + .3 * tv)); fuzz = T.spectral(150, 1000, .4); fold = T.fbm(4, 4, 6, fy=1); wear = step(.5, .68, T.fbm(5, 6, 8, gain=.62)); hole = step(.755, .765, T.fbm(8, 5, 9) + .03 * fuzz * .3)
    pill = _pits(T, 60, 10, .12); h = th * .0007 * (1 - .3 * wear) + (fold - .5) * .012 + fuzz * .00004 + pill * .0005
    c = np.where(over[..., None], mix('#857c70', '#a0978a', tu), mix('#6b6359', '#7d7468', tv)); c = mix(c, '#3a342d', (1 - th) * .7); c = overlay(c, sat(.5 + fuzz * .12), .5); c = mix(c, '#aaa192', wear * .2 * th); c = mix(c, '#5a5147', step(.45, .8, T.fbm(3, 6, 12)) * .3); c = mix(c, '#c2b9aa', pill * .4)
    return out(h, c, sat(.9 - .05 * th + .04 * wear), ao_k=1.0)

@mat('rock_mossy', 2.0)
def rock_mossy(T):
    u, v = T.warp(3, .07, 2, 5); w = T.worley(4, seed=3, u=u, v=v); w2 = T.worley(10, seed=4, u=u, v=v); fine = T.spectral(80, 800, .9)
    fac = (w['dx'] * (w['id'] - .5) + w['dy'] * ((w['id'] * 7.7) % 1 - .5)) * .12 + w['id'] * .03 + bevel(w['edge'], .16) * .035; fac += (w2['dx'] * (w2['id'] - .5) + w2['dy'] * ((w2['id'] * 7.7) % 1 - .5)) * .028 + bevel(w2['edge'], .1) * .007 * step(.4, .6, T.fbm(4, 3, 6))
    er = T.fbm(5, 8, 5, gain=.55, u=u, v=v); rg = T.fbm(9, 5, 7, ridged=True); hr = fac + (er - .5) * .06 + rg * .008 - _pits(T, 50, 8, .3) * .004 + fine * .0004
    up = sat((np.roll(hr, 6, 0) - np.roll(hr, -6, 0)) / (12 * T.px) * .5 + .45); lowf = T.fbm(3, 5, 11); m = step(.5, .64, lowf * .75 + up * .22 + (T.fbm(24, 4, 12) - .5) * .22 + .04)
    mu, mv = T.warp(20, .006, 77, 3); tuft = T.worley(80, seed=13, edges=False, u=mu, v=mv); tuft2 = T.worley(230, seed=14, edges=False); mh = (.6 - tuft['f1']) * .010 + (.6 - tuft2['f1']) * .004; hm = T.blur(hr, .004) + .008 + mh; h = lerp(hr, hm, m)
    c = ramp(er, [(.15, '#3a3a38'), (.4, '#56544f'), (.6, '#6d6a62'), (.85, '#8a857a')]); c = mix(c, '#5b4c3b', step(.52, .72, T.fbm(4, 6, 15)) * .45); c = overlay(c, sat(.5 + fine * .12), .5); edge = sat(T.curvature(hr, .02)); cav = sat(-T.curvature(hr, .02)); c = mix(c, '#a29c8d', edge * .4); c = mix(c, '#262521', cav * .6)
    li = T.worley(9, seed=16, edges=False, u=u, v=v); lich = step(.26, .2, li['f1'] + .1 * (T.fbm(30, 4, 17) - .5)) * (li['id'] > .6); c = mix(c, '#a7a888', lich * .6)
    mc = ramp(sat(1.05 - tuft['f1'] * .9 - tuft2['f1'] * .45 + (T.fbm(6, 4, 18) - .5) * .7), [(.1, '#12160b'), (.4, '#262f16'), (.65, '#3d481f'), (.9, '#606833')]); mc = mix(mc, '#57492a', step(.55, .75, T.fbm(8, 5, 19)) * .45); c = mix(c, mc, m)
    return out(h, c, sat(.8 + .14 * m - .1 * edge - .1 * step(.6, .8, T.fbm(3, 4, 20)) * (1 - m)), ao_k=1.5, ao_r=(.006, .025, .09))

@mat('rock_cliff', 4.0)
def rock_cliff(T):
    u, v = T.warp(3, .05, 2, 6); fine = T.spectral(80, 800, .9); tilt = v + .05 * np.sin(2 * np.pi * u + 1) + .018 * np.sin(4 * np.pi * u + 2)
    # strata: beds of random depth, each with an overhanging nose and a sloping top
    e = T.rows(11, 41, 1.2); tv = tilt % 1; k = np.clip(np.searchsorted(e, tv, 'right') - 1, 0, 10); t = (tv - e[k]) / np.diff(e)[k]; bw = np.diff(e)[k] * T.m; rk = T.rng(42).random((11, 2)).astype(F)
    bed = (rk[k, 0] - .5) * .20 + .07 * np.sqrt(sat(1 - np.abs(t * 2 - 1.15)**3)) - .05 * t
    # joints: tall angular facets, tilted planes meeting at sharp arrises, offset per bed
    def facet(fx, fy, sd, amp, tl, off=0.):
        w = T.worley(fx, fy, seed=sd, jitter=1., u=u + off, v=tilt); return (w['id'] - .5) * amp + (w['dx'] * (w['id'] - .5) + w['dy'] * ((w['id'] * 7.7) % 1 - .5)) * tl, w
    j1, w1 = facet(5, 3, 3, .20, .26); j2, w2 = facet(9, 9, 5, .075, .13, rk[k, 1]); j3, w3 = facet(24, 20, 6, .018, .035)
    er = T.fbm(4, 8, 7, gain=.55, u=u, v=v); stria = T.fbm(3, 5, 9, fy=40, u=u, v=tilt); rg = T.fbm(8, 6, 10, ridged=True, u=u, v=v); crack = step(.10, 0, w2['edge']) * step(.45, .6, T.fbm(6, 5, 12)) + step(.05, 0, w1['edge'])
    h = bed + j1 + j2 + j3 * (.4 + er) + (er - .5) * .10 + (stria - .5) * .03 + rg * .012 - crack * .035 + fine * .0008 - _pits(T, 60, 11, .25) * .006
    h = .5 * h + .5 * T.blur(h, .0018)
    c = ramp(stria * .6 + er * .4, [(.2, '#3d3934'), (.4, '#575049'), (.55, '#6e655a'), (.75, '#857b6d')]); c = mix(c, ramp(rk[k, 1], [(0, '#4b4a4b'), (.5, '#77695a'), (1, '#5a4c40')]), .4); c = overlay(c, w2['id'] * .5 + .25, .3); c = overlay(c, sat(.5 + fine * .11), .5)
    edge = sat(T.curvature(h, .05)); cav = sat(-T.curvature(h, .05)); c = mix(c, '#a99e8c', edge * .5); c = mix(c, '#231f1c', sat(cav * .7 + crack * .4)); ox = step(.54, .74, T.fbm(4, 6, 12, fy=8)); c = mix(c, '#7a5236', ox * .3)
    run = sat(T.drip(step(.6, .74, T.fbm(20, 4, 13, fy=6)), .14) * 2.2); c = mix(c, '#2d2a27', run * .4); up = sat((np.roll(h, 5, 0) - np.roll(h, -5, 0)) / (10 * T.px) * .7); g = step(.45, .9, up * .8 + (T.fbm(9, 5, 15) - .45)); c = mix(c, '#4b4f30', g * .5)
    return out(h, c, sat(.86 - .1 * edge + .06 * cav - .12 * run), ao_k=1.2, ao_r=(.015, .06, .2), strength=.8)

def _blades(T, count, length, width, seed, lift=.03):
    """many short curved grass blades. returns height, id, along"""
    r = T.rng(seed); H = np.zeros((T.n, T.n), F); I = H.copy(); A = H.copy(); W = width * T.n; k = int(np.ceil(W)) + 1; oy, ox = np.mgrid[-k:k + 1, -k:k + 1]; ox = ox.ravel(); oy = oy.ravel()
    cl = r.random((max(count // 14, 1), 2)); ca = r.random(len(cl)) * 6.283
    for i in range(count):
        q = i % len(cl); L = length * T.n * (.5 + .8 * r.random()); n = int(L / max(W * .45, .7)) + 2; t = np.linspace(0, 1, n); a = r.random() * 6.283; bend = r.normal() * 1.3; aa = a + bend * t
        x = (cl[q, 0] + r.normal() * .012) * T.n + np.cumsum(np.cos(aa)) * L / n; y = (cl[q, 1] + r.normal() * .012) * T.n + np.cumsum(np.sin(aa)) * L / n; w = W * (1 - t**2.2) * .9 + .3; z = lift * (np.sin(t * 2.3) * (.6 + .4 * r.random())) * (.4 + .6 * i / count) + .002
        X = np.floor(x).astype(int)[:, None] + ox; Y = np.floor(y).astype(int)[:, None] + oy; d = np.hypot(X - x[:, None], Y - y[:, None]); m = d < w[:, None]
        hh = (z[:, None] + (1 - d / w[:, None]) * .0012)[m]; X = X[m] % T.n; Y = Y[m] % T.n; tt = np.broadcast_to(t[:, None], m.shape)[m]; g = hh > H[Y, X]; Y, X = Y[g], X[g]; H[Y, X] = hh[g]; I[Y, X] = r.random(); A[Y, X] = tt[g]
    return H, I, A

def _soil(T, seed, wet=False):
    fine = T.spectral(80, 900, .6); cl = T.fbm(8, 7, seed, gain=.62); crumb = T.worley(70, seed=seed + 1, edges=False); peb, pid, _, lx, ly = T.splat(lambda x, y, r: sat(1 - x * x - y * y * (1 + r))**.5 * (1 + .1 * np.sin(x * 5 + r * 9)), 420, .006, seed + 2, .7, aspect=1.3)
    h = (cl - .5) * .035 + (.6 - crumb['f1']) * .006 + fine * .0006; ph = peb * .011 - .004; pm = step(0, .0015, ph) * (pid > .25); h = h + np.where(pm > 0, ph * pm, 0)
    c = ramp(cl * .7 + crumb['id'] * .3, [(.2, '#2b2119'), (.45, '#43342a'), (.65, '#574636'), (.9, '#6f5b46')]); c = mix(c, '#1d1611', step(.45, .8, crumb['f1']) * .5); c = overlay(c, sat(.5 + fine * .12), .5); c = mix(c, ramp((pid * 5) % 1, [(0, '#5d5850'), (.5, '#7b7266'), (1, '#8f8370')]), pm * .9)
    return h, c, pm

@mat('grass_soil', 2.0)
def grass_soil(T):
    hs, cs, pm = _soil(T, 5); H, I, A = _blades(T, 9000 if T.n > 1024 else 7000, .045, .0011, 6); dens = T.fbm(3, 5, 7); keep = step(.40, .5, dens + .2 * (I - .5)); g = keep * (H > 0)
    H2, I2, A2 = _blades(T, 5200, .032, .0013, 8, .012); g2 = (H2 > 0) * (H2 > H * g) * step(.32, .42, dens + .2 * (I2 - .5)); h = np.maximum(hs + H * g, hs + H2 * g2)
    def col(i, a): return mix(ramp(i, [(0, '#39451d'), (.35, '#4d5c26'), (.6, '#66702f'), (.8, '#7d7a3c'), (1, '#97854b')]), '#1d2410', sat(1 - a * 2.6) * .75)
    c = mix(mix(cs, '#2a3016', step(.36, .55, dens) * .55), col(I2, A2) * .72, g2.astype(F)); c = mix(c, col(I, A), g.astype(F)); c = overlay(c, T.fbm(4, 5, 9), .4)
    lf, li, _, lx, ly = T.splat(lambda x, y, r: (np.abs(y) < .42 * np.sqrt(sat(1 - x * x)) * (1 - .3 * x)) * (.4 + .3 * (1 - np.abs(y)) + .15 * x), 60, .010, 10, .4); lm = (lf > 0) * (li > .3); h = np.where(lm, h + .006 + lf * .004, h); c = np.where(lm[..., None], mix(ramp(li, [(.3, '#4a2f1a'), (.7, '#7a5328'), (1, '#94713a')]), '#2f1d10', (np.abs(ly) < .04) * .7), c)
    return out(h, c, sat(.92 - .18 * g - .1 * pm), ao_k=1.0, ao_r=(.004, .012, .04), strength=.7)

@mat('sand', 2.0)
def sand(T):
    u, v = T.warp(3, .035, 2, 2); wob = T.fbm(5, 3, 3) * .32; ph = (v * 17 + wob * 2.6 + np.sin(2 * np.pi * u) * .3) % 1; rip = np.where(ph < .68, ph / .68, (1 - ph) / .32); rip = rip * rip * (3 - 2 * rip); amp = .35 + .8 * T.fbm(3, 4, 4)
    ph2 = (v * 41 + u * 3 + wob * 5) % 1; r2 = .5 - .5 * np.cos(2 * np.pi * ph2); g = T.spectral(250, 1100, .2); gr = T.worley(330, seed=5, edges=False) if T.n > 1024 else dict(f1=T.fbm(200, 1, 5), id=T.fbm(210, 1, 6))
    dim = _pits(T, 7, 7, .25, .5); h = rip * .011 * amp + r2 * .0012 + (T.fbm(3, 5, 8) - .5) * .03 + (.5 - gr['f1']) * .0007 + g * .00012 - dim * .006
    sh, si, _, lx, ly = T.splat(lambda x, y, r: sat(1 - x * x - y * y)**.5 * (.7 + .3 * np.abs(np.cos(np.arctan2(y, x + 1.05) * 14))), 26, .0065, 9, .6); peb = sh > 0; h = np.where(peb, h + sh * .006 - .001, h)
    c = ramp(T.fbm(5, 5, 10) * .5 + rip * .35 + .1, [(.1, '#8d7657'), (.45, '#ad946f'), (.7, '#c3ab84'), (1, '#d6c29b')]); c = overlay(c, sat(gr['id']), .28); dark = (gr['id'] > .93); c = mix(c, '#5b4a38', dark * .6); c = mix(c, '#7c6549', step(.4, .05, rip) * .35)
    wet = step(.58, .7, T.fbm(3, 4, 11)); c = mix(c, '#7a6346', wet * .35); c = np.where(peb[..., None], ramp(si, [(0, '#8c8478'), (.4, '#d9cdb8'), (.7, '#e8dfd0'), (1, '#a98d78')]), c)
    return out(h, c, sat(.92 - .22 * wet - .3 * peb + g * .02), ao_k=1.0)

@mat('bark', 1.0)
def bark(T):
    u, v = T.warp(4, .035, 2, 5); w = T.worley(11, 3, seed=3, jitter=.95, u=u + .03 * np.sin(2 * np.pi * v * 2), v=v); w2 = T.worley(20, 7, seed=4, u=u, v=v); fine = T.spectral(60, 800, .7); fibv = T.spectral(20, 800, .6, 7, aniso=.12).T
    e = sat(w['edge'] * 2.6); plate = e**.55; plate2 = bevel(w2['edge'], .22); er = T.fbm(12, 6, 5, fy=4, gain=.6, u=u, v=v); lay = np.floor(er * 7) / 7
    cr = T.fbm(5, 5, 6, fy=16, ridged=True, u=u, v=v)**8; h = plate * .026 + plate2 * .006 * plate + lay * .007 * plate + (er - .5) * .008 + fibv * .0006 + fine * .0002 - cr * .006 * plate + w['id'] * .007
    c = ramp(plate * .55 + er * .45, [(.1, '#15100d'), (.35, '#30271f'), (.6, '#4d4136'), (.85, '#6c5f51')]); c = overlay(c, sat(.5 + fibv * .13), .5); edge = sat(T.curvature(h, .008)); c = mix(c, '#978370', edge * .4); c = mix(c, '#6a4028', step(.55, .7, T.fbm(6, 5, 8)) * (1 - plate) * .6)
    m = step(.56, .68, T.fbm(4, 6, 9, gain=.6)) * (.35 + .65 * sat(plate)); mt = T.worley(120, seed=10, edges=False); c = mix(c, ramp(1 - mt['f1'], [(.2, '#28301a'), (.8, '#5f6b38')]), m * .75); h = h + m * (.7 - mt['f1']) * .002
    li = step(.62, .68, T.fbm(9, 6, 11, gain=.65)); c = mix(c, '#98a08c', li * .5 * plate); return out(h, c, sat(.92 - .1 * edge), ao_k=1.6, ao_r=(.004, .015, .04))

@mat('roof_slate', 2.0)
def roof_slate(T):
    n, k = 10, 8; wu, wv = T.warp(5, .0025, 2, 4); fine = T.spectral(80, 800, .8); best = np.full(T.u.shape, -9., F); keys = {x: np.zeros(T.u.shape, F) for x in ('id', 'lx', 'ly', 'e')}; r = T.rng(9); J = r.random((n, k, 5)).astype(F); ch = 1 / n; cw = 1 / k; edgeN = (T.fbm(26, 4, 3) - .5); chipN = T.fbm(13, 4, 4)
    for lay in (0, 1):      # each slate spans two courses; the lower part of the upper slate covers the one beneath
        row = np.floor(wv * n).astype(int) - lay; yl = wv - row * ch; o = (row % 2) * .5 * cw; x = wu + o; ci = np.floor(x / cw).astype(int); j = J[row % n, ci % k]; xl = x - ci * cw - cw / 2; rot = (j[..., 0] - .5) * .05; bot = (j[..., 1] - .5) * .016 + edgeN * .012 + xl * rot * 1.2; corner = sat(np.abs(xl) / (cw / 2) * 1. - .55) * step(.55, .7, chipN) * .05 * (j[..., 2] > .45); miss = (j[..., 4] > .965) & (lay == 0)
        e = np.minimum((yl - bot - corner) * T.m, (cw / 2 - np.abs(xl)) * T.m - .0018 - .002 * edgeN); z = .032 * (1 - yl / (2 * ch)) * 1. + (j[..., 3] - .5) * .005 + xl * (j[..., 0] - .5) * .05 - (1 - bevel(e, .005)) * .0045
        ok = (e > 0) & ~miss & (z > best); best = np.where(ok, z, best)
        for q, val in (('id', (j[..., 2] * .6 + j[..., 3] * .4)), ('lx', xl), ('ly', yl), ('e', e)): keys[q] = np.where(ok, val, keys[q])
    gap = best < -1; h0 = np.where(gap, -.004, best); idv = keys['id']; cl = T.fbm(7, 6, 5, gain=.58, u=wu + np.floor(idv * 53) / 53, v=wv); lay = np.floor(cl * 8) / 8; h = h0 + (lay * .0022 + (cl - .5) * .0025 + fine * .00018 - _pits(T, 60, 6, .2) * .001) * ~gap
    c = ramp(idv, [(.1, '#353a41'), (.35, '#444a50'), (.55, '#4e4d52'), (.75, '#3c4344'), (.95, '#5b5752')]); c = overlay(c, cl, .4); c = overlay(c, sat(.5 + fine * .1), .45); edge = sat(T.curvature(h, .006)) * step(.02, .002, keys['e']); c = mix(c, '#8d9094', edge * .5); c = mix(c, '#101113', gap * .9)
    ru = step(.6, .72, T.fbm(6, 5, 7)); c = mix(c, '#6a4a34', ru * .3); li = step(.66, .71, T.fbm(13, 6, 8, gain=.66)); c = mix(c, '#7d8369', li * .5); ms = step(.02, 0, keys['e']) * step(.5, .62, T.fbm(5, 5, 9)); c = mix(c, '#3d4a24', ms * .7); h = h + ms * .002 * T.fbm(80, 2, 10); run = sat(T.drip(step(.6, .72, T.fbm(18, 4, 11)), .15) * 2); c = mix(c, '#2a2c2c', run * .35)
    return out(h, c, sat(.6 + .12 * cl + .15 * li + .2 * ms - .08 * edge - .1 * run), ao_k=1.8, ao_r=(.004, .012, .035))

# ---- extras
@mat('wallpaper_torn', 1.6)
def wallpaper_torn(T): return wallpaper(T, .60)

@mat('brick_old', 1.6)
def brick_old(T):
    u, v = T.warp(6, .003, 3, 4); b = T.blocks(20, 7, 11, .06, .10, u, v); fine = T.spectral(70, 700, .8); n = T.fbm(30, 4, 1); e = T.fbm(8, 6, 21, gain=.6); d = smin(b['dx'], b['dy'], .014) - .0035 - .003 * n - .010 * step(.62, .75, T.fbm(16, 4, 2)); out_ = b['id2'] > .955
    spall = step(.58, .64, T.fbm(6, 6, 3) + (b['id'] - .5) * .18); hb = bevel(d, .009) * .011 + (b['id'] - .5) * .004 + _tilt(b, .003) + (T.fbm(24, 5, 4) - .5) * .003 - spall * (.004 + .004 * T.fbm(40, 4, 5)) - _pits(T, 80, 6, .3) * .0018 + fine * .0002 - out_ * .02
    mo = .0045 + .003 * T.fbm(50, 4, 7) + fine * .0003 - .012 * step(.56, .7, T.fbm(5, 4, 8)); m = step(-.0008, .0008, hb - mo); h = np.maximum(hb, mo - out_ * .006)
    c = ramp(b['id'], [(0, '#4a2c24'), (.3, '#5d372b'), (.55, '#6c4434'), (.8, '#4d3a34'), (1, '#7c5541')]); c = overlay(c, e, .45); c = overlay(c, sat(.5 + fine * .12), .5); c = mix(c, '#8d5c44', spall * .45); edge = sat(T.curvature(h, .006)); c = mix(c, '#9a7762', edge * .3); mc = overlay(mix('#6f675b', '#8a8172', T.fbm(12, 4, 9)), sat(.5 + fine * .13), .5); mc = mix(mc, '#2c2723', step(.004, -.004, mo) * .7); c = mix(mc, c, m)
    ef = step(.6, .75, T.fbm(4, 6, 10)); c = mix(c, '#b5aa9b', ef * .28); so = sat(T.drip(step(.55, .75, T.fbm(7, 5, 12)), .25) * 2); c = mix(c, '#1f1b19', so * .5)
    return out(h, c, sat(.88 - .08 * edge - .1 * so), ao_k=1.6)

@mat('ash_ground', 2.5)
def ash_ground(T):
    u, v = T.warp(3, .05, 2, 4); fine = T.spectral(200, 1000, .3); du = T.fbm(3, 6, 3, u=u, v=v); rip = T.fbm(4, 5, 4, fy=13, u=u, v=v, ridged=True); peb, pid, _, lx, ly = T.splat(lambda x, y, r: sat(1.05 - np.abs(x) - np.abs(y) * (1 + r))**.7, 700, .006, 5, .9, aspect=1.4); cr, w = _cracks(T, 9, .006, 6, .05); crust = step(.52, .62, T.fbm(4, 5, 7))
    h = (du - .5) * .05 + rip * .008 * (1 - crust) + crust * (.006 - cr * .009 + (w['id'] - .5) * .003) + (T.fbm(20, 5, 8) - .5) * .008 + fine * .0002; ph = peb * .010 - .003; pm = step(0, .0015, ph) * step(.45, .6, T.fbm(5, 4, 9) + pid * .25); h = h + ph * pm
    c = ramp(T.fbm(6, 6, 10) * .5 + du * .5, [(.2, '#4a4745'), (.45, '#6a6663'), (.6, '#837f7a'), (.85, '#a09b94')]); c = mix(c, '#5a544f', crust * .35); c = mix(c, '#2a2624', cr * crust * .8); c = overlay(c, sat(.5 + fine * .13), .5); ch = (pid * 7) % 1; c = mix(c, ramp(ch, [(0, '#151313'), (.5, '#2b2726'), (1, '#6b625a')]), pm * .95)
    return out(h, c, sat(.94 - .2 * pm * (ch < .5)), ao_k=1.3)

@mat('dirt', 2.0)
def dirt(T):
    h, c, pm = _soil(T, 5); t = T.fbm(3, 5, 77); return out(h, mix(c, '#77644d', step(.45, .75, t) * .4), sat(.94 - .15 * pm - .25 * step(.6, .72, T.fbm(3, 5, 78))), ao_k=1.2)

@mat('marble_tiles', 2.0)
def marble_tiles(T):
    n = 4; U, V = T.u * n, T.v * n; ix, iy = np.floor(U).astype(int), np.floor(V).astype(int); fx, fy = U - ix, V - iy; dk = ((ix + iy) % 2).astype(F); tab = T.rng(3).random((2, n, n)).astype(F); a, b = tab[0, iy, ix], tab[1, iy, ix]; w = T.m / n; d = np.minimum(np.minimum(fx, 1 - fx), np.minimum(fy, 1 - fy)) * w - .0012; corner = step(.62, .7, T.fbm(11, 5, 4)) * step(.05, 0, d); fine = T.spectral(80, 700, .7)
    uu, vv = T.u + np.floor(a * 31) / 31, T.v + np.floor(b * 31) / 31; wu, wv = T.fbm(3, 5, 5, u=uu, v=vv), T.fbm(3, 5, 6, u=vv, v=uu); vein = T.fbm(3, 6, 7, ridged=True, u=uu + .35 * wu, v=vv + .35 * wv)**14; vein2 = T.fbm(6, 5, 8, ridged=True, u=uu + .3 * wv, v=vv + .3 * wu)**18; cloud = T.fbm(4, 6, 9, u=uu + .2 * wu, v=vv + .2 * wv)
    cr, cw = _cracks(T, 5, .0015, 10, .06); cr = cr * step(.52, .62, T.fbm(3, 4, 11)); scr = T.strokes(500, .08, .0006, 12, spread=9); wear = T.fbm(3, 5, 13); h = .0045 * bevel(d, .004) - corner * .003 + (a - .5) * .0016 + ((fx - .5) * (a - .5) + (fy - .5) * (b - .5)) * .004 - cr * .002 - scr * .00015 + fine * .00002
    lt = ramp(cloud, [(.2, '#9c9486'), (.5, '#b8b0a0'), (.8, '#cbc4b5')]); lt = mix(lt, '#5e564c', sat(vein * .8 + vein2 * .5)); dr = ramp(cloud, [(.2, '#141517'), (.5, '#1f2123'), (.8, '#2e2f30')]); dr = mix(dr, '#9a9184', sat(vein * .75 + vein2 * .45)); c = mix(lt, dr, dk); c = mix(c, '#6e6353', step(.5, .75, wear) * .3); c = mix(c, '#241e18', sat(cr + step(.001, -.0006, d) * .9)); c = mix(c, '#827767', corner * .6); gr = step(.03, 0, d) * T.fbm(12, 4, 14); c = mix(c, '#4a4033', gr * .45); c = mix(c, '#a39a8a', scr * .25)
    return out(h, c, sat(.2 + .3 * step(.4, .75, wear) + scr * .2 + .5 * step(.001, -.0006, d) + corner * .4 + gr * .2), ao_k=1.2)

@mat('steel_worn', .8)
def steel_worn(T):
    fine = T.spectral(120, 900, .7); u, v = T.warp(6, .02, 2, 3); dent = np.minimum(T.worley(10, seed=3, u=u, v=v, edges=False)['f1'], .8)**2; n, n2 = T.fbm(4, 7, 4, gain=.6), T.fbm(20, 5, 5, gain=.62); brush = T.spectral(30, 900, .4, 6, aniso=.06); scr = T.strokes(600, .10, .0007, 7, spread=9); gash = T.strokes(40, .22, .0022, 8, spread=9); pits = _pits(T, 80, 9, .25) * step(.45, .6, n)
    h = dent * .002 + (n - .5) * .003 + brush * .00002 - scr * .0002 - gash * .0011 - pits * .0008; ox = step(.5, .72, n * .6 + n2 * .4); ru = step(.64, .72, n * .55 + n2 * .45); edge = sat(T.curvature(h, .008)); cav = sat(-T.curvature(h, .008))
    c = overlay(mix('#6d6c6d', '#8a8885', T.fbm(6, 5, 10)), sat(.5 + brush * .08), .3); c = mix(c, '#2f2c2b', ox * .7 + cav * .25); c = mix(c, '#b4b0a9', sat(scr * .5 + edge * .3)); c = mix(c, ramp(n2, [(.3, '#2f1a11'), (.7, '#5a351f')]), ru * .75); c = mix(c, '#1d1715', sat(pits * .8 + gash * .35))
    return out(h, c, sat(.32 + .25 * ox + .35 * ru - .08 * scr + brush * .02), sat(1 - .9 * ru - .15 * ox - pits * .3), ao_k=1.3)

@mat('stone_plain', 1.5)
def stone_plain(T):
    """dressed stone without joints: columns, arches, tracery, trims, statues"""
    fine = T.spectral(60, 700, .9); er = T.fbm(5, 7, 21, gain=.6); n4 = T.fbm(3, 5, 5); chis = T.strokes(1100, .03, .0014, 4, angle=.95, spread=.25) * step(.35, .6, n4); pits = _pits(T, 40, 6, .35) + .6 * _pits(T, 85, 7, .3); scal = T.worley(10, seed=4, edges=False)['f1']; cr, _ = _cracks(T, 3, .003, 31, .06); cr = cr * step(.52, .62, T.fbm(3, 4, 32))
    h = (er - .5) * .012 + scal * .003 - chis * .0013 - pits * .0028 + fine * .0003 - cr * .005; c = ramp(er, [(.15, '#5d5953'), (.4, '#777167'), (.6, '#8a8274'), (.85, '#a1957f')]); c = mix(c, '#7c6148', step(.55, .8, T.fbm(4, 5, 40)) * .3); c = overlay(c, sat(.5 + fine * .11), .5); c = mix(c, '#45413c', sat(pits * .6 + chis * .25 + cr)); edge = sat(T.curvature(h, .01)); c = mix(c, '#b8ad9b', edge * .3)
    run = sat(T.drip(step(.6, .74, T.fbm(12, 5, 60)), .25) * 2.2); c = mix(c, '#33302d', run * .4); li = step(.64, .70, T.fbm(9, 6, 71, gain=.62)); c = mix(c, '#8c8f72', li * .45); return out(h, c, sat(.84 - .1 * edge - .06 * run + fine * .02), ao_k=1.6)

def _grain(T, K, seed, A=1.0):
    """seamless plain-sawn figure, grain along u. returns ring 0..1, knots, fibres"""
    w = T.worley(2, 5, seed=seed + 3, jitter=.9); on = w['id'] > .55; kd = np.where(on, np.sqrt((w['dx'] * T.m / 2)**2 * .35 + (w['dy'] * T.m / 5)**2), 9); kn = step(.017, .010, kd); push = np.where(on, np.exp(-(kd / .035)**2) * np.sign(w['dy']) * .022 / T.m, 0)
    low = T.fbm(1, 3, seed, fy=4); cath = T.fbm(2, 3, seed + 1, fy=7); v = T.v + push; p = v * K + (low - .5) * K * .16 * A + (cath - .5) * K * .07 * A; dens = .75 + .5 * T.fbm(1, 2, seed + 2, fy=9); q = p % 1; ring = step(.1, .85, q) * step(1., .94, q) * dens
    fib = T.spectral(20, 900, .55, seed + 60, aniso=.04); return ring, kn, fib

@mat('wood_dark', 1.0)
def wood_dark(T):
    """solid stained timber, no board joints, grain along u: beams, frames, doors, furniture"""
    ring, kn, fib = _grain(T, 34, 5); fib2 = T.spectral(6, 200, .9, 8, aniso=.05); wear = T.fbm(3, 6, 9, gain=.6); scr = T.strokes(150, .10, .0009, 12, angle=0, spread=.8); crk = T.fbm(3, 5, 14, fy=46, ridged=True)**14 * step(.48, .62, T.fbm(2, 4, 15, fy=6)); dent = _pits(T, 16, 13, .12)
    h = ring * .0005 + fib * .00016 + fib2 * .0002 - crk * .0028 - scr * .0005 - dent * .001 + kn * .0008; c = ramp(sat(.5 + fib2 * .18), [(0, '#2d2018'), (.5, '#3f2d21'), (1, '#523b2b')]); c = mix(c, '#1b120d', ring * .55); c = overlay(c, sat(.5 + fib * .15), .55); c = mix(c, '#150d09', sat(kn * .7 + crk * 1.1)); worn = step(.54, .74, wear); c = mix(c, '#75604c', worn * .35 * (1 - ring * .5)); c = mix(c, '#86705a', scr * .35)
    return out(h, c, sat(.52 + .12 * worn + .08 * ring + .2 * crk + fib * .02), ao_k=1.2)

@mat('paint_chipped', 1.2)
def paint_chipped(T):
    """old gloss paint over timber, near white so tint= sets the colour"""
    ring, kn, fib = _grain(T, 30, 5); fine = T.spectral(80, 700, .7); n = T.fbm(4, 7, 3, gain=.6) * .72 + T.fbm(22, 5, 4) * .28; sc = T.worley(26, 15, seed=6, u=T.warp(9, .02, 2)[0], v=T.warp(9, .02, 2)[1]); lip = n - .575 + .05 * (sc['id'] - .5); gone = step(0, .006, lip); prim = step(-.018, -.014, lip) * (1 - gone); alli = step(.10, .02, sc['edge']) * step(-.16, -.03, lip) * (1 - gone); curl = step(-.05, 0, lip) * (1 - gone)
    hw = ring * .0004 + fib * .00018 - kn * .0004; hp = .0011 + fib * .00005 + .0003 * T.fbm(30, 3, 7) - prim * .0004 - alli * .0008 + curl * .0009 * bevel(sc['edge'], .2); h = lerp(hp, hw, gone); c = mix(np.broadcast_to(rgb('#cfc9bb'), T.u.shape + (3,)).copy(), '#b5ab96', T.fbm(3, 6, 8)); c = mix(c, '#a08e6e', step(.55, .72, T.fbm(3, 6, 9)) * .4); c = mix(c, '#8f8a80', prim * .7); c = mix(c, '#3a332a', alli * .7)
    w = mix(ramp(sat(.5 + fib * .2), [(0, '#4a3a2c'), (1, '#7b654e')]), '#33261b', ring * .5); c = mix(c, w, gone); gr = T.drip(step(.6, .75, T.fbm(14, 4, 10, fy=5)), .25) * 2; c = mix(c, '#5c5142', sat(gr) * .35); return out(h, c, sat(.42 + .35 * gone + .15 * prim + .2 * alli + .1 * T.fbm(6, 4, 11)), ao_k=1.4)
