// Modelling kit for JS characters. A "part" is {p:[xyz], uv:[metres], i:[tri], c:[shade per vertex], hard}. Body collects parts, skins them and merges per material.
// Convention for surfaces: u turns from +Z towards +X, v climbs, so u x v points outwards.
import * as THREE from 'three';
import { V } from './rig.js';
export const { PI, sin, cos, abs, min, max, hypot, pow, exp, sign, sqrt, floor, round, atan2 } = Math; export const TAU = PI * 2;
export const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), ss = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); }, bump = (x, w) => exp(-(x * x) / (w * w));
const h3 = (x, y, z) => { const s = sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - floor(s); };
/** value noise 0..1 */
export function noise(x, y = 0, z = 0) { const X = floor(x), Y = floor(y), Z = floor(z), f = (t) => t * t * (3 - 2 * t), a = f(x - X), b = f(y - Y), c = f(z - Z), L = (i, j) => lerp(h3(X, Y + i, Z + j), h3(X + 1, Y + i, Z + j), a); return lerp(lerp(L(0, 0), L(1, 0), b), lerp(L(0, 1), L(1, 1), b), c); }
export const rand = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** piecewise-smooth table lookup: rows [key, ...values] */
export function table(rows) { return (k) => { if (k <= rows[0][0]) return rows[0].slice(1); for (let i = 1; i < rows.length; i++) if (k <= rows[i][0]) { const a = rows[i - 1], b = rows[i], q = rows[i - 2] || a, r = rows[i + 1] || b, d = b[0] - a[0], t = (k - a[0]) / d; return a.slice(1).map((_, n) => { n++; const m0 = i > 1 ? ((b[n] - q[n]) / (b[0] - q[0])) * d : b[n] - a[n], m1 = i < rows.length - 1 ? ((r[n] - a[n]) / (r[0] - a[0])) * d : b[n] - a[n], t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * a[n] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * b[n] + (t3 - t2) * m1; }); } return rows.at(-1).slice(1); }; }
/** superellipse point: angle from +Z towards +X; e < 1 is boxier */
export const oval = (a, rx, rz = rx, e = 1) => { const s = sin(a), c = cos(a); return e === 1 ? [s * rx, c * rz] : [sign(s) * pow(abs(s), e) * rx, sign(c) * pow(abs(c), e) * rz]; };

