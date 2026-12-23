// SUNDER ISLE layout: the whole island as numbers. Pure data and maths (no DOM), so node tests and the game build the same place.
// Metres, Y up, sea level 0. x east, z south, the spire at the origin. Characters at yaw 0 face +Z (south).
import * as THREE from 'three';
import { clamp, lerp, smoothstep as ss, rng } from '../../engine/util.js';
export const SIZE = 420, N = 421, HALF = SIZE / 2, SEA = 0;

// ------------------------------------------------------------------ noise
const hash = (x, y) => { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function noise2(x, y) { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v) * 2 - 1; }
export const fbm = (x, y, o = 4) => { let a = 0.55, s = 0; for (let i = 0; i < o; i++) { s += a * noise2(x, y); [x, y] = [1.6 * x + 1.2 * y + 3.1, -1.2 * x + 1.6 * y + 7.7]; a *= 0.48; } return s; };

// ------------------------------------------------------------------ places
export const START = { x: 6, z: 166, yaw: Math.PI };
export const RUINS = { x: 112, z: 108, y: 17 }, GLADE = { x: -118, z: -110, y: 15 }, CAVE = { x: -130, z: 122 }, STACK = { x: 112, z: -194, y: 45 }, LAUNCH = { x: 98, z: -112, y: 61 }, CROSS = { x: 0, z: 78, y: 9 };
export const SPIRE = { x: 0, z: 0, y: 24, arenaY: 66, arenaR: 16, wall: 24 };
/** Shaft ledges by angle from the sea slot. Tide peaks at TIDE.high; anything above it is safe. */
export const TIDE = { low: -0.4, high: 12.4 };
const LEDGES = [{ a: [0.35, 1.45], y: 4.4 }, { a: [1.45, 2.65], y: 9 }, { a: [2.65, 3.95], y: 14 }, { a: [3.95, 5.05], y: 19.5 }], PIT_R = 15, PIT_IN = 7.4, RIM = 26, SLOT = 1.25;
export const caveAngle = (x, z) => { let a = Math.atan2(z - CAVE.z, x - CAVE.x) - SLOT; while (a < 0) a += Math.PI * 2; return a; };
/** Point in the shaft at angle a from the slot, r metres from the middle */
export const cavePoint = (a, r) => ({ x: CAVE.x + Math.cos(a + SLOT) * r, z: CAVE.z + Math.sin(a + SLOT) * r });
export const CAVE_LEDGES = LEDGES;
/** Rock fins and sea stacks: [x, z, radius, top] */
export const PINNACLES = [[-34, 122, 5.5, 24], [52, 54, 5, 27], [-62, 22, 6, 30], [30, -70, 5, 31], [-30, -84, 6, 28], [62, 142, 5, 30], [-92, -36, 5.5, 32], [40, -176, 6.5, 47], [70, -170, 5, 40], [148, 34, 6, 33], [-168, -8, 6, 26], [-60, 168, 5, 21], [84, 176, 5, 24], [164, -60, 6, 44], [-40, -170, 6, 34], [128, -30, 5, 36]];
/** Trodden paths; y graded where given, otherwise laid on the land. */
export const PATHS = [
  { w: 2.6, p: [[0, 118], [2, 98], [0, 78, 9], [3, 58, 13], [0, 44, 19], [0, 28, 24]] },
  { w: 2.4, p: [[0, 78, 9], [26, 86], [48, 84], [74, 96, 15], [92, 106, 17]] },
  { w: 2.4, p: [[0, 78, 9], [-26, 88], [-56, 90], [-86, 100, 5], [-104, 98, 3], [-122, 84, 2.4], [-150, 88, 1.6]] },
  { w: 2.4, p: [[0, 58, 13], [-26, 50], [-46, 26], [-52, -10], [-66, -46], [-92, -84, 14], [-106, -100, 15]] },
  { w: 2.4, p: [[3, 58, 13], [30, 40], [46, 14], [54, -22], [70, -46, 16], [94, -56, 24], [118, -58, 32], [138, -72, 41], [142, -92, 50], [130, -106, 58], [112, -112, 61]] },
  { w: 2, p: [[-66, -46], [-34, -52], [4, -56], [36, -48], [54, -22]] },
];
const segs = []; for (const q of PATHS) for (let i = 0; i < q.p.length - 1; i++) segs.push([q.p[i], q.p[i + 1], q.w]);
/** distance to nearest path and graded height there */
export function pathAt(x, z) {
  let d = 1e9, y = NaN, w = 2; for (const [a, b, sw] of segs) { const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)), q = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); if (q < d) { d = q; w = sw; const ya = a[2] ?? landY(a[0], a[1]), yb = b[2] ?? landY(b[0], b[1]); y = lerp(ya, yb, t); } }
  return { d, y, w };
}
const landCache = new Map(); const landY = (x, z) => { const k = x + ',' + z; let v = landCache.get(k); if (v === undefined) landCache.set(k, (v = land(x, z))); return v; };

