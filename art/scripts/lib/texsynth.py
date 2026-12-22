"""Seamless texture synthesis in numpy. Everything is periodic on the unit tile, so every result tiles exactly.
Row 0 = bottom of the image (v up). Heights are in metres; colours are sRGB 0..1 arrays (N,N,3)."""
import numpy as np, zlib, struct
from concurrent.futures import ThreadPoolExecutor
F = np.float32
POOL = ThreadPoolExecutor(6)

class Tile:
    def __init__(s, metres, n=2048, seed=1):
        s.m, s.n, s.seed, s.px = float(metres), n, seed, metres / n
        a = (np.arange(n, dtype=F) + .5) / n
        s.u, s.v = np.meshgrid(a, a)
        f = np.fft.fftfreq(n, 1 / n).astype(F)
        s.fy, s.fx = f[:, None], np.fft.rfftfreq(n, 1 / n).astype(F)[None, :]
        s.r2 = s.fx**2 + s.fy**2
        s._k = 0
    def rng(s, k=None):
        if k is None: s._k += 1; k = 1000 + s._k
        return np.random.default_rng((s.seed, k))
    # ---- noise
    def perlin(s, fx, fy=None, seed=0, u=None, v=None):
        u = s.u if u is None else u; v = s.v if v is None else v; u, v = np.broadcast_arrays(u, v); k = 8
        if u.ndim < 2: return s._perlin(fx, fy, seed, u, v)
        return np.concatenate(list(POOL.map(lambda q: s._perlin(fx, fy, seed, *q), zip(np.array_split(u, k), np.array_split(v, k)))))
    def _perlin(s, fx, fy=None, seed=0, u=None, v=None):
        """periodic gradient noise, about -1..1; integer frequencies; u,v may be warped"""
        fy = fy or fx; u = s.u if u is None else u; v = s.v if v is None else v
        ang = np.random.default_rng((s.seed, seed, fx, fy)).random((fy, fx)).astype(F) * 2 * np.pi
        gx, gy = np.cos(ang), np.sin(ang)
        x, y = u * fx, v * fy
        xi, yi = np.floor(x).astype(np.int32), np.floor(y).astype(np.int32)
        x = (x - xi).astype(F); y = (y - yi).astype(F)
        x0, x1, y0, y1 = xi % fx, (xi + 1) % fx, yi % fy, (yi + 1) % fy
        def g(iy, ix, dx, dy): return gx[iy, ix] * dx + gy[iy, ix] * dy
        w = x * x * x * (x * (x * 6 - 15) + 10); h = y * y * y * (y * (y * 6 - 15) + 10)
        a = g(y0, x0, x, y); a += (g(y0, x1, x - 1, y) - a) * w
        b = g(y1, x0, x, y - 1); b += (g(y1, x1, x - 1, y - 1) - b) * w
        return (a + (b - a) * h) * 1.5
    def fbm(s, fx, octaves=5, seed=0, gain=.5, fy=None, ridged=False, u=None, v=None):
        """0..1 ish (mean .5). ridged -> sharp crests near 1"""
        fy = fy or fx; t = 0; a = 1; tot = 0
        for o in range(octaves):
            if max(fx, fy) << o > s.n // 3: break
            p = s.perlin(fx << o, fy << o, seed + o * 17, u, v)
            t = t + a * ((1 - np.abs(p) * 1.6) if ridged else p); tot += a; a *= gain
        return np.clip(t / tot, 0, 1) if ridged else np.clip(t / tot * .85 + .5, 0, 1)
    def spectral(s, lo, hi, slope=1.0, seed=None, aniso=1.0):
        """band-limited power-law noise (cheap, unwarped); unit variance. aniso>1 stretches along v"""
        w = np.fft.rfft2(s.rng(seed).standard_normal((s.n, s.n)).astype(F))
        r = np.sqrt(s.fx**2 + (s.fy * aniso)**2) + 1e-6
        w *= np.where(r < .5, 0, r**-slope) * np.exp(-(r / hi)**4) * (1 - np.exp(-(r / lo)**4))
        x = np.fft.irfft2(w, s=(s.n, s.n)).astype(F)
        return x / (x.std() + 1e-9)
    def warp(s, freq, amount, seed=0, octaves=3):
        """(u,v) displaced by noise; amount in tile units"""
        return s.u + (s.fbm(freq, octaves, seed + 501) - .5) * 2 * amount, s.v + (s.fbm(freq, octaves, seed + 907) - .5) * 2 * amount
    def worley(s, fx, fy=None, seed=0, jitter=.9, u=None, v=None, edges=True):
        """dict f1, f2, edge (true distance to cell border), id (0..1 random), dx, dy (offset to cell point); distances in cells"""
        fy = fy or fx; u = s.u if u is None else u; v = s.v if v is None else v
        r = np.random.default_rng((s.seed, seed, fx, fy, 7)); P = (.5 + (r.random((fy, fx, 2)) - .5) * jitter).astype(F); ID = r.random((fy, fx)).astype(F)
        x, y = u * fx, v * fy; xi, yi = np.floor(x).astype(np.int32), np.floor(y).astype(np.int32); x = (x - xi).astype(F); y = (y - yi).astype(F)
        f1 = np.full(x.shape, 9, F); f2 = f1.copy(); bx = np.zeros_like(f1); by = bx.copy(); cid = bx.copy()
        nb = [(i, j) for j in (-1, 0, 1) for i in (-1, 0, 1)]
        def off(i, j):
            jj, ii = (yi + j) % fy, (xi + i) % fx
            return P[jj, ii, 0] + i - x, P[jj, ii, 1] + j - y, ID[jj, ii]
        for i, j in nb:
            dx, dy, c = off(i, j); d = np.sqrt(dx * dx + dy * dy); m = d < f1
            f2 = np.where(m, f1, np.minimum(f2, d)); f1 = np.where(m, d, f1)
            bx = np.where(m, dx, bx); by = np.where(m, dy, by); cid = np.where(m, c, cid)
        e = None
        if edges:
            e = np.full(x.shape, 9, F)
            for j in (-2, -1, 0, 1, 2):
                for i in (-2, -1, 0, 1, 2):
                    dx, dy, _ = off(i, j); ex, ey = dx - bx, dy - by; l = np.sqrt(ex * ex + ey * ey)
                    d = np.where(l > 1e-4, (.5 * (dx + bx) * ex + .5 * (dy + by) * ey) / np.maximum(l, 1e-4), 9); e = np.minimum(e, d)
        return dict(f1=f1, f2=f2, edge=e, id=cid, dx=bx, dy=by)
    # ---- filters
    def _filt(s, a, H): return np.fft.irfft2(np.fft.rfft2(a) * H, s=(s.n, s.n)).astype(F)
    def blur(s, a, sx, sy=None):
        """gaussian, sigma in tile units"""
        sy = sx if sy is None else sy
        return s._filt(a, np.exp(-2 * np.pi**2 * ((s.fx * sx)**2 + (s.fy * sy)**2)))
    def drip(s, a, length):
        """smear downwards (gravity = -v) with exponential tail, for stains"""
        line = np.exp(-np.arange(s.n) / (length * s.n)); line = np.concatenate([line[:1], line[:0:-1]]); line /= line.sum()
        return np.clip(np.fft.ifft(np.fft.fft(a, axis=0) * np.fft.fft(line)[:, None], axis=0).real.astype(F), 0, None)
    def sample(s, a, u, v):
        """periodic bilinear lookup"""
        x = u * s.n - .5; y = v * s.n - .5; xi = np.floor(x).astype(np.int64); yi = np.floor(y).astype(np.int64); fx = (x - xi).astype(F); fy = (y - yi).astype(F)
        if a.ndim == 3: fx, fy = fx[..., None], fy[..., None]
        x0, x1, y0, y1 = xi % s.n, (xi + 1) % s.n, yi % s.n, (yi + 1) % s.n
        return (a[y0, x0] * (1 - fx) + a[y0, x1] * fx) * (1 - fy) + (a[y1, x0] * (1 - fx) + a[y1, x1] * fx) * fy
    def curvature(s, h, r):
        """+ on ridges, - in cavities; r in metres; roughly -1..1"""
        c = h - s.blur(h, r / s.m); return np.clip(c / (np.std(c) * 3 + 1e-9), -1, 1)
    def ao(s, h, radii=(.004, .015, .05), k=1.4):
        o = np.ones_like(h)
        for r in radii: o *= np.clip(1 - k * np.clip((s.blur(h, r / s.m) - h) / r, 0, 1), .05, 1)
        return o
    def normal(s, h, strength=1.0):
        dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * s.px) * strength; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / (2 * s.px) * strength
        n = np.stack([-dx, -dy, np.ones_like(h)], -1); return n / np.linalg.norm(n, axis=-1, keepdims=True)
    # ---- layouts
    def rows(s, count, seed=0, vary=.25):
        r = s.rng(seed); w = 1 + (r.random(count) - .5) * 2 * vary; e = np.concatenate([[0], np.cumsum(w / w.sum())]); e[-1] = 1; return e
    def blocks(s, nrows, ncols, seed=0, vary_r=.2, vary_c=.35, u=None, v=None, stagger=True, aligned=False, transpose=False):
        """courses of blocks. returns dict: d (metres to nearest edge), dx, dy, lx, ly (local -1..1), w,h (metres), id (0..1), id2"""
        u = s.u if u is None else u; v = s.v if v is None else v
        if transpose: u, v = v, u
        u = u % 1; v = v % 1; r = s.rng(seed); re = s.rows(nrows, seed + 1, vary_r)
        ri = np.clip(np.searchsorted(re, v, 'right') - 1, 0, nrows - 1)
        o = {k: np.zeros(u.shape, F) for k in ('dx', 'dy', 'lx', 'ly', 'w', 'h', 'id', 'id2')}
        for i in range(nrows):
            m = ri == i
            if not m.any(): continue
            nc = ncols if np.isscalar(ncols) else int(r.integers(ncols[0], ncols[1] + 1))
            w = 1 + (r.random(nc) - .5) * 2 * vary_c; ce = np.concatenate([[0], np.cumsum(w / w.sum())]); ce[-1] = 1
            sh = 0 if aligned else ((i % 2) * .5 / nc + r.random() * .3 / nc if stagger else r.random())
            x = (u[m] + sh) % 1; ci = np.clip(np.searchsorted(ce, x, 'right') - 1, 0, nc - 1)
            cw = np.diff(ce)[ci]; ch = re[i + 1] - re[i]; lx = (x - ce[ci]) / cw * 2 - 1; ly = (v[m] - re[i]) / ch * 2 - 1
            ids = r.random((nc, 2)); o['lx'][m] = lx; o['ly'][m] = ly; o['w'][m] = cw * s.m; o['h'][m] = ch * s.m
            o['id'][m] = ids[ci, 0]; o['id2'][m] = ids[ci, 1]
        o['dx'] = (1 - np.abs(o['lx'])) * o['w'] / 2; o['dy'] = (1 - np.abs(o['ly'])) * o['h'] / 2; o['d'] = np.minimum(o['dx'], o['dy'])
        return o
    def strokes(s, count, length, width, seed=0, angle=None, spread=.3, curve=0., steps=48):
        """anti-aliased random scratches as a 0..1 mask (max blend). length, width in tile units"""
        r = s.rng(seed); out = np.zeros((s.n, s.n), F); w = max(width * s.n, .6); k = int(np.ceil(w * 1.5)) + 1
        oy, ox = np.mgrid[-k:k + 1, -k:k + 1]
        for _ in range(count):
            a = r.random() * 6.283 if angle is None else angle + r.normal() * spread; L = length * (.3 + r.random()); n = max(int(L * s.n / max(w * .5, .5)), 2)
            t = np.linspace(0, 1, n); a2 = a + curve * (t - .5) * r.normal(); x = r.random() * s.n + np.cumsum(np.cos(a2)) * L * s.n / n; y = r.random() * s.n + np.cumsum(np.sin(a2)) * L * s.n / n
            amp = np.sin(np.pi * t)**.5 * (.35 + .65 * r.random()); xi, yi = np.floor(x).astype(int), np.floor(y).astype(int)
            X = xi[:, None, None] + ox; Y = yi[:, None, None] + oy; d = np.hypot(X - x[:, None, None], Y - y[:, None, None])
            np.maximum.at(out, (Y % s.n, X % s.n), (np.clip(1 - d / w, 0, 1) * amp[:, None, None]).astype(F))
        return out
    def splat(s, shape, count, size, seed=0, vary=.4, order='random', aspect=1.0, angle=None, spread=9.):
        """scatter stamps. shape(x,y,rnd)->height 0..1 (<=0 outside) on local -1..1 coords. returns top height, id, layer z, local x, y"""
        r = s.rng(seed); H = np.zeros((s.n, s.n), F); I = np.zeros((s.n, s.n), F); Z = np.zeros((s.n, s.n), F); LX = np.zeros((s.n, s.n), F); LY = np.zeros((s.n, s.n), F)
        for i in range(count):
            sz = size * s.n * (1 + (r.random() - .5) * 2 * vary); a = r.random() * 6.283 if angle is None else angle + r.normal() * spread
            R = int(np.ceil(sz * max(1, aspect))) + 1; cx, cy = r.random(2) * s.n; ix, iy = int(cx), int(cy); y, x = np.mgrid[-R:R + 1, -R:R + 1].astype(F); x -= cx - ix; y -= cy - iy
            c, q = np.cos(a), np.sin(a); lx = (x * c + y * q) / (sz * aspect); ly = (-x * q + y * c) / sz; rnd = r.random(); h = shape(lx, ly, rnd); m = h > 0
            if not m.any(): continue
            yy, xx = np.nonzero(m); Y, X = (yy + iy - R) % s.n, (xx + ix - R) % s.n; z = i / count
            H[Y, X] = h[m]; I[Y, X] = rnd; Z[Y, X] = z; LX[Y, X] = lx[m]; LY[Y, X] = ly[m]
        return H, I, Z, LX, LY