function mesh(P, U, W, C, nu, nv, flip, hard) { const g = { p: [], uv: [], i: [], c: [], hard }; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = j * nu + i, q = P[k]; g.p.push(q[0], q[1], q[2]); g.uv.push(U[k], W[k]); g.c.push(C ? C[k] : 1); } for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu - 1; i++) { const a = j * nu + i, b = a + 1, c = a + nu, d = c + 1; flip ? g.i.push(a, c, b, b, c, d) : g.i.push(a, b, c, b, d, c); } return g; }
const dist = (a, b) => hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
function arc(P, nu, nv) { const U = [], W = [], mid = nu >> 1; let w = 0; let L = 0; for (let j = 0; j < nv; j++) { let l = 0; for (let i = 1; i < nu; i++) l += dist(P[j * nu + i], P[j * nu + i - 1]); L = max(L, l); } for (let j = 0; j < nv; j++) { if (j) w += dist(P[j * nu + mid], P[(j - 1) * nu + mid]); for (let i = 0; i < nu; i++) { U.push((L * i) / (nu - 1)); W.push(-w); } } return [U, W]; }
/** Plain surface: f(u, v) -> [x,y,z] with u,v in 0..1. shade(u,v) optional. */
export function grid(nu, nv, f, { flip = false, hard = false, shade = null } = {}) { const P = [], C = shade ? [] : null; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv; P.push(f(u, v)); C?.push(shade(u, v)); } const [U, W] = arc(P, nu + 1, nv + 1); return mesh(P, U, W, C, nu + 1, nv + 1, flip, hard); }
/** Armour plate: the surface gets thickness and a rolled, brightened rim on its open edges. closed: u wraps (rings). */
export function plate(nu, nv, f, { closed = false, th = 0.007, rim = 0.005, w = 0.011, flip = false, rimC = 1.45, body = 1, shade = null } = {}) {
  const s0 = f(0.5, 0), s1 = f(0.5, 1), sm = f(0.5, 0.5), lv = dist(s0, sm) + dist(sm, s1), a = f(0, 0.5), b = f(0.25, 0.5), c = f(0.5, 0.5), d = f(0.75, 0.5), e = f(1, 0.5), lu = dist(a, b) + dist(b, c) + dist(c, d) + dist(d, e);
  const line = (n, len) => { const k = min(w / len, 0.2), o = [[0, -th, 0.35], [0, rim * 0.6, rimC], [k * 0.5, rim, rimC], [k, 0.0004, 0.55]]; const L = [...o]; for (let i = 1; i < n; i++) { const t = lerp(k * 1.7, 1 - k * 1.7, (i - 0.5) / (n - 1)); L.push([t, 0, 1]); } for (const q of [...o].reverse()) L.push([1 - q[0], q[1], q[2]]); return L; };
  const A = closed ? Array.from({ length: nu + 1 }, (_, i) => [i / nu, null, 1]) : line(nu, lu), B = line(nv, lv), P = [], C = [], H = 1e-3, S = flip ? -1 : 1;
  for (const [v, ov, cv] of B) for (const [u, ou, cu] of A) {
    const p = f(u, v), u0 = max(u - H, 0), u1 = min(u + H, 1), v0 = max(v - H, 0), v1 = min(v + H, 1), x = f(u1, v), x0 = f(u0, v), y = f(u, v1), y0 = f(u, v0), ax = x[0] - x0[0], ay = x[1] - x0[1], az = x[2] - x0[2], bx = y[0] - y0[0], by = y[1] - y0[1], bz = y[2] - y0[2]; let n = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx]; const l = hypot(...n) || 1; n = n.map((q) => (q / l) * S);
    const edge = ou === null ? ov : ou < 0 || ov < 0 ? -th : max(ou, ov), cc = ou === null ? cv : ou < 0 || ov < 0 ? 0.35 : max(cu, cv) > 1 ? max(cu, cv) : min(cu, cv); P.push([p[0] + n[0] * edge, p[1] + n[1] * edge, p[2] + n[2] * edge]); C.push(cc === 1 ? body * (shade ? shade(u, v) : 1) : cc);
  }
  const [U, W] = arc(P, A.length, B.length); return mesh(P, U, W, C, A.length, B.length, flip, false);
}
/** Tube along points. r: number, [rx,rz] or (t, angle) -> radius. up seeds the frame. caps closes the ends. */
export function tube(pts, r, sides = 6, { up = V(0, 0, 1), caps = true, shade = null, hard = false } = {}) {
  const q = pts.map((p) => (p.isVector3 ? p : V(...p))), n = q.length, P = [], C = shade ? [] : null; let nrm = up.clone(); const T = V(), B = V();
  const ring = (k, t, m) => { T.copy(q[min(k + 1, n - 1)]).sub(q[max(k - 1, 0)]).normalize(); nrm.addScaledVector(T, -nrm.dot(T)); if (nrm.lengthSq() < 1e-6) nrm.set(T.y, T.z, T.x).cross(T); nrm.normalize(); B.copy(T).cross(nrm); for (let i = 0; i <= sides; i++) { const a = (i / sides) * TAU; let R = typeof r === 'function' ? r(t, a) : r; const [ra, rb] = Array.isArray(R) ? R : [R, R], c = cos(a) * ra * m, s = sin(a) * rb * m; P.push([q[k].x + nrm.x * c + B.x * s, q[k].y + nrm.y * c + B.y * s, q[k].z + nrm.z * c + B.z * s]); C?.push(shade(t, a)); } };
  if (caps) ring(0, 0, 0.01); for (let k = 0; k < n; k++) ring(k, k / (n - 1), 1); if (caps) ring(n - 1, 1, 0.01); const nv = P.length / (sides + 1), [U, W] = arc(P, sides + 1, nv); return mesh(P, U, W, C, sides + 1, nv, false, hard);
}
export const lathe = (prof, seg = 14, o = {}) => { const f = (u, j) => { const [r, y] = prof[round(j * (prof.length - 1))]; return [sin(u * TAU) * r, y, cos(u * TAU) * r]; }; return grid(seg, prof.length - 1, f, o); };
export function fromThree(g, { hard = true } = {}) { const n = g.index ? g.toNonIndexed() : g, p = n.attributes.position, o = { p: [...p.array], uv: [], i: [...Array(p.count).keys()], c: Array(p.count).fill(1), hard, box: true }; return o; }
/** Box with chamfered edges */
export function box(w, h, d, b = 0.01) { b = min(b, w * 0.3, h * 0.3, d * 0.3); const H = [w / 2, h / 2, d / 2], g = { p: [], uv: [], i: [], c: [], hard: true, box: true }, poly = (q, c) => { const k = g.p.length / 3; for (const x of q) { g.p.push(...x); g.c.push(c); } for (let i = 1; i < q.length - 1; i++) { const [a, e, f] = [q[0], q[i], q[i + 1]], n = V(e[0] - a[0], e[1] - a[1], e[2] - a[2]).cross(V(f[0] - a[0], f[1] - a[1], f[2] - a[2])), m = V(a[0] + e[0] + f[0], a[1] + e[1] + f[1], a[2] + e[2] + f[2]); n.dot(m) > 0 ? g.i.push(k, k + i, k + i + 1) : g.i.push(k, k + i + 1, k + i); } };
  const pt = (ax, s, a, c) => { const q = [0, 0, 0], u = (ax + 1) % 3, v = (ax + 2) % 3; q[ax] = s * H[ax]; q[u] = a * (H[u] - b); q[v] = c * (H[v] - b); return q; };
  for (let ax = 0; ax < 3; ax++) { const u = (ax + 1) % 3, v = (ax + 2) % 3; for (const s of [-1, 1]) { poly([pt(ax, s, -1, -1), pt(ax, s, 1, -1), pt(ax, s, 1, 1), pt(ax, s, -1, 1)], 1); for (const t of [-1, 1]) { const o = (c) => { const q = [0, 0, 0]; q[ax] = s * (H[ax] - b); q[u] = t * H[u]; q[v] = c * (H[v] - b); return q; }; poly([pt(ax, s, t, -1), pt(ax, s, t, 1), o(1), o(-1)], 1.35); } } }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) poly([[x * H[0], y * (H[1] - b), z * (H[2] - b)], [x * (H[0] - b), y * H[1], z * (H[2] - b)], [x * (H[0] - b), y * (H[1] - b), z * H[2]]], 1.5); return g;
}
/** Extruded outline [[z,y]...] (counter-clockwise seen from +X), thickness along X, bevelled to a sharp-ish edge. */
export function slab(outline, t, bevel = 0.01, { holes = [], curve = 5 } = {}) { const s = outline.isShape ? outline : new THREE.Shape(outline.map((q) => new THREE.Vector2(q[0], q[1]))); if (holes.length) s.holes.push(...holes); const g = new THREE.ExtrudeGeometry(s, { depth: max(t - 2 * min(bevel, t * 0.45), 1e-4), bevelEnabled: true, bevelThickness: min(bevel, t * 0.45), bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, curveSegments: curve }); g.translate(0, 0, -t / 2 + min(bevel, t * 0.45)); g.rotateY(-PI / 2); return fromThree(g); }
/** Double-edged blade along +Y, edge in Z: width(t), thickness(t), fuller 0..1 */
export function blade(y0, y1, wid, thick, rows = 14, { chip = 0, seed = 1, fuller = 0.5 } = {}) { const S = [[1, 0], [0.62, 1], [0.28, 1], [0.2, fuller], [-0.2, fuller], [-0.28, 1], [-0.62, 1], [-1, 0]], sec = [...S, ...S.slice(1, -1).reverse().map(([a, b]) => [a, -b]), [1, 0]]; const f = (u, v) => { const [a, b] = sec[round(u * (sec.length - 1))], c = chip * max(0, noise(v * 31 + seed, a * 3 + 9) - 0.62) * 2.6 * abs(a) ** 6; return [-b * thick(v) * 0.5, lerp(y0, y1, v), a * (wid(v) * 0.5 - c)]; }; const g = grid(sec.length - 1, rows, f, { hard: true, flip: true, shade: (u) => { const [a, b] = sec[round(u * (sec.length - 1))]; return abs(a) === 1 ? 1.5 : b === fuller ? 0.6 : 1; } }); return g; }
/** Coin, face towards +Z */
export function coin(r, t = 0.004, seg = 8) { const g = { p: [], uv: [], i: [], c: [], hard: false }, ring = (R, z, c) => { for (let i = 0; i < seg; i++) { const a = (i / seg) * TAU; g.p.push(sin(a) * R, cos(a) * R, z); g.uv.push(sin(a) * R, cos(a) * R); g.c.push(c); } }; g.p.push(0, 0, t * 0.2); g.uv.push(0, 0); g.c.push(1.25); ring(r * 0.72, t * 0.2, 0.7); if (seg > 8) ring(r * 0.86, t * 0.6, 1.5); ring(r, seg > 8 ? -t * 0.4 : t * 0.5, seg > 8 ? 0.8 : 1.45); const rings = seg > 8 ? 2 : 1; for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; g.i.push(0, 1 + j, 1 + i); for (let k = 0; k < rings; k++) { const a = 1 + k * seg; g.i.push(a + i, a + j, a + seg + i, a + j, a + seg + j, a + seg + i); } } return g; }
export const spike = (len, r, sides = 5, bend = 0) => tube([[0, 0, 0], [0, len * 0.4, bend * 0.25], [0, len * 0.75, bend * 0.62], [0, len, bend]], (t) => r * (1 - t * 0.94), sides, { hard: true, shade: (t) => 0.7 + t * 0.7 });
export const merge = (...gs) => { const o = { p: [], uv: [], i: [], c: [], hard: gs[0].hard, box: gs[0].box }; for (const g of gs) { const k = o.p.length / 3; o.p.push(...g.p); o.uv.push(...g.uv); o.c.push(...g.c); o.i.push(...g.i.map((x) => x + k)); } return o; };
/** at(x,y,z, rx,ry,rz, scale) -> Matrix4 (Euler YXZ) */
export const at = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), typeof s === 'number' ? V(s, s, s) : V(...s));
export const xf = (g, m) => { const v = V(), o = { ...g, p: [] }; for (let i = 0; i < g.p.length; i += 3) { v.set(g.p[i], g.p[i + 1], g.p[i + 2]).applyMatrix4(m); o.p.push(v.x, v.y, v.z); } return o; };