/** Height before paths are cut. */
function land(x, z) {
  const r = Math.hypot(x, z), ux = x / (r || 1), uz = z / (r || 1), n1 = fbm(x / 85 + 4, z / 85), n2 = fbm(x / 26 + 9, z / 26 + 2), n3 = fbm(x / 7, z / 7, 3);
  const beach = ss(0.5, 0.82, ux * -0.8 + uz * 0.6), e = 178 + 13 * noise2(ux * 2.2 + 5, uz * 2.2) + n2 * 9 - r;
  let h = e < 0 ? Math.max(-14, e * lerp(0.7, 0.2, beach)) : 4 * ss(0, 34, e) + 5 * ss(22, 90, e) * (1 - beach * 0.4) + (n1 * 8 + n2 * 2.6) * ss(6, 60, e);
  h += (1 - beach) * (10 + n1 * 6) * ss(-1, 3.5, e + n3 * 3); // sea cliffs everywhere but the south-west strand
  h += n3 * 0.55 * ss(4, 20, e);
  const f = Math.hypot(x + 112, z + 96); h += ss(86, 20, f) * (6 + n2 * 9); // forest hills
  { const k = fbm((x * 0.8 + z * 0.6) / 40 + 3, (z * 0.8 - x * 0.6) / 40 + 8) + n3 * 0.04, far = ss(52, 66, r) * ss(14, 30, e) * ss(30, 44, Math.hypot(x, z - 100)); h += far * (6 + n1 * 3) * ss(0.2, 0.25, k) + far * 5 * ss(0.4, 0.44, k); } // stray outcrops
  // north-east crags: three sheer steps
  const c = Math.hypot(x - 110, z + 102) + n2 * 13 + n3 * 3, cl = ss(1, 5, e + n3 * 2); h += cl * ((14 + n1 * 3) * ss(74, 69, c) + 16 * ss(55, 50.5, c) + 15 * ss(37, 32.5, c)); if (c < 60) h = lerp(h, 61, ss(34, 24, c) * cl);
  // the spire's mound
  const m = r + n3 * 3 + n2 * 4; h += 12 * ss(47, 41, m); h = lerp(h, SPIRE.y, ss(38, 29, r + n3 * 2));
  // ruin terrace
  const t = Math.hypot(x - RUINS.x, z - RUINS.z) + n3 * 1.6; h = lerp(h, RUINS.y, ss(47, 35, t));
  const g = Math.hypot(x - GLADE.x, z - GLADE.z); h = lerp(h, GLADE.y + n3 * 0.2, ss(28, 17, g)); const q = Math.hypot(x - CROSS.x, z - CROSS.z); h = lerp(h, CROSS.y, ss(24, 11, q));
  const o = Math.hypot(x - 0, z - 108); h = lerp(h, Math.min(h, 10), ss(34, 20, o)); // landing meadow
  // start headland
  const s = Math.hypot((x - 6) * 0.85, z - 170) + n3 * 1.8 + n2 * 2; h = Math.max(h, lerp(-20, 31 + n3 * 0.5, ss(21.5, 17.5, s)));
  for (const [px, pz, pr, top] of PINNACLES) { const d = Math.hypot(x - px, z - pz); if (d < pr + 5) { const j = d + noise2(x / 2.6 + px, z / 2.6) * 1.1; h = Math.max(h, lerp(h, top + n3 * 0.5, ss(pr + 1.8, pr - 0.6, j)), lerp(-20, top * 0.45, ss(pr + 4.4, pr + 2.6, j + n3))); } }
  { const d = Math.hypot(x - STACK.x, z - STACK.z), j = d + noise2(x / 3, z / 3) * 1.2; h = Math.max(h, lerp(-20, STACK.y, ss(10.5, 8, j))); if (d < 7) h = STACK.y; }
  { const d = Math.hypot(x - LAUNCH.x, z - LAUNCH.z); h = lerp(h, LAUNCH.y, ss(13, 7, d)); }
  return h;
}
function cave(x, z, h) {
  const dx = x - CAVE.x, dz = z - CAVE.z, d = Math.hypot(dx, dz), n = noise2(x / 5, z / 5) * 1.3; if (d > 42) return h;
  h = Math.max(h, lerp(-20, RIM, ss(29, 25.5, d + n * 1.6))); if (d < 27) h = lerp(h, RIM, ss(27, 24, d));
  // the slot: open to the sea to the east-south-east (angle 0)
  const al = dx * Math.cos(SLOT) + dz * Math.sin(SLOT), ac = dz * Math.cos(SLOT) - dx * Math.sin(SLOT), slot = ss(3.4, 2.4, Math.abs(ac + noise2(al / 6, 3) * 0.7)) * ss(-1, 1, al); h = lerp(h, Math.min(h, lerp(0.5, -0.8, ss(14, 30, al))), slot);
  const w = PIT_R + n * 0.5; if (d < w + 1.2) { const a = caveAngle(x, z); let y = 0.6; const l = LEDGES.find((q) => a >= q.a[0] && a < q.a[1]); if (l && d > PIT_IN + noise2(x / 2, z / 2) * 0.6) y = l.y; h = slot > 0.5 ? Math.min(h, 0.6) : lerp(h, y, ss(w + 1, w, d)); }
  return h;
}
let cached = null;
export function buildHeights() {
  if (cached) return cached; const heights = new Float32Array(N * N), path = new Uint8Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = i - HALF, z = j - HALF; let h = land(x, z); const p = pathAt(x, z);
    if (p.d < 9) { const k = ss(p.w + 5.5, p.w, p.d); h = lerp(h, p.y, k); path[j * N + i] = Math.round(255 * ss(p.w + 0.9, p.w - 1.2, p.d + noise2(x / 2.1, z / 2.1) * 0.9)); }
    heights[j * N + i] = cave(x, z, h);
  }
  return (cached = { heights, path });
}
export function heightAt(x, z) { const { heights: H } = buildHeights(), u = clamp(x + HALF, 0, SIZE - 1e-3), v = clamp(z + HALF, 0, SIZE - 1e-3), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * N + i; return a + b <= 1 ? H[k] + (H[k + 1] - H[k]) * a + (H[k + N] - H[k]) * b : H[k + N + 1] + (H[k + N] - H[k + N + 1]) * (1 - a) + (H[k + 1] - H[k + N + 1]) * (1 - b); }
export function normalAt(x, z, e = 0.8) { const nx = heightAt(x - e, z) - heightAt(x + e, z), nz = heightAt(x, z - e) - heightAt(x, z + e), l = Math.hypot(nx, 2 * e, nz); return [nx / l, (2 * e) / l, nz / l]; }
export const pathMask = (x, z) => { const { path } = buildHeights(), i = Math.round(clamp(x + HALF, 0, SIZE)), j = Math.round(clamp(z + HALF, 0, SIZE)); return path[j * N + i] / 255; };
export const forestMask = (x, z) => { const d = Math.hypot(x + 108, z + 96); return clamp(ss(92, 48, d + fbm(x / 22, z / 22) * 26)); };
export const surfaceAt = (x, z, ny) => (ny < 0.7 ? 'stone' : heightAt(x, z) < 2.7 ? 'sand' : pathMask(x, z) > 0.4 ? 'dirt' : 'grass');
/** Storm quarters. */
export const QUARTERS = ['forest', 'cliffs', 'ruins', 'beach'];
export const quarterAt = (x, z) => (z < 0 ? (x < 0 ? 'forest' : 'cliffs') : x < 0 ? 'beach' : 'ruins');

