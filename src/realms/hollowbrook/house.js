// The manor itself, generated from layout.js into a Build: shells, trim, stairs, windows, fixtures, decor. No DOM: tests build it in node.
import { dressing } from './dressing.js';
import * as THREE from 'three';
import { rng, noise1 } from '../../engine/util.js';
import * as L from './layout.js';
import { Build, flat, M4 } from './kit.js';
import { furnish, drape } from './furniture.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI, { ROOMS, OPENINGS, T, G, U, C } = L;
const CELLAR = new Set(['vault', 'boiler', 'coalstair']);
const TRIM = (r) => (CELLAR.has(r) ? 'planks_dark' : 'wood_carved');
/** Wall frame: P(u, v, out) world point; along = +u direction, n = into the room */
function wallFrame(id, side) {
  const r = ROOMS[id], vert = side === 'w' || side === 'e', a = vert ? r.z0 : r.x0, b = vert ? r.z1 : r.x1, face = { n: r.z0 + T, s: r.z1 - T, w: r.x0 + T, e: r.x1 - T }[side], sgn = side === 'n' || side === 'w' ? 1 : -1;
  return { r, vert, a: a + T, b: b - T, n: vert ? V(sgn, 0, 0) : V(0, 0, sgn), ry: { n: 0, s: PI, w: PI / 2, e: -PI / 2 }[side], P: (u, v, o = 0) => (vert ? V(face + sgn * o, r.y + v, u) : V(u, r.y + v, face + sgn * o)), dir: vert ? V(0, 0, 1) : V(1, 0, 0) };
}
/** Free stretches of a wall between heights v0 and v1 */
function runs(a, b, holes, v0, v1) { let list = [[a, b]]; for (const h of holes) if (h.v0 < v1 - 0.01 && h.v1 > v0 + 0.01) list = list.flatMap(([p, q]) => (h.u1 <= p || h.u0 >= q ? [[p, q]] : [[p, h.u0], [h.u1, q]])).filter(([p, q]) => q - p > 0.04); return list; }

export function buildHouse(world, extra, seed = 7) {
  const k = new Build(); k.world = world; k.THREE = THREE; k.flat = flat; k.M4 = M4; const flames = [], panes = [], shafts = [], R = rng(seed);
  k.flame = (x, y, z, size, kind = 'candle') => { const p = V(x, y, z); if (k.base) p.applyMatrix4(k.base); flames.push({ p, size, kind, room: k.chunk }); };
  for (const id of L.ROOM_IDS) shell(k, id, R, panes, shafts);
  for (const o of OPENINGS) if (o.kind !== 'window') casing(k, o);
  for (const p of L.PLATFORMS) platform(k, p); for (const r of L.RAMPS) stairs(k, r, world); for (const r of L.RAILS) rail(k, r);
  [...L.FURNITURE, ...extra].forEach((f, i) => { if (!f.seal) furnish(k, f, seed * 131 + i * 17); });
  for (const l of L.LIGHTS) fixture(k, l); decor(k, R, world); dressing(k, rng(seed + 90), world);
  return { kit: k, flames, panes, shafts };
}