const swap = (n) => (/L(\d?)$/.test(n) ? n.replace(/L(\d?)$/, 'R$1') : /R(\d?)$/.test(n) ? n.replace(/R(\d?)$/, 'L$1') : n);
export class Body {
  constructor(rig, tiles = {}) { this.rig = rig; this.tiles = tiles; this.b = new Map(); this.sockets = new Map(); this.id = Object.fromEntries(rig.names.map((n, i) => [n, i])); }
  /** Weights by distance to bone segments. */
  near(bones, power = 4, floorD = 0.02) { const S = bones.map((n) => [n, this.rig.head[n], this.rig.tail[n]]), ab = V(), ap = V(); return (p) => { const out = {}; for (const [n, a, b] of S) { ab.subVectors(b, a); ap.subVectors(p, a); const t = clamp(ap.dot(ab) / ab.lengthSq()); out[n] = 1 / pow(ap.addScaledVector(ab, -t).length() + floorD, power); } return out; }; }
  /**
   * mat: material key. g: part. o.on: bone whose rest frame the part is written in (also its default weight) ; o.w: {bone:weight} or p -> weights ; o.m extra matrix ;
   * o.mirror: also add the other side (names ...L <-> ...R) ; o.tint [r,g,b] or number ; o.k tile multiplier ; o.grime 0..1 ; o.ao(p) multiplier ; o.socket: put it rigidly under this socket in metres instead of skinning it.
   */
  add(mat, g, o = {}) { this.#put(mat, g, o, false); if (o.mirror) this.#put(mat, g, o, true); return this; }
  #put(mat, g, { on = null, w = null, m = null, tint = 1, k = 1, grime = 0.35, ao = null, socket = null }, mir) {
    const M = new THREE.Matrix4(); if (on) M.copy(this.rig.M[on]); if (m) M.multiply(m); const store = socket ? (this.sockets.get(socket) || this.sockets.set(socket, new Map()).get(socket)) : this.b, B = store.get(mat) || store.set(mat, { p: [], n: [], uv: [], c: [], si: [], sw: [], i: [] }).get(mat);
    const T = (this.tiles[mat] || 0.5) / k, t = Array.isArray(tint) ? tint : [tint, tint, tint], P = [], v = V(); for (let i = 0; i < g.p.length; i += 3) P.push(v.set(g.p[i], g.p[i + 1], g.p[i + 2]).applyMatrix4(M).clone()); if (mir) for (const q of P) q.x *= -1;
    let I = g.i, idx = null; if (mir) { I = []; for (let i = 0; i < g.i.length; i += 3) I.push(g.i[i], g.i[i + 2], g.i[i + 1]); }
    const N = P.map(() => V()), a = V(), b = V(), F = []; for (let i = 0; i < I.length; i += 3) { a.subVectors(P[I[i + 1]], P[I[i]]); b.subVectors(P[I[i + 2]], P[I[i]]); const f = a.clone().cross(b); F.push(f); if (!g.hard) for (let j = 0; j < 3; j++) N[I[i + j]].add(f); }
    if (!g.hard) { const W = new Map(); P.forEach((q, i) => { const key = `${round(q.x * 2e4)},${round(q.y * 2e4)},${round(q.z * 2e4)}`; const e = W.get(key); e ? e.push(i) : W.set(key, [i]); }); for (const e of W.values()) if (e.length > 1) { const s = V(); for (const i of e) s.add(N[i]); for (const i of e) N[i].copy(s); } }
    const wf = typeof w === 'function' ? w : () => w || { [on]: 1 }, base = B.p.length / 3, cache = socket ? null : P.map((q) => { let e = wf(mir ? v.set(-q.x, q.y, q.z) : q); e = Object.entries(e).filter((x) => x[1] > 1e-4).sort((x, y) => y[1] - x[1]).slice(0, 4); const s = e.reduce((x, y) => x + y[1], 0) || 1; return e.map(([n, x]) => [this.id[mir ? swap(n) : n], x / s]); });
    const push = (i, n) => { const q = P[i]; B.p.push(q.x, q.y, q.z); const l = n.length() || 1; B.n.push(n.x / l, n.y / l, n.z / l); if (g.box) { const x = g.p[i * 3], y = g.p[i * 3 + 1], z = g.p[i * 3 + 2], [ax, ay, az] = [abs(n.x), abs(n.y), abs(n.z)]; ax > ay && ax > az ? B.uv.push(z / T, -y / T) : ay > az ? B.uv.push(x / T, z / T) : B.uv.push(x / T, -y / T); } else B.uv.push(g.uv[i * 2] / T, g.uv[i * 2 + 1] / T);
      const gr = 1 - grime * ss(0.35, 0.8, noise(q.x * 11 + 5, q.y * 11, q.z * 11) * 0.65 + noise(q.x * 37, q.y * 37, q.z * 37 + 3) * 0.35), s = (g.c[i] ?? 1) * gr * (ao ? ao(q) : 1); B.c.push(t[0] * s, t[1] * s, t[2] * s); if (cache) for (let j = 0; j < 4; j++) { B.si.push(cache[i][j]?.[0] ?? 0); B.sw.push(cache[i][j]?.[1] ?? 0); } };
    if (g.hard) { let k2 = 0; for (let i = 0; i < I.length; i += 3) for (let j = 0; j < 3; j++) { push(I[i + j], F[i / 3]); B.i.push(base + k2++); } } else { P.forEach((_, i) => push(i, N[i])); for (const x of I) B.i.push(base + x); }
  }
  #geo(B, skin) { const g = new THREE.BufferGeometry(), A = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); A('position', B.p, 3); A('normal', B.n, 3); A('uv', B.uv, 2); A('color', B.c, 3); if (skin) { g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(B.si, 4)); A('skinWeight', B.sw, 4); } g.setIndex(B.i); g.computeBoundingSphere(); return g; }
  /** Skin the parts to bones that already exist (same names, same rest pose, metres). */
  graft(bones, parent, mats, name) { const n = this.rig.names, list = n.map((k) => bones[k] || bones.root), sk = new THREE.Skeleton(list, n.map((k) => this.rig.M[bones[k] ? k : 'root'].clone().invert())); for (const [k, B] of this.b) { const m = new THREE.SkinnedMesh(this.#geo(B, true), mats[k]); m.name = `${name}_${k}`; parent.add(m); m.updateMatrixWorld(true); m.bind(sk, new THREE.Matrix4()); m.normalizeSkinWeights(); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; } }
  /** -> {scene, animations, rig} shaped like a parsed gltf */
  finish(name, mats, scale = 1, extra = {}) {
    const { root, bones, skeleton } = this.rig.build(scale), scene = new THREE.Group(); scene.name = name; scene.add(root); const M = (k) => { if (!mats[k]) throw new Error(`${name}: no material ${k}`); return mats[k]; };
    for (const [k, B] of this.b) { const m = new THREE.SkinnedMesh(this.#geo(B, true), M(k)); m.name = `${name}_${k}`; root.add(m); m.updateMatrixWorld(true); m.bind(skeleton, m.matrixWorld); m.normalizeSkinWeights(); m.castShadow = m.receiveShadow = k !== 'glow'; m.frustumCulled = false; }
    for (const [s, map] of this.sockets) for (const [k, B] of map) { const m = new THREE.Mesh(this.#geo(B, false), M(k)); m.name = `${s}_${k}`; m.castShadow = m.receiveShadow = k !== 'glow'; bones[s].add(m); }
    return { scene, scenes: [scene], animations: extra.animations || [], built: true, rig: { stride: scale, ...extra.rig } };
  }
}