// ------------------------------------------------------------------ built things
const PI = Math.PI, H = (x, z) => heightAt(x, z);
export const SOLIDS = [];
const box = (x, y, z, w, h, d, yaw = 0, mat = 'stone_blocks', o = {}) => SOLIDS.push({ k: 'box', at: [x, y, z], size: [w, h, d], yaw, mat, surf: 'stone', ...o }); // y = base
const cyl = (x, y, z, r, h, mat = 'stone_plain', o = {}) => SOLIDS.push({ k: 'cyl', at: [x, y, z], r, h, mat, surf: 'stone', ...o });
const R0 = rng(4107);

// Relays: a stepped plinth each. head = where the beam leaves.
const caveRelay = cavePoint(4.5, 20);
export const RELAYS = [
  { id: 'ruins', name: 'Ruins relay', x: RUINS.x + 5, z: RUINS.z, y: RUINS.y, color: 0xffb255, hint: 'Turn the light to the relay' },
  { id: 'cliffs', name: 'Cliff relay', x: STACK.x, z: STACK.z, y: STACK.y, color: 0xffd9a0, hint: 'Carry the wind to the relay' },
  { id: 'forest', name: 'Forest relay', x: GLADE.x, z: GLADE.z, y: GLADE.y, color: 0xffc46a, hint: 'Hold the relay while it wakes' },
  { id: 'beach', name: 'Tide relay', x: caveRelay.x, z: caveRelay.z, y: RIM, color: 0xffe0b8, hint: 'Carry the drowned flame up' },
].map((r) => ({ ...r, head: [r.x, r.y + 4.4, r.z] }));
export const relay = (id) => RELAYS.find((r) => r.id === id);
for (const r of RELAYS) { cyl(r.x, r.y - 1, r.z, 3, 1.35, 'marble_tiles', { part: 'plinth' }); cyl(r.x, r.y - 0.5, r.z, 1.9, 1.35, 'marble_tiles', { part: 'plinth' }); }
export const SPIRE_TOP = [0, SPIRE.arenaY + 34, 0];

