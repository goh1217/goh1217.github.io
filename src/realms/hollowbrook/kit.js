// Geometry kit and light bake for the manor. Runs in node too (no DOM), so tests can build the whole house.
import * as THREE from 'three';
import { clamp, smoothstep } from '../../engine/util.js';
import { LIGHTS, ROOMS, ROOM_IDS, OPENINGS, roomAt } from './layout.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** metres per texture repeat */
export const TILE = { wallpaper: 1.6, wallpaper_torn: 1.6, parquet: 1.5, planks_dark: 2, plaster: 2, plaster_ruined: 2, wood_carved: 1, wood_dark: 1, marble_tiles: 2, flagstone: 2.4, brick_old: 1.6, stone_blocks: 2, dirt: 2, iron_rusted: 1, gold_tarnished: 0.8, cloth_heavy: 0.5, leather_worn: 0.5, paint_chipped: 1.2 };

export const flat = (g) => { const n = g.index ? g.toNonIndexed() : g; if (n !== g) g.dispose(); return n; };
export const M4 = (x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), typeof s === 'number' ? V(s, s, s) : V(...s));
/** Box with chamfered edges: 6 faces, 12 edge strips, 8 corners (44 triangles) */
export function bevelBox(w, h, d, b = 0.012) {
  b = Math.min(b, w * 0.24, h * 0.24, d * 0.24); const pos = [], nor = [], H = [w / 2, h / 2, d / 2]; const quad = (p, n) => { for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...p[i]); nor.push(...n[i]); } };
  for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
    const u = (ax + 1) % 3, v = (ax + 2) % 3, N = [0, 0, 0]; N[ax] = s; const P = (a, c) => { const q = [0, 0, 0]; q[ax] = s * H[ax]; q[u] = a; q[v] = c; return q; }, U = H[u] - b, W = H[v] - b, f = [P(-U, -W), P(U, -W), P(U, W), P(-U, W)]; if (s < 0) f.reverse(); quad(f, [N, N, N, N]);
    for (const t of [-1, 1]) { const N2 = [0, 0, 0]; N2[u] = t; const A = (c) => { const q = [0, 0, 0]; q[ax] = s * H[ax]; q[u] = t * U; q[v] = c; return q; }, B = (c) => { const q = [0, 0, 0]; q[ax] = s * (H[ax] - b); q[u] = t * H[u]; q[v] = c; return q; }, q = [A(-W), B(-W), B(W), A(W)], n = [N, N2, N2, N]; if (s * t < 0) { q.reverse(); n.reverse(); } quad(q, n); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return g;
}
const plainBox = (w, h, d) => flat(new THREE.BoxGeometry(w, h, d));
export const lathe = (pts, seg = 12) => flat(new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(Math.max(p[0], 1e-4), p[1])), seg));
export const cyl = (r0, r1, h, seg = 10) => flat(new THREE.CylinderGeometry(r1, r0, h, seg, 1));
export const ball = (r, a = 10, b = 7) => flat(new THREE.SphereGeometry(r, a, b));
export const tube = (pts, r = 0.012, seg = 14, rad = 5) => flat(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => (p.isVector3 ? p : V(...p)))), seg, r, rad));