# ---- scalars / colour
def sat(x): return np.clip(x, 0, 1)
def step(a, b, x):
    t = sat((x - a) / (b - a)) if np.ndim(a) or np.ndim(b) or a != b else (x > a).astype(F); return t * t * (3 - 2 * t)
def bevel(d, w):
    """rounded edge profile: 0 at d=0, 1 at d>=w"""
    t = sat(d / w); return np.sqrt(np.clip(1 - (1 - t)**2, 0, 1))
def smin(a, b, k): h = np.clip(k - np.abs(a - b), 0, None) / k; return np.minimum(a, b) - h * h * k * .25
def smax(a, b, k): return -smin(-a, -b, k)
def rgb(h): h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], F)
def ramp(t, stops):
    """stops [(pos,'#hex'),...]"""
    p = [q[0] for q in stops]; c = np.stack([rgb(q[1]) for q in stops]); return np.stack([np.interp(t, p, c[:, i]) for i in range(3)], -1).astype(F)
def mix(a, b, t):
    a = rgb(a) if isinstance(a, str) else a; b = rgb(b) if isinstance(b, str) else b
    if getattr(t, 'ndim', 0) == 2: t = t[..., None]
    return a + (b - a) * t
def lerp(a, b, t): return a + (b - a) * t
def mul(c, f): return c * (f[..., None] if getattr(f, 'ndim', 0) == 2 else f)
def overlay(c, t, amt=.5):
    """t mean .5 brightness modulation"""
    return np.clip(c * (1 + (t[..., None] - .5) * 2 * amt), 0, 1)
def down(a, f):
    n = a.shape[0] // f; return a.reshape(n, f, n, f, *a.shape[2:]).mean((1, 3))
def png(path, a):
    """a: (H,W[,3|4]) 0..1, row 0 bottom"""
    a = np.asarray(a); a = a[..., None] if a.ndim == 2 else a; h, w, c = a.shape
    b = (np.clip(np.nan_to_num(a[::-1]), 0, 1) * 255 + .5).astype(np.uint8); raw = np.concatenate([np.zeros((h, 1), np.uint8), b.reshape(h, -1)], 1).tobytes()
    ch = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
    open(path, 'wb').write(b'\x89PNG\r\n\x1a\n' + ch(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, {1: 0, 3: 2, 4: 6}[c], 0, 0, 0)) + ch(b'IDAT', zlib.compress(raw, 1)) + ch(b'IEND', b''))