// --- ruins: mirror court. Local coordinates around the terrace centre.
const rx = (x) => RUINS.x + x, rz = (z) => RUINS.z + z, ry = RUINS.y;
export const COMPASS = [[1, 0], [0.70710678, 0.70710678], [0, 1], [-0.70710678, 0.70710678], [-1, 0], [-0.70710678, -0.70710678], [0, -1], [0.70710678, -0.70710678]];
/** aim = index into COMPASS (0 east, clockwise seen from above). want = solved aim. */
export const MIRRORS = [
  { id: 'm1', x: rx(-10), z: rz(0), y: ry + 1.7, aim: 2, want: 7 }, { id: 'm2', x: rx(1), z: rz(-11), y: ry + 1.7, aim: 4, want: 0 }, { id: 'm3', x: rx(18), z: rz(-11), y: ry + 7.2 + 1.7, aim: 5, want: 2 },
  { id: 'm4', x: rx(18), z: rz(14), y: ry + 1.7, aim: 6, want: 4 }, { id: 'm5', x: rx(5), z: rz(14), y: ry + 1.7, aim: 1, want: 6 }, { id: 'd1', x: rx(-10), z: rz(14), y: ry + 1.7, aim: 3, want: null },
];
export const EMITTER = { x: rx(-25), z: rz(0), y: ry + 1.7, dir: 0 };
for (const m of MIRRORS) cyl(m.x, m.y - 1.7, m.z, 0.45, 0.8, 'stone_plain', { part: 'mirror' });
cyl(EMITTER.x, ry, EMITTER.z, 0.9, 0.9, 'marble_tiles', { part: 'plinth' });
box(rx(-3), ry - 0.4, rz(0), 1.2, 4.4, 8, 0, 'stone_blocks', { part: 'wall', broken: 1 }); box(rx(-3), ry - 0.4, rz(14), 1.2, 3.8, 6, 0, 'stone_blocks', { part: 'wall', broken: 1 });
box(rx(18), ry - 1, rz(-11), 5.6, 8.2, 5.6, 0, 'stone_blocks', { part: 'tower' });
for (let i = 0; i < 22; i++) { const a = (i / 22) * PI * 2 + 0.1; if (Math.abs(Math.atan2(Math.sin(a - PI), Math.cos(a - PI))) < 0.24) continue; const x = rx(Math.cos(a) * 28.5), z = rz(Math.sin(a) * 28.5), h = R0() < 0.4 ? R0.range(5.6, 6.4) : R0.range(1, 4.6); cyl(x, H(x, z) - 0.4, z, 0.62, h, 'stone_plain', { part: 'column', full: h > 5.5 }); }
box(rx(-31), ry - 0.6, rz(-6), 1.6, 7, 2.2, 0, 'stone_blocks', { part: 'pier' }); box(rx(-31), ry - 0.6, rz(6), 1.6, 7, 2.2, 0, 'stone_blocks', { part: 'pier' }); box(rx(-31), ry + 6.4, rz(0), 1.8, 1.2, 14.6, 0, 'stone_plain', { part: 'lintel' });
box(rx(4), ry - 0.6, rz(-25), 15, 6.4, 1.3, 0, 'stone_blocks', { part: 'wall', broken: 1, windows: 3 }); box(rx(24.6), ry - 0.6, rz(2), 1.3, 5.4, 13, 0, 'stone_blocks', { part: 'wall', broken: 1, windows: 2 }); box(rx(8), ry - 0.6, rz(26), 12, 4.6, 1.3, 0, 'stone_blocks', { part: 'wall', broken: 1 });
box(rx(12.4), ry - 0.6, rz(-22), 1.2, 4.4, 5, 0, 'stone_blocks', { part: 'wall', broken: 1 });
// --- crossroads arch
box(-4.4, CROSS.y - 0.6, 72, 1.6, 6.6, 1.6, 0, 'stone_blocks', { part: 'pier' }); box(4.4, CROSS.y - 0.6, 72, 1.6, 6.6, 1.6, 0, 'stone_blocks', { part: 'pier' }); box(0, CROSS.y + 6, 72, 10.3, 1.2, 1.9, 0, 'stone_plain', { part: 'lintel' });
// --- start: a wrecked glider tower
box(9.5, 30, 172, 3.4, 4.8, 3.4, 0.4, 'stone_blocks', { part: 'tower' });
// --- forest: half-swallowed ring wall round the glade
for (let i = 0; i < 9; i++) { const a = i * 0.7 + 0.2; if (Math.cos(a - 0.9) > 0.86) continue; const x = GLADE.x + Math.cos(a) * 19.5, z = GLADE.z + Math.sin(a) * 19.5; box(x, H(x, z) - 0.8, z, 6.2, R0.range(2, 3.8), 1.1, PI / 2 - a, 'stone_blocks', { part: 'wall', broken: 1 }); }
// --- cavern: slabs that lean over the shaft and turn it into a cave
export const SLABS = []; for (let i = 0; i < 9; i++) { const a = 0.5 + i * 0.66; if (i === 6) continue; const p = cavePoint(a, 15.2); SLABS.push({ x: p.x, z: p.z, y: RIM + 0.4, r: 4.4, sy: 0.42, yaw: -(a + SLOT), tilt: 0.16, seed: i + 60 }); }
{ const p = cavePoint(0, 22); SLABS.push({ x: p.x, z: p.z, y: RIM + 1.4, r: 6.6, sy: 0.4, yaw: 0.4, tilt: 0.1, seed: 71 }); }