// ---- light -----------------------------------------------------------------------------------------
const TINT = { chandelier: [1, 0.6, 0.27], sconce: [1, 0.55, 0.22], fire: [1, 0.4, 0.12], candle: [1, 0.58, 0.24], lamp: [1, 0.62, 0.3], greenlamp: [0.55, 0.85, 0.42], nightlight: [1, 0.42, 0.36], ember: [1, 0.36, 0.1] };
const POWER = { chandelier: 4.6, sconce: 1.9, fire: 3.0, candle: 1.5, lamp: 1.9, greenlamp: 2.0, nightlight: 1.4, ember: 3.4, moon: 2.3 };
/** rooms joined by an arch share light; doors do not */
const LINK = (() => { const m = Object.fromEntries(Object.keys(ROOMS).map((r) => [r, new Set([r])])); for (const o of OPENINGS) if (o.kind === 'arch') { const y = o.y + 1, a = o.axis === 'x' ? roomAt(o.line - 0.3, y, o.at) : roomAt(o.at, y, o.line - 0.3), b = o.axis === 'x' ? roomAt(o.line + 0.3, y, o.at) : roomAt(o.at, y, o.line + 0.3); if (a && b) { m[a].add(b); m[b].add(a); } } return m; })();
const BY_ROOM = Object.fromEntries(Object.keys(ROOMS).map((r) => [r, LIGHTS.filter((l) => LINK[r].has(l.room)).map((l) => ({ ...l, r: l.r || 7, c: TINT[l.kind], pw: (POWER[l.kind] || 2) * l.k, p: V(l.x, l.y, l.z) }))]));
const AMB = Object.fromEntries(Object.entries(BY_ROOM).map(([r, ls]) => { const a = [0.012, 0.011, 0.012, 0.03]; for (const l of ls) { const k = l.pw * (l.room === r ? 0.018 : 0.005); if (l.kind === 'moon') a[3] += k * 1.2; else { a[0] += k * l.c[0]; a[1] += k * l.c[1]; a[2] += k * l.c[2]; } } return [r, a]; }));
const _o = V(), _d = V();
/** [warm r, g, b, cold] arriving at p with normal n. world: cast shadow rays when given */
export function lightAt(p, n, room, world = null, out = [0, 0, 0, 0]) {
  const A = AMB[room] || [0.02, 0.02, 0.02, 0.05]; out[0] = A[0]; out[1] = A[1]; out[2] = A[2]; out[3] = A[3];
  for (const l of BY_ROOM[room] || []) {
    const dx = l.p.x - p.x, dy = l.p.y - p.y, dz = l.p.z - p.z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > l.r * l.r) continue; const d = Math.sqrt(d2) || 0.01; const nl = n ? clamp(((dx * n.x + dy * n.y + dz * n.z) / d) * 0.86 + 0.14) : 0.55; if (nl <= 0) continue;
    const f = 1 - (d2 / (l.r * l.r)) ** 2; const e = (l.pw * nl * f * f) / (0.75 + d2); if (e < 0.004) continue;
    if (world && d > 0.35) { _o.copy(p); if (n) _o.addScaledVector(n, 0.04); _d.set(l.p.x - _o.x, l.p.y - _o.y, l.p.z - _o.z); const m = _d.length(); if (world.raycast(_o, _d.divideScalar(m), m - 0.3, { movers: false })) continue; }
    if (l.kind === 'moon') out[3] += e; else { out[0] += e * l.c[0]; out[1] += e * l.c[1]; out[2] += e * l.c[2]; }
  }
  return out;
}