function shell(k, id, R, panes, shafts) {
  const r = ROOMS[id]; k.chunk = id; const x0 = r.x0 + T, x1 = r.x1 - T, z0 = r.z0 + T, z1 = r.z1 - T, wear = (u, v) => 0.8 + 0.28 * noise1(u * 0.9 + r.x0, 3) * noise1(v * 0.8 + r.z0, 5);
  const edge = (x, z) => { const d = Math.min(x, z, x1 - x0 - x, z1 - z0 - z); return wear(x, z) * (0.62 + 0.38 * Math.min(1, d / 0.7)); };
  // floor and ceiling (doorway sills are filled by casing); the glass roof is its own thing
  k.panel(r.floor, V(x0, r.y, z0), V(x1 - x0, 0, 0), V(0, 0, z1 - z0), V(0, 1, 0), { grime: edge, cell: 0.45, tint: id === 'vault' ? 0.8 : r.floor === 'planks_dark' ? 1.5 : 1 });
  const top = r.y + r.h; if (r.ceil === 'glass') glassRoof(k, r, top); else {
    k.panel(r.ceil, V(x0, top, z0), V(x1 - x0, 0, 0), V(0, 0, z1 - z0), V(0, -1, 0), { grime: edge, cell: 0.7, tint: 0.85 });
    if (r.ceil === 'planks_dark' || r.ceil === 'brick_old') for (let x = r.x0 + 1; x < r.x1 - 0.4; x += 1.7) k.box('wood_dark', 0.16, 0.2, z1 - z0, x, top - 0.1, (z0 + z1) / 2, { tint: 0.75 });
    else if (id !== 'hall' && id !== 'landing') { const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2; k.turn('plaster', [[0.02, -0.12], [0.1, -0.1], [0.16, -0.05], [0.45, -0.05], [0.55, -0.02], [0.8, -0.03], [0.85, 0]], cx, top, cz, { seg: 24, tint: 0.8 }); }
    else for (let x = r.x0 + 4; x < r.x1 - 2; x += 4) { k.box('wood_carved', 0.22, 0.16, z1 - z0, x, top - 0.08, (z0 + z1) / 2); }
  }
  for (const side of ['n', 's', 'w', 'e']) {
    const W = wallFrame(id, side), holes = L.holesOn(id, side), wain = r.wainscot, put = (mat, u0, u1, v0, v1, tint = 1, out = 0) => { const N = W.n; k.panel(mat, W.P(u0, v0, out), W.dir.clone().multiplyScalar(u1 - u0), V(0, v1 - v0, 0), N, { tint, grime: (u, v) => { const h = v0 + v; return wear(u0 + u, h) * (0.55 + 0.45 * Math.min(1, h / 0.9)) * (0.68 + 0.32 * Math.min(1, (r.h - h) / 0.7)) * (0.7 + 0.3 * Math.min(1, Math.min(u0 + u - W.a, W.b - u0 - u) / 0.6)); } }); };
    for (const [u0, u1, v0, v1] of L.wallRects(W.a, W.b, r.h, holes)) { if (wain && v0 < wain) { put('wood_carved', u0, u1, v0, Math.min(v1, wain), 1.05); if (v1 > wain) put(r.wall, u0, u1, wain, v1); } else put(r.wall, u0, u1, v0, v1, r.wall === 'wood_carved' ? 1.1 : r.wall === 'plaster_ruined' ? 0.72 : 1); }
    const bar = (mat, u0, u1, v, h, d, tint) => { const p = W.P((u0 + u1) / 2, v + h / 2, d / 2); k.box(mat, u1 - u0, h, d, p.x, p.y, p.z, { ry: W.ry, tint, b: Math.min(0.02, d * 0.4) }); };
    const tm = TRIM(id); if (!CELLAR.has(id) && id !== 'vault') { for (const [a, b] of runs(W.a, W.b, holes, 0, 0.18)) { bar(tm, a, b, 0, 0.17, 0.035, 0.8); bar(tm, a, b, 0.17, 0.025, 0.022, 1.1); } for (const [a, b] of runs(W.a, W.b, holes, r.h - 0.16, r.h)) { bar(r.ceil.startsWith('plaster') ? 'plaster' : tm, a, b, r.h - 0.07, 0.07, 0.13, 0.75); bar(r.ceil.startsWith('plaster') ? 'plaster' : tm, a, b, r.h - 0.15, 0.08, 0.06, 0.7); } }
    if (wain) for (const [a, b] of runs(W.a, W.b, holes, 0.2, wain + 0.05)) { bar(tm, a, b, wain - 0.03, 0.055, 0.055, 1.25); const n = Math.max(1, Math.round((b - a) / 0.85)), w = (b - a) / n; if (w > 0.35) for (let i = 0; i < n; i++) { bar(tm, a + i * w + 0.09, a + (i + 1) * w - 0.09, 0.27, wain - 0.42, 0.022, 1.2); bar(tm, a + i * w + 0.15, a + (i + 1) * w - 0.15, 0.33, wain - 0.54, 0.032, 0.95); } }
    if (r.wall === 'wood_carved') for (const [a, b] of runs(W.a, W.b, holes, 0.2, r.h - 0.2)) { const n = Math.max(1, Math.round((b - a) / 1.15)), w = (b - a) / n; if (w > 0.4) for (let i = 0; i < n; i++) { bar('wood_carved', a + i * w + 0.1, a + (i + 1) * w - 0.1, 0.27, 0.6, 0.03, 1.2); bar('wood_carved', a + i * w + 0.1, a + (i + 1) * w - 0.1, 1.0, r.h - 1.3, 0.03, 1.1); } }
    for (const h of holes) if (h.o.kind === 'window') windowOn(k, W, h, id, R, panes, shafts);
  }
}
function glassRoof(k, r, top) { const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2, w = r.x1 - r.x0, d = r.z1 - r.z0; k.geo('pane', flat(new THREE.PlaneGeometry(w, d)), M4(cx, top - 0.02, cz, 0, PI / 2), { uv: 'keep', glow: [0, 0, 0, 1] }); for (let x = r.x0 + 0.7; x < r.x1; x += 0.8) k.box('iron_rusted', 0.05, 0.09, d, x, top - 0.06, cz, { tint: 0.6 }); for (let z = r.z0 + 1; z < r.z1; z += 1.4) k.box('iron_rusted', w, 0.07, 0.05, cx, top - 0.07, z, { tint: 0.6 }); for (const z of [r.z0 + 2.7, r.z1 - 2.7]) k.box('iron_rusted', w, 0.16, 0.09, cx, top - 0.16, z, { tint: 0.8 }); }
function windowOn(k, W, h, id, R, panes, shafts) {
  const w = h.u1 - h.u0, H = h.v1 - h.v0, um = (h.u0 + h.u1) / 2, at = (u, v, o) => W.P(u, v, o), box = (mat, a, b, c, u, v, o, tint = 1) => { const p = at(u, v, o); k.box(mat, a, b, c, p.x, p.y, p.z, { ry: W.ry, tint }); }, rose = h.o.style === 'rose', iron = id === 'conservatory';
  const fr = iron ? 'iron_rusted' : 'paint_chipped', ft = iron ? 0.7 : 0.62; const g = flat(new THREE.PlaneGeometry(w, H)), p = at(um, h.v0 + H / 2, -0.12); k.geo('pane', g, M4(p.x, p.y, p.z, W.ry), { uv: 'keep', glow: [0, 0, 0, 1] }); panes.push({ p, n: W.n, room: id });
  for (const s of [-1, 1]) { box(fr, 0.07, H, 0.13, um + s * (w / 2 - 0.035), h.v0 + H / 2, -0.07, ft); box('wood_carved', 0.12, H + 0.2, 0.05, um + s * (w / 2 + 0.05), h.v0 + H / 2, 0.025, 1.1); } for (const v of [h.v0 + 0.035, h.v1 - 0.035]) box(fr, w, 0.07, 0.13, um, v, -0.07, ft); box('wood_carved', w + 0.34, 0.14, 0.06, um, h.v1 + 0.06, 0.03, 1.15); box('wood_carved', w + 0.3, 0.05, 0.16, um, h.v0 - 0.02, 0.05, 1.2);
  const nx = rose ? 6 : w > 1.4 ? 4 : w > 0.95 ? 3 : 2, ny = rose ? 5 : 4; for (let i = 1; i < nx; i++) box(fr, i * 2 === nx ? 0.05 : 0.024, H, 0.035, um - w / 2 + (i * w) / nx, h.v0 + H / 2, -0.09, ft); for (let j = 1; j < ny; j++) box(fr, w, j * 2 === ny ? 0.045 : 0.024, 0.035, um, h.v0 + (j * H) / ny, -0.09, ft);
  if (['dining', 'library', 'bedroom', 'nursery', 'study'].includes(id)) { const t = { dining: [0.42, 0.08, 0.07], library: [0.16, 0.26, 0.18], bedroom: [0.3, 0.1, 0.16], nursery: [0.5, 0.46, 0.38], study: [0.2, 0.18, 0.28] }[id]; for (const s of [-1, 1]) { const q = at(um + s * (w / 2 + 0.12), 0.04 - (id === 'nursery' ? -0.4 : 0), 0.13); k.base = null; drape(k, 0.44, h.v1 + 0.1 - (id === 'nursery' ? 0.4 : 0), q.x, q.z, t, R, { y: q.y, ry: W.ry, amp: 0.045 }); } const c = at(um, h.v1 + 0.16, 0.13); k.rod('gold_tarnished', 0.016, 0.016, w + 0.8, c.x, c.y, c.z, { ry: W.ry + PI / 2, rx: PI / 2 }); }
  // cold light falling in: a few additive sheets and a barred patch on the floor
  const drop = h.v0 + H * 0.5, reach = Math.min(2.6, 1.0 + drop * 0.55); shafts.push({ room: id, a: at(h.u0 + 0.08, h.v0 + 0.08, 0), b: at(h.u1 - 0.08, h.v0 + 0.08, 0), H: H - 0.16, n: W.n.clone(), reach, floor: W.r.y });
}
function casing(k, o) {
  const vert = o.axis === 'x', c = V(vert ? o.line : o.at, o.y, vert ? o.at : o.line), plank = o.style === 'plank', mat = plank ? 'planks_dark' : 'wood_carved', tint = plank ? 1.2 : 1.1;
  for (const s of [-1, 1]) { const q = c.clone(); vert ? (q.x += s * 0.3) : (q.z += s * 0.3); const room = L.roomAt(q.x, q.y + 1, q.z); if (!room) continue; k.chunk = room; k.base = M4(c.x, c.y, c.z, vert ? (s > 0 ? PI / 2 : -PI / 2) : s > 0 ? 0 : PI); // +Z = into this room
    const w = o.w, h = o.h, arch = o.kind === 'arch', cw = arch ? 0.2 : 0.13; for (const e of [-1, 1]) { k.slab(mat, 0.05, h, T + 0.02, e * (w / 2 + 0.02), 0, T / 2, { tint: tint * 0.8 }); k.slab(mat, cw, h + 0.02, 0.05, e * (w / 2 + cw / 2), 0, T + 0.022, { tint }); k.slab(mat, cw + 0.03, 0.24, 0.065, e * (w / 2 + cw / 2), 0, T + 0.03, { tint: tint * 1.1 }); }
    k.slab(mat, w + 0.08, 0.05, T + 0.02, 0, h - 0.03, T / 2, { tint: tint * 0.8 }); k.slab(mat, w + cw * 2, cw + 0.02, 0.05, 0, h, T + 0.022, { tint }); k.slab(mat, w + cw * 2 + 0.1, 0.045, 0.1, 0, h + cw + 0.02, T + 0.045, { tint: tint * 1.2 }); k.slab(CELLAR.has(room) || room === 'vault' ? 'stone_blocks' : 'wood_dark', w, 0.012, T, 0, -0.004, T / 2, { tint: 1.2, b: 0 }); k.base = null; }
}
function platform(k, p) {
  k.chunk = p.room; const w = p.x1 - p.x0, d = p.z1 - p.z0, cx = (p.x0 + p.x1) / 2, cz = (p.z0 + p.z1) / 2; k.panel('planks_dark', V(p.x0, p.y, p.z0), V(w, 0, 0), V(0, 0, d), V(0, 1, 0), { tint: 1.5 }); k.panel(p.room === 'foyer' ? 'plaster' : 'planks_dark', V(p.x0, p.y - p.t, p.z0), V(w, 0, 0), V(0, 0, d), V(0, -1, 0), { tint: 0.8 }); const m = 'wood_carved', y = p.y - p.t / 2;
  k.box(m, w, p.t, 0.06, cx, y, p.z1 - 0.03, { tint: 1.1 }); k.box(m, w, p.t, 0.06, cx, y, p.z0 + 0.03, { tint: 1.1 }); k.box(m, 0.06, p.t, d, p.x1 - 0.03, y, cz, { tint: 1.1 }); k.box(m, 0.06, p.t, d, p.x0 + 0.03, y, cz, { tint: 1.1 });
}
function stairs(k, r) {
  k.chunk = r.room; const H = r.yHigh - r.yLow, n = Math.round(H / 0.2), Z = r.zHigh - r.zLow, s = Math.sign(Z), run = Math.abs(Z) / n, rise = H / n, w = r.x1 - r.x0, cx = (r.x0 + r.x1) / 2, mat = r.style === 'stone' ? 'flagstone' : 'planks_dark';
  for (let i = 0; i < n; i++) { const y = r.yLow + rise * (i + 1), z = r.zLow + s * run * (i + 0.5); k.box(mat, w, 0.05, run + 0.04, cx, y - 0.055 - rise * 0.25, z, { tint: 1.7 }); k.box(mat, w, rise, 0.025, cx, y - rise * 0.75 - 0.03, z - s * run * 0.5, { tint: 1.1 }); if (r.style === 'grand') { k.box('cloth_heavy', w * 0.56, 0.02, run + 0.06, cx, y - 0.022 - rise * 0.25, z, { tint: [0.62, 0.1, 0.09], b: 0.006 }); k.box('cloth_heavy', w * 0.56, rise, 0.012, cx, y - rise * 0.72, z - s * (run * 0.5 + 0.02), { tint: [0.5, 0.08, 0.07], b: 0 }); } }
  const ang = Math.atan2(H, Math.abs(Z)), len = Math.hypot(H, Z), my = (r.yLow + r.yHigh) / 2, mz = (r.zLow + r.zHigh) / 2;
  if (r.style === 'grand') {
    const x = r.x0 - 0.05; for (let i = 0; i < n * 2; i++) { const t = (i + 0.5) / (n * 2), z = r.zLow + Z * t, y = r.yLow + H * t; k.turn('wood_carved', [[0.024, 0], [0.018, 0.12], [0.03, 0.3], [0.014, 0.5], [0.026, 0.7], [0.02, 0.95]], x, y - 0.05, z, { seg: 6 }); } k.box('wood_carved', 0.09, 0.07, len, x, my + 0.95, mz, { rx: ang * -s * -1, tint: 1.35, b: 0.025 }); k.box('wood_carved', 0.07, 0.3, len, x, my - 0.08, mz, { rx: ang * s * 1, tint: 1 });
    for (const [z, y] of [[r.zLow + 0.12, 0], [r.zHigh - 0.05, U]]) { k.slab('wood_carved', 0.17, 1.12, 0.17, x, y, z, { tint: 1.2 }); k.orb('wood_carved', 0.1, x, y + 1.22, z, { tint: 1.3 }); }
    const tri = new THREE.Shape([new THREE.Vector2(r.zLow, 0), new THREE.Vector2(r.zHigh, r.yHigh - 0.1), new THREE.Vector2(r.zHigh, 0)]), g = flat(new THREE.ShapeGeometry(tri)); k.geo('wood_carved', g, new THREE.Matrix4().makeBasis(V(0, 0, 1), V(0, 1, 0), V(-1, 0, 0)).setPosition(r.x0 + 0.02, 0, 0), { tint: 1 });
  } else { for (const x of [r.x0 + 0.03, r.x1 - 0.03]) k.box('wood_dark', 0.05, 0.28, len, x, my - 0.12, mz, { rx: ang * s, tint: 1.1 }); if (r.style === 'plain') { k.box('wood_dark', 0.06, 0.05, len, r.x0 + 0.06, my + 0.92, mz, { rx: ang * s, tint: 1.3 }); } }
}
function rail(k, r) {
  const [x, y, z, w, h, d] = r.box; k.chunk = L.roomAt(x, y + 0.6, z) || 'foyer'; if (r.kind === 'wall') { const flush = w < d; k.panel('plaster_ruined', V(x - w / 2, y, z - d / 2), V(w, 0, 0), V(0, h, 0), V(0, 0, -1), { tint: 0.7 }); k.panel('plaster_ruined', V(x - w / 2, y, z + d / 2), V(w, 0, 0), V(0, h, 0), V(0, 0, 1), { tint: 0.7 }); k.panel('plaster_ruined', V(x - w / 2, y, z - d / 2), V(0, 0, d), V(0, h, 0), V(-1, 0, 0), { tint: 0.7 }); k.panel('plaster_ruined', V(x + w / 2, y, z - d / 2), V(0, 0, d), V(0, h, 0), V(1, 0, 0), { tint: 0.7 }); k.box('wood_dark', w + 0.05, 0.05, d + 0.05, x, y + h, z); void flush; return; }
  const L0 = Math.max(w, d), al = w > d, n = Math.round(L0 / 0.17); for (let i = 0; i <= n; i++) { const t = (i / n - 0.5) * (L0 - 0.06); k.turn('wood_carved', [[0.026, 0], [0.018, 0.1], [0.032, 0.28], [0.014, 0.48], [0.028, 0.66], [0.02, h - 0.06]], x + (al ? t : 0), y, z + (al ? 0 : t), { seg: 6 }); } k.box('wood_carved', al ? w : 0.1, 0.07, al ? 0.1 : d, x, y + h - 0.035, z, { tint: 1.35, b: 0.025 }); k.box('wood_carved', al ? w : 0.07, 0.06, al ? 0.07 : d, x, y + 0.03, z);
}
function fixture(k, l) {
  k.chunk = l.room; k.base = null; const r = ROOMS[l.room], G2 = 'gold_tarnished', { x, y, z } = l; if (l.kind === 'moon' || l.kind === 'fire' || l.kind === 'ember') return;
  if (l.kind === 'candle') return;
  if (l.kind === 'chandelier') { const top = r.y + r.h; k.rod('iron_rusted', 0.012, 0.012, top - y - 0.1, x, (top + y) / 2 + 0.05, z, { seg: 5 }); k.turn(G2, [[0.02, -0.4], [0.07, -0.33], [0.03, -0.2], [0.09, -0.05], [0.03, 0.1], [0.05, 0.3], [0.01, 0.4]], x, y, z, { seg: 10 }); k.geo(G2, flat(new THREE.TorusGeometry(0.72, 0.022, 5, 32)), M4(x, y - 0.12, z, 0, PI / 2)); for (let i = 0; i < 10; i++) { const a = (i * PI) / 5, c = Math.cos(a), s = Math.sin(a); k.geo(G2, flat(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(x + c * 0.05, y, z + s * 0.05), V(x + c * 0.35, y - 0.3, z + s * 0.35), V(x + c * 0.72, y - 0.1, z + s * 0.72)]), 8, 0.012, 5))); k.turn(G2, [[0.01, 0], [0.045, 0.03], [0.04, 0.04]], x + c * 0.72, y - 0.1, z + s * 0.72, { seg: 7 }); k.rod('wax', 0.015, 0.013, 0.13, x + c * 0.72, y - 0.005, z + s * 0.72, { seg: 6 }); if (i % 3 !== 2) k.flame(x + c * 0.72, y + 0.11, z + s * 0.72, 0.085); k.cord([[x + c * 0.72, y - 0.12, z + s * 0.72], [x + Math.cos(a + 0.31) * 0.62, y - 0.32, z + Math.sin(a + 0.31) * 0.62], [x + Math.cos(a + 0.63) * 0.72, y - 0.12, z + Math.sin(a + 0.63) * 0.72]], 0.004, { seg: 6, rad: 3 }); } return; }
  if (l.kind === 'sconce') { const n = x < -3.4 && l.room === 'foyer' || l.room === 'library' ? [1, 0] : z < -1 ? [0, 1] : [0, -1], wx = l.room === 'foyer' ? -3.85 : l.room === 'library' ? 9.82 : x, wz = n[1] > 0 ? -1.85 : n[1] < 0 ? 0.85 : z, a = Math.atan2(n[0], n[1]); k.base = M4(wx, y, wz, a); k.box(G2, 0.1, 0.3, 0.02, 0, -0.12, 0.012); k.orb(G2, 0.035, 0, -0.12, 0.03); for (const s of [-1, 1]) { k.geo(G2, flat(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, -0.14, 0.03), V(s * 0.06, -0.2, 0.09), V(s * 0.11, -0.1, 0.13)]), 7, 0.009, 5))); k.turn(G2, [[0.01, 0], [0.036, 0.025], [0.03, 0.03]], s * 0.11, -0.1, 0.13, { seg: 7 }); k.rod('wax', 0.014, 0.012, 0.1, s * 0.11, -0.03, 0.13, { seg: 6 }); k.flame(s * 0.11, 0.06, 0.13, 0.075); } k.base = null; return; }
  if (l.kind === 'greenlamp') { k.base = M4(x, 0.8, z); k.turn(G2, [[0.09, 0], [0.09, 0.02], [0.015, 0.04], [0.012, 0.36]], 0, 0, 0); k.geo('shade_green', flat(new THREE.CylinderGeometry(0.08, 0.17, 0.12, 18, 1, true)), M4(0, 0.4, 0)); k.base = null; return; }
  if (l.kind === 'nightlight') { k.cord([[x, r.y + r.h, z], [x, y + 0.12, z]], 0.004, { seg: 3, rad: 3 }); k.geo('shade_warm', flat(new THREE.OctahedronGeometry(0.13, 0)), M4(x, y, z, 0.4, 0, 0, [1, 1.3, 1])); return; }
  // lamps: standing in the library, on the table in the bedroom, hanging everywhere else
  if (l.room === 'library') { k.turn(G2, [[0.15, 0], [0.15, 0.02], [0.03, 0.05], [0.014, 0.2], [0.014, 1.25]], x, 0, z); k.geo('shade_warm', flat(new THREE.CylinderGeometry(0.13, 0.23, 0.24, 20, 1, true)), M4(x, 1.42, z)); return; }
  if (l.room === 'bedroom') { k.turn('ceramic', [[0.06, 0], [0.09, 0.08], [0.05, 0.17], [0.012, 0.2], [0.012, 0.28]], 9.84, r.y + 0.72, 8.5, { tint: [0.6, 0.7, 0.9] }); k.geo('shade_warm', flat(new THREE.CylinderGeometry(0.08, 0.15, 0.17, 18, 1, true)), M4(9.84, r.y + 1.08, 8.5)); return; }
  const ceil = Math.min(L.ROOMS[l.room].y + r.h, y + 1.2); k.cord([[x, ceil, z], [x, y + 0.2, z]], 0.008, { seg: 3, rad: 4 }); k.turn('iron_rusted', [[0.02, 0.2], [0.05, 0.16], [0.11, 0.08], [0.115, 0.07], [0.02, 0.12]], x, y, z, { seg: 12, tint: 1.3 }); k.turn('iron_rusted', [[0.01, -0.12], [0.07, -0.12], [0.07, -0.09], [0.01, -0.08]], x, y, z, { seg: 10 }); for (let i = 0; i < 4; i++) k.rod('iron_rusted', 0.004, 0.004, 0.18, x + Math.cos(i * 1.57) * 0.065, y, z + Math.sin(i * 1.57) * 0.065, { seg: 4 }); k.flame(x, y, z, 0.09, 'candle');
}
/** Rugs, pictures and the cords that have grown through the house. */
export const PICTURES = [['foyer', 'w', 3.6, 1.9, 0.9, 1.2, 0], ['foyer', 'e', 5.4, 5.6, 1.0, 1.3, 1], ['foyer', 'w', 3.9, 5.5, 0.8, 1.0, 5], ['hall', 'n', -7.2, 2.1, 0.7, 0.9, 2], ['hall', 'n', -0.6, 2.05, 0.9, 1.1, 3], ['hall', 's', 5.2, 2.15, 0.8, 1.0, 4], ['hall', 's', -8.0, 2.1, 0.7, 0.9, 6], ['dining', 's', -7.0, 1.95, 0.8, 1.0, 1], ['dining', 'n', -5.2, 2.0, 0.6, 0.8, 7], ['study', 'e', -6.2, 1.95, 0.7, 0.9, 0], ['study', 'w', -3.4, 1.95, 0.6, 0.8, 4], ['landing', 'n', -9.0, 1.7, 0.7, 0.9, 5], ['landing', 'n', 4.8, 1.75, 0.8, 1.0, 2], ['landing', 's', -7.6, 1.7, 0.7, 0.9, 3], ['landing', 's', 8.2, 1.7, 0.7, 0.9, 7], ['bedroom', 'n', 5.7, 1.8, 0.7, 0.9, 6], ['nursery', 'e', 4.8, 1.75, 0.6, 0.8, 4], ['library', 'n', 6.4, 2.1, 0.8, 1.0, 0]];
const RUGS = [['foyer', -0.4, 5.0, 4.2, 4.2, 0], ['hall', -7, -0.5, 8.5, 1.5, 1], ['hall', 5, -0.5, 9.5, 1.5, 1], ['dining', -8.1, 5, 3.4, 5.6, 2], ['library', 5.9, 5.1, 2.2, 5.2, 0], ['library', 10.3, 5, 1.6, 4.8, 2], ['study', 7.7, -5.6, 3.8, 3.6, 2], ['landing', -7.0, -0.5, 9.0, 1.4, 1], ['landing', 7.2, -0.5, 8.4, 1.4, 1], ['bedroom', 7.8, 5.6, 4.2, 3.2, 0], ['nursery', -7.6, 5.2, 3.0, 3.0, 2], ['exchange', 8.4, -5.4, 3.6, 4.6, 1]];
function decor(k, R, world) {
  for (const [room, side, u, v, w, h, n] of PICTURES) { const W = wallFrame(room, side), p = W.P(u, v, 0.03); k.chunk = room; k.base = M4(p.x, p.y, p.z, W.ry, 0, (R() - 0.5) * 0.05); for (const s of [-1, 1]) { k.box('gold_tarnished', 0.07, h + 0.14, 0.05, s * (w / 2 + 0.03), 0, 0, { b: 0.02 }); k.box('gold_tarnished', w + 0.14, 0.07, 0.05, 0, s * (h / 2 + 0.03), 0, { b: 0.02 }); } const g = flat(new THREE.PlaneGeometry(w, h)), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, ((n % 4) + uv.getX(i)) / 4, (Math.floor(n / 4) + 1 - uv.getY(i)) / 2); k.geo('picture', g, M4(0, 0, 0.005), { uv: 'keep' }); k.base = null; }
  for (const [room, x, z, w, d, n] of RUGS) { k.chunk = room; const y = ROOMS[room].y + 0.012, nx = Math.ceil(w / 0.7), nz = Math.ceil(d / 0.7), g = flat(new THREE.PlaneGeometry(w, d, nx, nz)), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (n + (w > d ? uv.getY(i) : uv.getX(i)) * 0.98 + 0.01) / 3, w > d ? uv.getX(i) : uv.getY(i)); k.geo('rug', g, M4(x, y, z, 0, -PI / 2), { uv: 'keep', shadow: true }); }
  // cords: along the crown moulding, sagging across ceilings, thicker the nearer to the exchange
  const dense = { exchange: 26, landing: 12, hall: 9, foyer: 10, service: 5, study: 6, library: 5, bedroom: 6, nursery: 5, dining: 5, kitchen: 5, conservatory: 7, vault: 9, boiler: 7, coalstair: 3 };
  for (const [room, n] of Object.entries(dense)) { const r = ROOMS[room], top = r.y + r.h - 0.04; k.chunk = room; const wall = () => { const s = R() < 0.5, u = R(); return s ? V(r.x0 + 0.2 + u * (r.x1 - r.x0 - 0.4), top, R() < 0.5 ? r.z0 + 0.2 : r.z1 - 0.2) : V(R() < 0.5 ? r.x0 + 0.2 : r.x1 - 0.2, top, r.z0 + 0.2 + u * (r.z1 - r.z0 - 0.4)); };
    for (let i = 0; i < n; i++) { const a = wall(), b = wall(), sag = 0.12 + R() * 0.45, m = a.clone().lerp(b, 0.4 + R() * 0.2); m.y -= sag; k.cord([a, a.clone().lerp(m, 0.5).setY(top - sag * 0.75), m, b.clone().lerp(m, 0.5).setY(top - sag * 0.75), b], 0.008 + R() * 0.012, { seg: 16, rad: 4 }); if (R() < 0.55) { const s = a, down = 0.8 + R() * 1.6; k.cord([s, s.clone().setY(top - down * 0.5).add(V((R() - 0.5) * 0.1, 0, 0)), s.clone().setY(top - down)], 0.008 + R() * 0.006, { seg: 6, rad: 4 }); } } }
  // a few hung receivers: what it leaves behind
  for (const [x, y, z, room] of [[-2.2, 1.9, -0.2, 'hall'], [8.8, 5.55, -0.9, 'landing'], [6.6, 5.7, -4.0, 'exchange'], [10.4, 5.5, -6.8, 'exchange'], [2.4, -1.2, -7.4, 'vault'], [9.2, 5.75, -3.2, 'exchange']]) { k.chunk = room; const r = ROOMS[room]; k.cord([[x, r.y + r.h, z], [x + 0.03, y + 0.5, z], [x, y + 0.1, z]], 0.009, { seg: 6, rad: 4 }); receiver(k, x, y, z, 1.2 + R()); }
  void world;
}
/** Telephone handset, hanging by its tail */
export function receiver(k, x, y, z, ry = 0, rz = PI / 2) { const o = k.base; k.base = (o || new THREE.Matrix4()).clone().multiply(M4(x, y, z, ry, 0, rz)); handset(k); k.base = o; }
export function handset(k) { k.geo('bakelite', flat(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-0.095, -0.012, 0), V(-0.05, 0.018, 0), V(0.05, 0.018, 0), V(0.095, -0.012, 0)]), 10, 0.0135, 7))); for (const s of [-1, 1]) k.turn('bakelite', [[0.012, 0.012], [0.024, 0], [0.034, -0.018], [0.034, -0.028], [0.001, -0.03]], s * 0.098, -0.008, 0, { seg: 12, rz: s * 0.35 }); }
export { wallFrame, runs };
void G; void C;