// --- the spire
const ring = (th, r) => [Math.cos(th) * r, Math.sin(th) * r]; export const CLIMB = [];
cyl(0, SPIRE.y - 2, 0, 8, 41, 'stone_blocks', { surf: 'metal', part: 'core', sides: 20 }); cyl(0, SPIRE.arenaY - 3, 0, SPIRE.arenaR, 3, 'marble_tiles', { part: 'arena', sides: 32 });
cyl(0, SPIRE.y - 1.2, 0, 15, 1.5, 'marble_tiles', { part: 'base', sides: 24 });
const step = (th, y, w = 4.8, r = 10.8, d = 6, h = 2) => { const [x, z] = ring(th, r); box(x, y - h, z, w, h, d, PI / 2 - th, 'stone_blocks', { part: 'ledge' }); CLIMB.push({ x, y, z, th }); };
for (let i = 0; i < 6; i++) step(PI / 2 + 0.25 + i * 0.56, 26.8 + i * 2.5, 4.8, 10.8, 6, 3);
export const SPIRE_LIFT = (() => { const [x, z] = ring(PI / 2 + 0.25 + 6 * 0.56 + 0.12, 15); return { x, z, r: 5.4, y0: 30, y1: 53.5, power: 10, when: 'all', id: 'lift1' }; })();
step(PI / 2 + 0.25 + 7.25 * 0.56, 49, 8, 11.4, 7.4, 1.6);
{ const th = PI / 2 + 0.25 + 8.55 * 0.56, [x, z] = ring(th, 9); box(x, 49, z, 5, 9.4, 3, PI / 2 - th, 'stone_blocks', { part: 'panel' }); const [a, b] = ring(th - 0.05, 10.6); box(a, 47.4, b, 7, 1.6, 5, PI / 2 - th, 'stone_blocks', { part: 'ledge' }); CLIMB.push({ x: a, y: 49, z: b, th }, { x, y: 58.4, z, th }); }
export const SPIRE_LIFT2 = (() => { const [x, z] = ring(PI / 2 + 0.25 + 9.6 * 0.56, 20.5); return { x, z, r: 5.4, y0: 43, y1: 75, power: 12, when: 'all', id: 'lift2' }; })();
export const BALCONY = CLIMB[6];
/** Arena mirrors: each catches one relay's beam. */
export const CONDUITS = RELAYS.map((r) => { const th = Math.atan2(r.z, r.x), [x, z] = ring(th, 12.6); return { relay: r.id, x, z, y: SPIRE.arenaY, th }; });
for (const c of CONDUITS) cyl(c.x, c.y - 0.1, c.z, 0.8, 1, 'stone_plain', { part: 'mirror' });
for (let i = 0; i < 12; i++) { const th = i * PI / 6 + 0.21, [x, z] = ring(th, 15.2); if (CONDUITS.some((c) => Math.abs(Math.sin((c.th - th) / 2)) < 0.12) || i % 3 === 2) continue; cyl(x, SPIRE.arenaY - 0.1, z, 0.42, R0.range(0.8, 2.4), 'stone_plain', { part: 'column' }); }

