"""One shared alpha atlas for all plants (one material, one draw call per instanced mesh). Bake: node tools/dev/blender.mjs art/scripts/lib/foliage.py"""
import sys, json, numpy as np
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from lib import texsynth as X, materials as M
F = np.float32
CELLS = {'grass': (0, 1), 'grass_dry': (1, 1), 'fern': (2, 1), 'flowers': (3, 1), 'leaves': (0, 0), 'leaves_autumn': (1, 0), 'ivy': (2, 0), 'dead': (3, 0)}   # col,row (row 0 bottom) of a 4x2 atlas
def uv(c): i, j = CELLS[c]; e = .004; return (i / 4 + e, j / 2 + e, (i + 1) / 4 - e, (j + 1) / 2 - e)

class Cell:
    """x,y in 0..1, y up, plants grow from (0.5, 0)"""
    def __init__(s, n, seed): s.n = n; s.c = np.zeros((n, n, 3), F); s.a = np.zeros((n, n), F); s.nm = np.zeros((n, n, 2), F); s.r = np.random.default_rng(seed)
    def leaf(s, p, ang, L, W, col, tip=None, bend=0., shape='blade', vein=0., fold=.8, light=1., edge=None):
        """ang 0 = up. col sRGB hex at base -> tip"""
        n = s.n; R = L * 1.15 + W; x0, x1 = int(max(0, (p[0] - R) * n)), int(min(n, (p[0] + R) * n)) ; y0, y1 = int(max(0, (p[1] - R) * n)), int(min(n, (p[1] + R) * n))
        if x1 <= x0 or y1 <= y0: return
        y, x = np.mgrid[y0:y1, x0:x1].astype(F); x = (x + .5) / n - p[0]; y = (y + .5) / n - p[1]; sa, ca = np.sin(ang), np.cos(ang); t = (x * sa + y * ca) / L; q = (x * ca - y * sa) - bend * L * t * t; tt = np.clip(t, 0, 1)
        if shape == 'blade': w = W * (1 - tt**1.8) * (.55 + .45 * np.minimum(tt * 5, 1))
        elif shape == 'oval': w = W * np.sqrt(np.clip(np.sin(np.pi * tt**.8), 0, 1)) * (1 - .25 * tt)
        elif shape == 'lobed': w = W * (np.clip(np.sin(np.pi * tt**.75), 0, 1)**.6) * (.72 + .38 * np.abs(np.cos(tt * 9.5)))
        elif shape == 'stem': w = W * (1 - .7 * tt)
        d = (w - np.abs(q)) * n; m = np.clip(d + .5, 0, 1) * (t > 0) * (t < 1)
        if not m.any(): return
        k = np.clip(np.abs(q) / np.maximum(w, 1e-5), 0, 1); a, b = X.rgb(col), X.rgb(tip or col); c = a + (b - a) * tt[..., None]
        shade = light * (1 + .16 * np.sign(q) * fold - .12 * k); shade = shade * (1 - .30 * np.exp(-(np.abs(q) * n / 2.2)**2) * (shape != 'stem') * .6)
        if vein: shade = shade * (1 + .10 * np.sin((tt * vein - k * 1.6) * 6.283)); c = c + (.05 * np.exp(-(np.abs(q) * n / 1.6)**2))[..., None]
        c = c * shade[..., None]
        if edge: c = X.mix(c, edge, np.clip((k - .7) * 3 + (tt - .85) * 4, 0, 1) * .8)
        A = s.a[y0:y1, x0:x1]; C = s.c[y0:y1, x0:x1]; N = s.nm[y0:y1, x0:x1]; mm = m[..., None]; C[:] = C * (1 - mm) + c * mm; A[:] = np.maximum(A, m); g = np.sign(q) * k * fold * .7; N[:] = N * (1 - mm) + np.stack([g * ca, -g * sa], -1) * mm
    def curve(s, p, ang, L, W, col, n=10, wob=.12, W1=.3, light=1.):
        """polyline stem; returns points and angles"""
        P = [tuple(p)]; A = [ang]
        for i in range(n): ang += s.r.normal() * wob; l = L / n; s.leaf(P[-1], ang, l * 1.35, W * (1 - (1 - W1) * i / n), col, shape='stem', light=light); P.append((P[-1][0] + np.sin(ang) * l, P[-1][1] + np.cos(ang) * l)); A.append(ang)
        return P, A