// ---- buckets ---------------------------------------------------------------------------------------
const _n3 = new THREE.Matrix3(), _p = V(), _n = V(), _l = [0, 0, 0, 0];
/** Merges geometry by material and chunk (room), with tiling uv, tint colour and baked light. */
export class Build {
  map = new Map(); chunk = 'foyer'; world = null; base = null; rays = 0;
  bucket(mat, chunk = this.chunk) { const k = chunk + '|' + mat; let b = this.map.get(k); if (!b) this.map.set(k, (b = { mat, chunk, pos: [], nor: [], uv: [], col: [], lit: [] })); return b; }
  /** o: tint number|[r,g,b], dark 0..1 (grime towards the foot), uv 'local'|'world'|'keep', shadow (cast bake rays) */
  geo(mat, g, m = null, { tint = 1, dark = 0, uv = 'local', shadow = false, tile, glow = null, spin = false } = {}) {
    const b = this.bucket(mat), M = this.base ? (m ? this.base.clone().multiply(m) : this.base) : m || new THREE.Matrix4(); _n3.getNormalMatrix(M); const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, t = Array.isArray(tint) ? tint : [tint, tint, tint], S = tile || TILE[mat] || 1; let y0 = 1e9, y1 = -1e9; if (dark) for (let i = 0; i < P.count; i++) { const y = P.getY(i); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    for (let i = 0; i < P.count; i++) {
      const lx = P.getX(i), ly = P.getY(i), lz = P.getZ(i), nx = N.getX(i), ny = N.getY(i), nz = N.getZ(i); _p.set(lx, ly, lz).applyMatrix4(M); _n.set(nx, ny, nz).applyMatrix3(_n3).normalize(); b.pos.push(_p.x, _p.y, _p.z); b.nor.push(_n.x, _n.y, _n.z);
      if (uv === 'keep') b.uv.push(U.getX(i), U.getY(i)); else { const q = uv === 'world' ? _p : { x: lx, y: ly, z: lz }, w = uv === 'world' ? _n : { x: nx, y: ny, z: nz }, ax = Math.abs(w.x), ay = Math.abs(w.y), az = Math.abs(w.z); let u, v; if (ay > ax && ay > az) { u = q.x / S; v = q.z / S; } else if (ax > az) { u = -q.z * Math.sign(w.x || 1) / S; v = -q.y / S; } else { u = q.x * Math.sign(w.z || 1) / S; v = -q.y / S; } spin ? b.uv.push(v, u) : b.uv.push(u, v); }
      const k = dark ? 1 - dark * (1 - smoothstep(0, Math.min(y1 - y0, 1.2) || 1, ly - y0)) : 1; b.col.push(t[0] * k, t[1] * k, t[2] * k); if (glow) b.lit.push(...glow); else { lightAt(_p, _n, this.chunk, shadow ? this.world : null, _l); b.lit.push(_l[0], _l[1], _l[2], _l[3]); }
    }
    g.dispose(); return this;
  }
  box(mat, w, h, d, x = 0, y = 0, z = 0, o = {}) { return this.geo(mat, o.b === 0 ? plainBox(w, h, d) : bevelBox(w, h, d, o.b ?? 0.012), M4(x, y, z, o.ry, o.rx, o.rz), o); }
  /** box standing on y */
  slab(mat, w, h, d, x = 0, y = 0, z = 0, o = {}) { return this.box(mat, w, h, d, x, y + h / 2, z, o); }
  turn(mat, pts, x = 0, y = 0, z = 0, o = {}) { return this.geo(mat, lathe(pts, o.seg || 10), M4(x, y, z, o.ry, o.rx, o.rz), o); }
  rod(mat, r0, r1, h, x = 0, y = 0, z = 0, o = {}) { return this.geo(mat, cyl(r0, r1, h, o.seg || 8), M4(x, y, z, o.ry, o.rx, o.rz), o); }
  orb(mat, r, x = 0, y = 0, z = 0, o = {}) { return this.geo(mat, ball(r, o.seg || 10, o.rows || 7), M4(x, y, z, o.ry, o.rx, o.rz, o.s || 1), o); }
  cord(pts, r = 0.012, o = {}) { return this.geo('cord', tube(pts, r, o.seg || 14, o.rad || 5), null, { tint: 1, ...o }); }
  /** Flat panel cut into cells with ray-traced light. o0 corner, u and v edge vectors, n normal; grime(uMetres, vMetres) -> multiplier */
  panel(mat, o0, u, v, n, { cell = 0.5, tint = 1, grime = null, shadow = true, tile } = {}) {
    const b = this.bucket(mat), lu = u.length(), lv = v.length(), nu = Math.max(1, Math.ceil(lu / cell)), nv = Math.max(1, Math.ceil(lv / cell)), S = tile || TILE[mat] || 1, W = nu + 1, pts = [], T = Array.isArray(tint) ? tint : [tint, tint, tint];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = o0.clone().addScaledVector(u, i / nu).addScaledVector(v, j / nv); const s = p.clone(); s.addScaledVector(u, (0.5 - i / nu) * 0.02 / Math.max(lu, 0.1)).addScaledVector(v, (0.5 - j / nv) * 0.02 / Math.max(lv, 0.1)); const l = lightAt(s, n, this.chunk, shadow ? this.world : null, [0, 0, 0, 0]), g = grime ? grime((i / nu) * lu, (j / nv) * lv) : 1; const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z); const uv = ay > ax && ay > az ? [p.x / S, p.z / S] : ax > az ? [-p.z * Math.sign(n.x) / S, -p.y / S] : [p.x * Math.sign(n.z) / S, -p.y / S]; pts.push({ p, l, g, uv }); }
    const flip = u.clone().cross(v).dot(n) < 0; const put = (q) => { b.pos.push(q.p.x, q.p.y, q.p.z); b.nor.push(n.x, n.y, n.z); b.uv.push(...q.uv); b.col.push(q.g * T[0], q.g * T[1], q.g * T[2]); b.lit.push(...q.l); };
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = pts[j * W + i], c = pts[j * W + i + 1], d = pts[(j + 1) * W + i + 1], e = pts[(j + 1) * W + i]; const la = a.l[0] + d.l[0] + a.l[3] + d.l[3], lb = c.l[0] + e.l[0] + c.l[3] + e.l[3]; const tri = la > lb ? [a, c, d, a, d, e] : [c, d, e, c, e, a]; if (flip) tri.reverse(); tri.forEach(put); }
    return this;
  }
  /** Untextured materials become one draw call per room: colour goes to vertex colour, roughness and metalness to `aux`. table: {name: {into, c:[r,g,b], r, m, glow}} */
  #merge(table) {
    for (const [key, b] of [...this.map]) { const t = table[b.mat]; if (!t || !b.pos.length) continue; this.map.delete(key); const o = this.bucket(t.into, b.chunk); o.rm ||= []; const put = (to, from) => { for (let i = 0; i < from.length; i++) to.push(from[i]); }; put(o.pos, b.pos); put(o.nor, b.nor); put(o.uv, b.uv); put(o.lit, b.lit); for (let i = 0; i < b.col.length; i += 3) { o.col.push(b.col[i] * t.c[0], b.col[i + 1] * t.c[1], b.col[i + 2] * t.c[2]); o.rm.push(t.r ?? 1, t.m ?? 0); } }
  }
  geometry(b) { const g = new THREE.BufferGeometry(), A = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); A('position', b.pos, 3); A('normal', b.nor, 3); A('uv', b.uv, 2); A('color', b.col, 3); A('lit', b.lit, 4); const n = b.pos.length / 3, aux = new Float32Array(n * 3), room = Math.max(0, ROOM_IDS.indexOf(b.chunk)); for (let i = 0; i < n; i++) { aux[i * 3] = room; aux[i * 3 + 1] = b.rm ? b.rm[i * 2] : 1; aux[i * 3 + 2] = b.rm ? b.rm[i * 2 + 1] : 0; } g.setAttribute('aux', new THREE.BufferAttribute(aux, 3)); g.computeBoundingSphere(); return g; }
  /** Meshes for everything collected so far, added to groups[chunk]; clears the buckets */
  flush(mats, groupOf) { const out = []; this.#merge(mats.$merge || {}); for (const b of this.map.values()) { if (!b.pos.length) continue; const m = mats[b.mat]; if (!m) throw new Error('hollowbrook: no material ' + b.mat); const mesh = new THREE.Mesh(this.geometry(b), m); mesh.name = `${b.chunk}:${b.mat}`; mesh.castShadow = m.userData.cast !== false; mesh.receiveShadow = m.userData.receive !== false; mesh.matrixAutoUpdate = false; groupOf(b.chunk).add(mesh); out.push(mesh); } this.map.clear(); return out; }
  get triangles() { let n = 0; for (const b of this.map.values()) n += b.pos.length / 9; return n; }
}