// ------------------------------------------------------------------ between the relays
/** Nudge a wished-for spot onto level, dry, open ground. */
const settle = (x, z, clear = 5) => { for (let r = 0; r < 26; r += 1.5) for (let k = 0; k < (r ? 10 : 1); k++) { const a = k * 0.628 + r, X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r, h = H(X, Z); if (h < 2.2 || normalAt(X, Z, 1.6)[1] < 0.93 || pathAt(X, Z).d < clear) continue; if (SOLIDS.some((s) => Math.hypot(s.at[0] - X, s.at[2] - Z) < 5)) continue; return { x: X, y: h, z: Z }; } return { x, y: H(x, z), z }; };
export const NESTS = [[36, 94], [-40, 98], [-40, 8, 1], [-78, -56], [62, -36, 1], [112, -52], [-14, -64], [-138, 76]].map(([x, z, big], id) => ({ id, big: !!big, ...settle(x, z, 5.5) }));
export const CHIMES = [[-24, 62], [-76, -14], [88, -20], [70, 66], [-4, -140]].map(([x, z], id) => { const c = settle(x, z, 6); return { id, x: c.x, y: c.y, z: c.z, stones: [0, 1, 2].map((i) => settle(c.x + Math.cos(i * 2.094 + id) * 11, c.z + Math.sin(i * 2.094 + id) * 11, 2.5)) }; });
export const WRECKS = [
  [16, 112, 'Ada, first out', 'Warm air over the meadow. Circle in it and it lifts you like a hand.'], [58, 100, 'Corin', 'The court still turns light. I followed the bright mirror to the next.'], [-34, 34, 'Ada', 'Nests along the road now. Break one and the thunder comes softer.'], [86, -38, 'Brother Wen', 'Seven rings off the crag. Dive between them, climb through them.'], [-98, -58, 'Corin', 'They go for the stone, not for you. Stand between.'], [-92, 78, 'Wen', 'The sea leaves the stair for a count of seventeen. Do not look down.'], [22, -128, 'Ada, last page', 'Four lights and the wall opens. If you find this sail, fly it.'],
].map(([x, z, who, line], id) => ({ id, who, line, ...settle(x, z, 5) }));

for (const c of CHIMES) for (const s of c.stones) cyl(s.x, s.y - 0.3, s.z, 0.5, 2.7, 'stone_plain', { part: 'chime' });
// ------------------------------------------------------------------ rocks and trees
const flatSites = [...NESTS.map((n) => [n.x, n.z, 5]), ...CHIMES.flatMap((c) => c.stones.map((s) => [s.x, s.z, 3])), ...WRECKS.map((w) => [w.x, w.z, 4]), [START.x, START.z, 12], [CROSS.x, CROSS.z, 13], [RUINS.x, RUINS.z, 34], [GLADE.x, GLADE.z, 21], [0, 0, 32], [LAUNCH.x, LAUNCH.z, 9], [CAVE.x, CAVE.z, 27], [STACK.x, STACK.z, 9], [0, 112, 9]];
const open = (x, z, m = 0) => !flatSites.some((s) => Math.hypot(x - s[0], z - s[1]) < s[2] + m) && pathAt(x, z).d > 3 + m;
export const BOULDERS = [], TREES = [];
{ const R = rng(77);
  for (let i = 0; i < 2600 && BOULDERS.length < 130; i++) { const x = R.range(-185, 185), z = R.range(-185, 185), h = H(x, z), n = normalAt(x, z); const r = R() ** 2.2 * 2.6 + 0.7; if (h < -1.5 || n[1] < 0.8 || !open(x, z, r) || forestMask(x, z) > 0.6 && R() < 0.6) continue; if (normalAt(x, z, 6)[1] > 0.9 && R() < 0.72) continue; BOULDERS.push({ x, z, y: h + r * 0.1, r, sy: R.range(0.6, 1), yaw: R() * 6, tilt: R.range(-0.3, 0.3), seed: R.int(0, 7) }); }
  for (let i = 0; i < 9000 && TREES.length < 620; i++) { const x = R.range(-186, 186), z = R.range(-186, 186), f = forestMask(x, z), h = H(x, z); if (h < 4.5 || h > 44) continue; const n = normalAt(x, z); if (n[1] < 0.86 || !open(x, z, 0.6)) continue;
    const grove = fbm(x / 30 + 40, z / 30) > 0.22 ? 0.3 : 0.018; if (R() > Math.max(f * 0.95, grove)) continue; if (TREES.some((t) => Math.hypot(t.x - x, t.z - z) < (f > 0.5 ? 2.8 : 4.6))) continue; if (PINNACLES.some((p) => Math.hypot(p[0] - x, p[1] - z) < p[2] + 5)) continue;
    const east = Math.hypot(x - 90, z - 90) < 80; TREES.push({ x, z, y: h - 0.25, kind: east && R() < 0.75 ? 'autumn' : f > 0.4 || R() < 0.6 ? 'pine' : R() < 0.2 ? 'dead' : 'oak', s: R.range(0.75, 1.35), yaw: R() * 6.28 }); } }