def grass(n, seed, pal, tips, count=46, seedheads=True):
    c = Cell(n, seed); r = c.r
    for i in range(count):
        z = i / count; x = .5 + r.normal() * .13; lean = np.clip((x - .5) * 1.4 + r.normal() * .12, -.42, .42); L = (.95 - .5 * z) * r.uniform(.72, 1) * .96; c.leaf((x, -.01), lean, L, .0065 + .0055 * r.random(), pal[r.integers(len(pal))], tips[r.integers(len(tips))], np.clip(r.normal() * .22, -.3, .3) + lean * .2, light=.55 + .5 * z)
        if seedheads and i % 9 == 4:
            P, A = c.curve((x, 0), lean * .5, .86, .0028, tips[0], 12, .035, .5, .8)
            for k in range(14): q = P[-1 - k // 3]; c.leaf((q[0], q[1] - .004 * k), A[-1] + (-1)**k * .5, .035, .006, '#8a7a4c', '#b09c66', shape='oval', light=.95)
    return c
def fern(n, seed):
    c = Cell(n, seed); r = c.r; P, A = c.curve((.5, 0), .0, .97, .007, '#4a3a22', 60, .006, .25)
    for i, (p, a) in enumerate(zip(P, A)):
        t = i / len(P)
        if t < .10 or i % 3: continue
        L = .44 * np.sin(np.pi * min(1, (t * .93 + .05))**.62)**.9 * (1 - .15 * t) + .015
        for sd in (-1, 1):
            an = a + sd * (1.25 - .45 * t); q = (p[0], p[1]); k = max(4, int(L * 38))
            for j in range(k):
                u = (j + .5) / k; b = (q[0] + np.sin(an) * L * u, q[1] + np.cos(an) * L * u - .05 * L * u * u); l = .030 * (1 - u**1.8) * min(1, L * 6) + .006
                for s2 in (-1, 1): c.leaf(b, an + s2 * 1.0, l, l * .34, '#2c3d17', '#54692a' if r.random() > .12 else '#7c6a34', s2 * -.15, 'oval', light=.72 + .3 * r.random() + .1 * sd)
            c.leaf(q, an, L, .0022, '#57602c', shape='stem', light=1.1)
    return c
def sprig(n, seed, cols, tips, shape='oval', twig='#3d2e20', leafn=70, size=(.10, .15), wid=.36, edge=None):
    c = Cell(n, seed); r = c.r; pts = []; P, A = c.curve((.5, 0), 0, .85, .009, twig, 14, .07); pts += list(zip(P[2:], A[2:]))
    for i in range(2, 13): sd = (-1)**i; Q, B = c.curve(P[i], A[i] + sd * r.uniform(.6, 1.05), (.42 - .018 * i) * r.uniform(.8, 1.1), .005, twig, 8, .10); pts += list(zip(Q[2:], B[2:]))
    for i in range(leafn):
        (p, a) = pts[r.integers(len(pts))]; z = i / leafn; L = r.uniform(*size); an = a + r.choice([-1, 1]) * r.uniform(.3, 1.2)
        ex = (p[0] + np.sin(an) * L, p[1] + np.cos(an) * L)
        if not (.02 < ex[0] < .98 and .02 < ex[1] < .98): continue
        c.leaf(p, an, L, L * wid * r.uniform(.8, 1.1), cols[r.integers(len(cols))], tips[r.integers(len(tips))], r.normal() * .22, shape, 6, light=.55 + .55 * z, edge=edge)
    return c
def ivy(n, seed):
    c = Cell(n, seed); r = c.r; pts = []
    for k in range(5): P, A = c.curve((.5 + (k - 2) * .15, .98), 3.14 + (k - 2) * .05, [.6, .8, .95, .7, .5][k], .005, '#4a3b2a', 14, .10); pts += list(zip(P, A))
    pts = [pts[i] for i in r.permutation(len(pts))] * 2
    for i, (p, a) in enumerate(pts):
        z = i / len(pts); an = 3.14 + r.normal() * .8; S = r.uniform(.05, .08); 
        if not (.09 < p[0] < .91 and .10 < p[1] < .95): continue
        l = .5 + .55 * z; col, tip = [('#22361a', '#3d5a2a'), ('#2b4220', '#4b6a30'), ('#35401d', '#6b6b34'), ('#4a3320', '#7a4a2c')][min(3, int(abs(r.normal()) * 1.4))]
        for da, k in ((-1.75, .62), (1.75, .62), (-.85, .86), (.85, .86), (0, 1.12)): c.leaf(p, an + da, S * k * 1.25, S * .36, col, tip, 0, 'oval', 0, .35, l)
        for da, k in ((-.85, .8), (.85, .8), (0, 1.05)): c.leaf(p, an + da, S * k * 1.1, .0014, '#93a077', shape='stem', light=l)
    return c
def dead(n, seed):
    c = Cell(n, seed); r = c.r
    def br(p, a, L, W, d):
        P, A = c.curve(p, a, L, W, '#352a21' if d < 2 else '#4a3d31', 9, .13 if d else .07, .35, .8 + .12 * d)
        if d < 3:
            for i in range(2, 10): 
                if r.random() < .85: br(P[i], A[i] + r.choice([-1, 1]) * r.uniform(.4, .95), L * r.uniform(.30, .46), W * .55, d + 1)
    br((.52, 0), .04, .80, .013, 0); return c
def flowers(n, seed):
    c = grass(n, seed, ['#33451f', '#3f5226'], ['#5d7030', '#75803c'], 26, False); r = c.r
    for i in range(9):
        P, A = c.curve((.5 + r.normal() * .10, 0), r.normal() * .22, r.uniform(.55, .92), .0035, '#4c5c2a', 12, .04, .6); p = P[-1]; k = 9; col = [('#c9b9d6', '#efe6f0'), ('#d8c27a', '#f3e6b0'), ('#b8c4dc', '#e8eef6')][i % 3]
        if not (.06 < p[0] < .94 and p[1] < .95): continue
        for j in range(k): c.leaf(p, j * 6.283 / k + r.normal() * .1, .045, .010, col[0], col[1], shape='oval', light=.95)
        c.leaf((p[0], p[1] - .011), 0, .022, .011, '#9a6a1e', '#d9a53a', shape='oval')
    return c

def build(n=512, ss=2):
    N = n * ss; mk = {'grass': grass(N, 1, ['#263616', '#2f421b', '#3b4a1f'], ['#5f7430', '#7b8340', '#93904f']), 'grass_dry': grass(N, 2, ['#4a3f26', '#5d5030', '#3f3a22'], ['#a08d58', '#b9a36c', '#8d7c4c'], 40), 'fern': fern(N, 3), 'flowers': flowers(N, 4), 'leaves': sprig(N, 5, ['#26381a', '#2f4520', '#3a4e22'], ['#4a6129', '#60742f', '#7a7c3a']), 'leaves_autumn': sprig(N, 6, ['#5a2a14', '#6e3a16', '#7d4d1c'], ['#a35a22', '#b8772c', '#8c3a1c'], 'lobed', edge='#3d2412'), 'ivy': ivy(N, 7), 'dead': dead(N, 11)}
    C = np.zeros((2 * n, 4 * n, 3), F); A = np.zeros((2 * n, 4 * n), F); Nn = np.zeros((2 * n, 4 * n, 3), F)
    for k, c in mk.items():
        i, j = CELLS[k]; a = c.a; pm = X.down(c.c * a[..., None], ss); ed = np.minimum.reduce([np.arange(N), N - 1 - np.arange(N)]) / N; a = a * np.clip(ed * 60, 0, 1)[None, :].astype(F); pm = X.down(c.c * a[..., None], ss); al = X.down(a, ss); nm = X.down(c.nm * a[..., None], ss); T = X.Tile(1, n, 1); full = pm.copy(); w = al.copy()
        for s in (.004, .012, .04, .15): f = 1 - np.clip(w * 4, 0, 1); full += np.stack([T.blur(pm[..., q], s) for q in range(3)], -1) * f[..., None] * 1.; w += T.blur(al, s) * f
        col = full / np.maximum(w, 1e-4)[..., None]; sl = (slice(j * n, j * n + n), slice(i * n, i * n + n)); C[sl] = np.clip(col, 0, 1); A[sl] = np.clip(al * 1.25, 0, 1); z = np.concatenate([nm / np.maximum(al, .2)[..., None], np.ones((n, n, 1), F)], -1); Nn[sl] = z / np.linalg.norm(z, axis=-1, keepdims=True)
    d = M.OUT / 'foliage'; d.mkdir(parents=True, exist_ok=True); p = str(M.TMP / 'fol'); X.png(p + 'c.png', np.concatenate([C, A[..., None]], -1)); X.png(p + 'n.png', Nn * .5 + .5); M.node(M.LIB / 'webp.mjs', [{'in': p + 'c.png', 'out': str(d / 'basecolor.webp'), 'q': 84}, {'in': p + 'n.png', 'out': str(d / 'normal.webp'), 'q': 80}]); (d / 'cells.json').write_text(json.dumps({k: uv(k) for k in CELLS}))

def material(name='foliage', cutoff=.45, tint=None):
    import bpy
    m = bpy.data.materials.get(name)
    if m: return m
    from . import bake; d = M.OUT / 'foliage'; m = bake.image_material(name, d / 'basecolor.webp', d / 'normal.webp', alpha=cutoff, double=True); p = bake.principled(m)[0]; p.inputs['Roughness'].default_value = .72; p.inputs['Specular IOR Level'].default_value = .3; m['foliage'] = 1; return m
if __name__ == '__main__': build()
