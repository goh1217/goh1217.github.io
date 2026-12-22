// Shared humanoid pieces: undersuit, limb plates, gauntlets, boots, cloth, chains. All authored on the 1.8 m rest pose.
import { V } from './rig.js';
import { TAU, PI, abs, at, bump, clamp, coin, cos, exp, grid, lerp, max, min, noise, oval, plate, pow, sin, ss, table, tube, xf, floor } from './geo.js';
/** Torso section at height y: [rx, rz, zc] */
export const TORSO = table([[0.8, 0.125, 0.09, -0.005], [0.88, 0.158, 0.112, -0.005], [0.95, 0.16, 0.11, 0], [1.06, 0.138, 0.098, 0.002], [1.2, 0.152, 0.11, 0.002], [1.34, 0.176, 0.122, 0], [1.43, 0.15, 0.1, -0.008], [1.49, 0.075, 0.07, -0.016], [1.56, 0.056, 0.058, -0.006], [1.62, 0.054, 0.056, 0]]);
const ringAt = (T, y, a, off = 0, e = 0.9) => { const [rx, rz, zc] = T(y), [x, z] = oval(a, rx + off, rz + off, e); return [x, y, z + zc]; };
/** Soft body under the armour. m: girth */
export function undersuit(B, mat, { m = 1, tint = 1, legs = true, arms = true, torso = true, k = 1, T = TORSO } = {}) {
  const o = { tint, k };
  if (torso) B.add(mat, grid(20, 22, (u, v) => { const y = lerp(0.8, 1.62, v), q = ringAt(T, y, u * TAU); return [q[0] * lerp(m, 1, ss(1.44, 1.5, y)), y, q[2] * lerp(m, 1, ss(1.44, 1.5, y))]; }), { ...o, w: B.near(['hips', 'spine', 'chest', 'neck'], 6) });
  if (legs) B.add(mat, tube([[0.085, 0.95, 0], [0.09, 0.88, 0.002], [0.094, 0.78, 0.004], [0.097, 0.66, 0.01], [0.1, 0.56, 0.015], [0.1, 0.495, 0.018], [0.101, 0.43, 0.008], [0.102, 0.34, -0.012], [0.102, 0.22, -0.018], [0.102, 0.1, -0.022]], (t) => [0.085, 0.092, 0.088, 0.078, 0.066, 0.06, 0.06, 0.063, 0.052, 0.044][Math.round(t * 9)] * m, 12), { ...o, mirror: true, w: (p) => { const k2 = ss(0.55, 0.44, p.y), h = ss(0.84, 0.95, p.y) * 0.7; return { hips: h, thighL: (1 - k2) * (1 - h), shinL: k2 }; } });
  if (arms) { const a = B.rig.head.upperarmL, e = B.rig.head.forearmL, w = B.rig.head.handL, P = []; const R = [0.066, 0.07, 0.062, 0.056, 0.052, 0.048, 0.05, 0.047, 0.04, 0.034]; for (let i = 0; i < 10; i++) { const t = i / 9; P.push(t < 0.5 ? a.clone().lerp(e, (t / 0.5) * 1.08 - 0.08) : e.clone().lerp(w, (t - 0.5) / 0.5)); } B.add(mat, tube(P, (t) => R[Math.round(t * 9)] * m, 10), { ...o, mirror: true, w: B.near(['shoulderL', 'upperarmL', 'forearmL', 'handL'], 6) }); }
}
/** Closed fist around the weapon socket plus a back-of-hand plate. */
export function fist(B, S, mat, plateMat, { r = 0.022, tint = 1, pt = 1, s = 1 } = {}) {
  const on = 'weapon' + S, w = { ['hand' + S]: 1 }, M = B.rig.M[on].clone().invert(), wr = B.rig.head['hand' + S].clone().applyMatrix4(M), a0 = Math.atan2(wr.x, wr.z); // direction of the wrist seen from the grip
  for (let i = 0; i < 4; i++) { const y = (i - 1.5) * 0.024 * s, R = (r + 0.013) * s, pts = []; const sg = S === 'L' ? 1 : -1; for (let j = 0; j <= 7; j++) { const a = a0 + sg * lerp(0.5, 5.1, j / 7); pts.push([sin(a) * R, y, cos(a) * R]); } B.add(mat, tube(pts, (t) => (0.0145 - t * 0.003) * s, 6, { up: V(0, 1, 0) }), { on, w, tint }); }
  B.add(mat, tube([wr.toArray(), [wr.x * 0.55, wr.y * 0.55, wr.z * 0.55], [wr.x * 0.2, 0, wr.z * 0.2]], (t) => [0.034 * s, (0.03 + t * 0.022) * s], 8, { up: V(1, 0, 0) }), { on, w, tint });
  const n = V(wr.x, 0, wr.z).normalize(), side = V(n.z, 0, -n.x).multiplyScalar(S === 'L' ? 1 : -1);
  B.add(plateMat, plate(6, 5, (u, v) => { const a = (u - 0.5) * 1.9, R = 0.05 * s, c = lerp(0.085, -0.045, v) * s, h = 0.018 * s + cos(a) * R * 0.72; return [n.x * c + side.x * h, wr.y * lerp(1, 0, v) + sin(a) * R * 1.05, n.z * c + side.z * h]; }, { w: 0.008, flip: S !== 'L' }), { on, w, tint: pt });
}
/** Boot or sabaton: ridge > 0 gives overlapping lames */
export function boot(B, mat, { s = 1, tint = 1, ridge = 0.006, len = 1, mirror = true, point = 0 } = {}) {
  const T = table([[0, 0.034, 0.085], [0.12, 0.046, 0.115], [0.3, 0.048, 0.125], [0.45, 0.05, 0.1], [0.7, 0.055, 0.066], [0.88, 0.045, 0.05], [1, 0.02, 0.028]]), xc = B.rig.head.footL.x;
  B.add(mat, grid(14, 26, (u, v) => { const a = u * TAU, [w0, h0] = T(v), rd = ridge * ((v * 7) % 1) * ss(0.3, 0.4, v), w = w0 * s + rd, h = h0 * s + rd * 1.5, c = cos(a), y = c > 0 ? 0.03 + c ** 0.8 * (h - 0.03) : 0.03 + Math.max(c * 2.4, -1) * 0.03; return [xc + 0.016 * v - Math.sign(sin(a)) * pow(abs(sin(a)), 0.7) * w, max(y, 0.001) + 0.03 * ss(0.66, 1, v), lerp(-0.088, 0.175 * len + point, v) * 1]; }, { shade: (u, v) => 0.6 + 0.8 * ((v * 7) % 1) }), { tint, mirror, w: (p) => ({ footL: 1 }) });
  B.add(mat, tube([[xc, 0.07, -0.022], [xc, 0.12, -0.022], [xc, 0.17, -0.02]], () => [0.054 * s, 0.05 * s], 12), { tint, mirror, w: { footL: 0.45, shinL: 0.55 } });
}
/** Ring plate round a bone: r(t, angle) radius at t along [y0,y1] in the bone frame, arc = half-angle or null for closed, mid = centre angle */
export function band(B, mat, bone, y0, y1, r, { arc = null, mid = 0, nu = 13, nv = 3, e = 1, mirror = true, w = null, tint = 1, ...o } = {}) {
  B.add(mat, plate(nu, nv, (u, v) => { const a = arc ? mid + lerp(-arc, arc, u) : u * TAU, R = r(v, a), [x, z] = Array.isArray(R) ? oval(a, R[0], R[1], e) : oval(a, R, R, e); return [x, lerp(y0, y1, v), z]; }, { closed: !arc, ...o }), { on: bone, w, tint, mirror });
}
/** Leg and arm harness. g: bulk, tint base, flare: cuff width */
export function harness(B, mat, { g = 1, tint = 1, flare = 1, spikes = 0 } = {}) {
  const rib = (a, d = 0.05) => 1 + d * bump(a, 0.16);
  band(B, mat, 'thighL', 0.09, 0.35, (t, a) => (lerp(0.108, 0.083, t) + 0.006 * sin(t * PI)) * g * rib(a), { arc: 2.3, tint, nv: 4 });
  band(B, mat, 'thighL', 0.31, 0.4, (t, a) => lerp(0.09, 0.083, t) * g * rib(a, 0.1), { arc: 1.7, tint, nv: 2 });
  B.add(mat, plate(12, 7, (u, v) => { const a = lerp(-1.75, 1.75, u), b = lerp(-1.25, 1.25, v), R = 0.077 * g * cos(b * 0.86) + 0.012, pk = 1 + 0.22 * bump(a, 0.35) * bump(b, 0.6); return [sin(a) * R * 1.02, sin(b) * 0.078 * g, cos(a) * R * pk + 0.008]; }), { on: 'shinL', mirror: true, tint, w: { thighL: 0.5, shinL: 0.5 } }); // poleyn
  B.add(mat, plate(6, 5, (u, v) => { const a = lerp(-1.1, 1.1, u), r = lerp(0.02, 0.075, v) * g; return [(0.07 + 0.012 * sin(v * PI)) * g, sin(a) * r * 0.95, cos(a) * r * -1 + 0.005]; }, { flip: true }), { on: 'shinL', mirror: true, tint, w: { thighL: 0.5, shinL: 0.5 } });
  band(B, mat, 'shinL', 0.055, 0.385, (t, a) => { const r = table([[0, 0.076], [0.3, 0.079], [0.7, 0.06], [1, 0.062]])(t)[0] * g; return [r, r * (1.02 + 0.13 * bump(a, 0.22))]; }, { tint, nv: 7 });
  band(B, mat, 'upperarmL', 0.13, 0.25, (t, a) => lerp(0.077, 0.069, t) * g * rib(a), { tint, nv: 2 });
  B.add(mat, plate(12, 7, (u, v) => { const a = lerp(-1.9, 1.9, u) + PI, b = lerp(-1.25, 1.25, v), R = 0.063 * g * cos(b * 0.86) + 0.01, pk = 1 + 0.42 * bump(a - PI, 0.4) * bump(b, 0.5); return [sin(a) * R, sin(b) * 0.066 * g, cos(a) * R * pk]; }), { on: 'forearmL', mirror: true, tint, w: { upperarmL: 0.5, forearmL: 0.5 } }); // couter
  band(B, mat, 'forearmL', 0.045, 0.25, (t, a) => { const r = lerp(0.064, 0.05, ss(0, 0.62, t)) + 0.028 * flare * ss(0.62, 1, t); return r * g * rib(a - PI, 0.07); }, { tint, nv: 6 });
}
/** Hanging cloth. f(u,v) gives the smooth surface (u 0..1 across, v 0..1 down); folds and torn hem are added here. */
export function cloth(B, mat, f, { nu = 20, nv = 14, folds = 5, amp = 0.02, torn = 0.12, seed = 1, w, tint = 1, k = 1, dir = null, shade = null, flip = true, holes = 0 } = {}) {
  const at_ = (u, v) => { const cut = 1 - torn * pow(noise(u * nu * 0.45 + seed * 7, seed), 2) * 1.6 - torn * 0.35 * noise(u * nu * 1.1, seed + 3), V2 = v * cut, p = f(u, V2), q = f(min(u + 0.01, 1), V2), r = f(max(u - 0.01, 0), V2), dx = q[0] - r[0], dz = q[2] - r[2], l = Math.hypot(dx, dz) || 1, A = amp * (0.25 + V2) * (sin(u * folds * TAU + seed + 1.5 * noise(u * 3, V2 * 2, seed)) + 0.6 * (noise(u * 9 + seed, V2 * 2.5) - 0.5)); const d = dir || [dz / l, 0, -dx / l]; return [p[0] + d[0] * A, p[1], p[2] + d[2] * A]; };
  B.add(mat, grid(nu, nv, at_, { flip, shade: (u, v) => (0.72 + 0.35 * sin(u * folds * TAU + seed + 1.5 * noise(u * 3, v * 2, seed))) * lerp(1, 0.6, v * v) * (shade ? shade(u, v) : 1) }), { w, tint, k, grime: 0.45 }); return at_;
}
/** Weights for cloth on cloak_C/L/R 1..3 (with `chest` at the top) */
export const cloakW = (p) => { const u = clamp(p.x / 0.21, -1, 1), S = [['C', 1 - abs(u)], ['L', max(u, 0)], ['R', max(-u, 0)]], y = p.y, a = ss(1.42, 1.28, y), k12 = ss(1.16, 0.96, y), k23 = ss(0.82, 0.62, y), o = { chest: 1 - a }; for (const [s, q] of S) { o[`cloak_${s}1`] = q * a * (1 - k12); o[`cloak_${s}2`] = q * a * k12 * (1 - k23); o[`cloak_${s}3`] = q * a * k12 * k23; } return o; };
/** Weights for skirts on robe_F/B/L/R 1..2; legs: how much the thighs and shins push it. low extends the hem to the shins. */
export const robeW = (legs = 0.25, top = 0.98) => (p) => { const a = Math.atan2(p.x, p.z), F = max(cos(a), 0) ** 2, K = max(-cos(a), 0) ** 2, L = max(sin(a), 0) ** 2, R = max(-sin(a), 0) ** 2, t = ss(top, top - 0.12, p.y), k = ss(0.82, 0.66, p.y), g = legs * ss(0.95, 0.7, p.y), side = ss(-0.07, 0.07, p.x), sn = ss(0.52, 0.3, p.y) * 0.5 * abs(side * 2 - 1), o = { hips: 1 - t }; for (const [s, q] of [['F', F], ['B', K], ['L', L], ['R', R]]) { o[`robe_${s}1`] = q * t * (1 - k) * (1 - g); o[`robe_${s}2`] = q * t * k * (1 - g); } o.thighL = t * g * side * (1 - sn); o.thighR = t * g * (1 - side) * (1 - sn); o.shinL = t * g * side * sn; o.shinR = t * g * (1 - side) * sn; return o; };
/** String of overlapping coins hanging or draped along pts (arrays); normal(p) gives the facing direction */
export function coins(B, mat, pts, normal, { r = 0.02, gap = 0.028, w, tint = 1, rnd = Math.random, seg = 7 } = {}) {
  let carry = 0; for (let i = 1; i < pts.length; i++) { const a = V(...pts[i - 1]), b = V(...pts[i]), L = a.distanceTo(b); while (carry < L) { const p = a.clone().lerp(b, carry / L), n = V(...normal(p)); n.x += (rnd() - 0.5) * 0.5; n.y += 0.12 + (rnd() - 0.5) * 0.35; n.z += (rnd() - 0.5) * 0.5; n.normalize(); const R = r * lerp(0.85, 1.15, rnd()), ry = Math.atan2(n.x, n.z), rx = -Math.asin(clamp(n.y, -1, 1)); B.add(mat, coin(R, 0.005, seg), { m: at(p.x + n.x * 0.006, p.y + n.y * 0.006, p.z + n.z * 0.006, rx, ry, rnd() * 6), w, tint: tint * lerp(0.75, 1.3, rnd()), grime: 0.2 }); carry += gap; } carry -= L; }
}
/** Chain of alternating links along pts */
export function chain(B, mat, pts, { r = 0.012, t = 0.0035, w, tint = 1, socket = null } = {}) {
  const q = pts.map((p) => V(...p)); let carry = 0, n = 0; for (let i = 1; i < q.length; i++) { const L = q[i - 1].distanceTo(q[i]), d = q[i].clone().sub(q[i - 1]).normalize(); while (carry < L) { const c = q[i - 1].clone().addScaledVector(d, carry), s = V(0, 0, 1); s.addScaledVector(d, -s.dot(d)); if (s.lengthSq() < 0.01) s.set(1, 0, 0); s.normalize(); if (n++ % 2) s.cross(d); const ring = []; for (let k = 0; k <= 6; k++) { const a = (k / 6) * TAU; ring.push(c.clone().addScaledVector(d, cos(a) * r * 1.35).addScaledVector(s, sin(a) * r * 0.8)); } B.add(mat, tube(ring, t, 4, { caps: false }), { w, tint, socket, grime: 0.3 }); carry += r * 1.9; } carry -= L; }
}