/** Shared by collision and render: a lumpy boulder. detail 1 is what you climb. */
export function rockGeometry(seed, detail = 1) { const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, k = seed * 13.7; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), s = 0.86 + 0.26 * noise2(x * 1.7 + k, z * 1.7 + y * 1.3) + 0.12 * noise2(y * 3 + k, x * 3 - z * 2); p.setXYZ(i, x * s, y * s, z * s); } g.computeVertexNormals(); return g; }
export const rockMatrix = (b) => new THREE.Matrix4().compose(new THREE.Vector3(b.x, b.y, b.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(b.tilt, b.yaw, 0, 'YXZ')), new THREE.Vector3(b.r, b.r * b.sy, b.r * 0.9));

export function buildCollision(world) {
  const { heights } = buildHeights(); world.setHeightfield({ heights, nx: N, nz: N, size: [SIZE, SIZE], surfaceAt });
  for (const s of SOLIDS) { const [x, y, z] = s.at; if (s.k === 'box') world.addBox([x, y + s.size[1] / 2, z], s.size, s.yaw, s.surf); else world.addCylinder([x, y, z], s.r, s.h, s.surf, s.sides || 12); }
  const rocks = Array.from({ length: 8 }, (_, i) => rockGeometry(i)); for (const b of BOULDERS) world.addGeometry(rocks[b.seed], rockMatrix(b), 'stone'); for (const b of SLABS) { const g = rockGeometry(b.seed); world.addGeometry(g, rockMatrix(b), 'stone'); }
  for (const t of TREES) world.addCylinder([t.x, t.y, t.z], (t.kind === 'pine' ? 0.24 : 0.32) * t.s, 4.5 * t.s, 'wood', 6);
  world.build(); return world;
}

// ------------------------------------------------------------------ play markers
const G = (x, z, dy = 1.2) => ({ x, z, y: H(x, z) + dy });
export const WAYSTONES = [
  { id: 'start', name: 'Wreckers\' Head', x: 3, z: 163 }, { id: 'cross', name: 'The Crossing', x: 5.5, z: 80 }, { id: 'ruins', name: 'Mirror Court', x: rx(-34), z: rz(-9) }, { id: 'forest', name: 'Glade of Teeth', x: -98, z: -90 },
  { id: 'cliffs', name: 'The Launch', x: LAUNCH.x + 5, z: LAUNCH.z + 4 }, { id: 'beach', name: 'Low Strand', x: -111, z: 91 }, { id: 'cave', name: 'Drowned Stair', ...cavePoint(1.9, 21.5) }, { id: 'foot', name: 'Spire Foot', x: 4, z: 24 }, { id: 'balcony', name: 'Spire Balcony', x: BALCONY.x * 1.13, z: BALCONY.z * 1.13, y: BALCONY.y },
].map((w) => ({ ...w, y: w.y ?? H(w.x, w.z) }));
export const UPDRAFTS = [
  { id: 'first', x: 0, z: 114, r: 5.5, y0: 6, y1: 44, power: 9 }, { id: 'strand', x: -76, z: 66, r: 5, y0: 4, y1: 44, power: 9 }, { id: 'west', x: -84, z: 6, r: 5, y0: 6, y1: 46, power: 9 }, { id: 'east', x: 100, z: 30, r: 5, y0: 6, y1: 50, power: 9 }, { id: 'north', x: 6, z: -112, r: 5.5, y0: 6, y1: 56, power: 9.5 }, { id: 'crag', x: 62, z: -72, r: 5, y0: 8, y1: 72, power: 10 }, { id: 'ruin', x: 70, z: 118, r: 5, y0: 6, y1: 46, power: 9 },
  { id: 'gauntlet', x: 32, z: -158, r: 6.5, y0: 1, y1: 66, power: 11 }, { id: 'stackA', x: 92, z: -186, r: 5, y0: 0, y1: 56, power: 10 }, { id: 'cove', x: -52, z: 178, r: 5, y0: 0, y1: 34, power: 9 }, { id: 'glade', x: -150, z: -62, r: 5, y0: 2, y1: 46, power: 9 }, SPIRE_LIFT, SPIRE_LIFT2,
];
/** Wind rings from the launch to the cliff relay. */
export const RINGS = [[74, 57, -127], [54, 54, -143], [33, 55, -160], [26, 60, -178], [40, 58, -194], [62, 54, -199], [86, 51, -197]].map(([x, y, z]) => ({ x, y, z, r: 4.6 }));
const pin = (i, o = {}) => { const p = PINNACLES[i]; return { ...G(p[0], p[1]), on: 'fin', ...o }; };
export const SHARDS = [
  { x: 0, z: 114, y: 30, on: 'air' }, { x: 0, z: 72, y: CROSS.y + 8.4, on: 'arch' }, pin(0), pin(1), pin(2), pin(3), pin(4), pin(5), pin(6), pin(9), pin(10), pin(11), pin(14),
  { x: rx(20), z: rz(-13), y: ry + 8.4, on: 'tower' }, { x: rx(4), z: rz(-25), y: ry + 7, on: 'wall' }, G(-150, -72), G(-66, -132), G(114, -84), G(78, -78), { ...cavePoint(2, 11), y: 10.2, on: 'cave' }, G(-150, 60), G(-6, -150), { x: 100, z: 30, y: 38, on: 'air' }, G(0, -34),
].map((s, i) => ({ id: i, ...s }));
export const CHESTS = [
  { ...G(rx(15.5), rz(-22), 0), yaw: 0, gift: 'edge' }, { ...cavePoint(5.6, 10.6), y: 0.6, yaw: 1, gift: 'heart' }, { ...G(-88, -146, 0), yaw: 2.4, gift: 'gloves' }, { ...G(PINNACLES[13][0], PINNACLES[13][1], 0), yaw: -1.6, gift: 'cloak' }, { ...G(PINNACLES[12][0], PINNACLES[12][1], 0), yaw: 3, gift: 'heart' }, { ...G(152, 62, 0), yaw: -1.4, gift: 'thunder' },
].map((c, i) => ({ id: i, ...c }));
export const GIFTS = { edge: ['Whetted Edge', 'Your sword bites a third deeper'], heart: ['Lamp Oil', 'More health'], gloves: ['Chalked Gloves', 'You climb a quarter faster'], cloak: ['Swallow Cloak', 'The glider barely tires you'], thunder: ['Thunderstone', 'A plunge lands like a thunderclap'] };
export const CAMPS = [
  { q: 'beach', x: 2, z: 94, n: 2 }, { q: 'ruins', x: 60, z: 84, n: 3 }, { q: 'ruins', x: rx(-6), z: rz(-8), n: 3 }, { q: 'cliffs', x: 60, z: -6, n: 3 }, { q: 'cliffs', x: 116, z: -92, n: 3, spit: 1 }, { q: 'forest', x: -56, z: -22, n: 3 }, { q: 'forest', x: -88, z: -74, n: 3, spit: 1 }, { q: 'beach', x: -84, z: 96, n: 3 }, { q: 'beach', x: -118, z: 90, n: 2, spit: 1 }, { q: 'forest', x: 10, z: -62, n: 3 },
];
/** Time trials: posts to touch in order. gold/silver/bronze seconds. */
const T = (x, z, dy) => { const g = G(x, z, dy ?? 1.6); return [g.x, g.y, g.z]; };
export const TRIALS = [
  { id: 'dive', name: 'Headland Dive', x: 9, z: 160, posts: [[6, 33, 140], [0, 24, 116], [0, 38, 113], [-16, 34, 92], [-34, 25, 122], T(-60, 90)], medals: [26, 34, 46] },
  { id: 'wood', name: 'Rootrunner', x: -84, z: -70, posts: [T(-68, -50), T(-50, -52), T(-30, -84, 1.6), T(-24, -110), T(6, -112), [6, 40, -112], T(-66, -132)], medals: [48, 62, 84] },
  { id: 'crag', name: 'Crag to Court', x: 118, z: -58, posts: [T(148, 34, 2), T(100, 30), [100, 40, 30], [70, 36, 66], [70, 34, 118], [92, 26, 110], T(rx(-27), rz(0))], medals: [44, 58, 78] },
].map((t) => ({ ...t, y: H(t.x, t.z), posts: t.posts.map(([x, y, z]) => ({ x, y, z, r: 3.4 })) }));
