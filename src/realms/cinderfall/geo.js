// Procedural geometry kit shared by env.js and the weapons in roster.js.
import * as THREE from 'three';
import { noise1, smoothstep } from '../../engine/index.js';
export const TILE = { ash_cobble: 2, flagstone: 2.4, stone_blocks: 2, stone_plain: 1.5, brick_old: 1.6, plaster_ruined: 2, marble_tiles: 2, planks_dark: 2, wood_dark: 1, iron_rusted: 1, gold_tarnished: 0.8, steel_worn: 0.8 }, ALIAS = { parquet: 'planks_dark', bark: 'wood_dark' };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// ------------------------------------------------------------------ geometry helpers (all return non-indexed geometry with position+normal)
export const flat = (g) => { const n = g.index ? g.toNonIndexed() : g; if (n !== g) g.dispose(); return n; };
/** Box with bevelled edges; faces are cut into cells of about `cell` metres so vertex colour can carry grime. */
export function bevelBox(w, h, d, b = 0.05, cell = 3) {
  b = Math.min(b, w * 0.24, h * 0.24, d * 0.24); const pos = [], nor = [], H = [w / 2, h / 2, d / 2];
  const quad = (p, n) => { for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...p[i]); nor.push(...n[i]); } };
  for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
    const u = (ax + 1) % 3, v = (ax + 2) % 3, nu = Math.max(1, Math.round((2 * H[u]) / cell)), nv = Math.max(1, Math.round((2 * H[v]) / cell)), N = [0, 0, 0]; N[ax] = s;
    const P = (a, c) => { const q = [0, 0, 0]; q[ax] = s * H[ax]; q[u] = a; q[v] = c; return q; }, U = H[u] - b, W = H[v] - b;
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a0 = -U + (2 * U * i) / nu, a1 = -U + (2 * U * (i + 1)) / nu, c0 = -W + (2 * W * j) / nv, c1 = -W + (2 * W * (j + 1)) / nv, q = [P(a0, c0), P(a1, c0), P(a1, c1), P(a0, c1)]; if (s < 0) q.reverse(); quad(q, [N, N, N, N]); }
    for (const t of [-1, 1]) { // edge strip shared with the +-u face
      const N2 = [0, 0, 0]; N2[u] = t; const A = (c) => { const q = [0, 0, 0]; q[ax] = s * H[ax]; q[u] = t * U; q[v] = c; return q; }, B = (c) => { const q = [0, 0, 0]; q[ax] = s * (H[ax] - b); q[u] = t * H[u]; q[v] = c; return q; };
      const q = [A(-W), B(-W), B(W), A(W)], n = [N, N2, N2, N]; if (s * t < 0) { q.reverse(); n.reverse(); } quad(q, n);
    }
  }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) { const p = [[x * H[0], y * (H[1] - b), z * (H[2] - b)], [x * (H[0] - b), y * H[1], z * (H[2] - b)], [x * (H[0] - b), y * (H[1] - b), z * H[2]]], n = [[x, 0, 0], [0, y, 0], [0, 0, z]]; if (x * y * z < 0) { p.reverse(); n.reverse(); } for (let i = 0; i < 3; i++) { pos.push(...p[i]); nor.push(...n[i]); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return g;
}
export const lathe = (pts, seg = 16) => flat(new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), seg));
export const cyl = (r0, r1, h, seg = 12) => flat(new THREE.CylinderGeometry(r1, r0, h, seg, 1));
export const rock = (r, R) => { const g = new THREE.IcosahedronGeometry(r, 1), p = g.attributes.position, k = R.range(0, 99); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), s = 0.78 + 0.36 * noise1(x * 3 + k, 1) * noise1(z * 3 + y * 2 + k, 2) + 0.14 * noise1(y * 5 + k, 3); p.setXYZ(i, x * s * 1.15, y * s * 0.72, z * s); } g.computeVertexNormals(); return flat(g); };
/** Pointed-arch infill: rectangle w x rise with the arch cut away, depth d, base at y=0. */
export function spandrel(w, rise, d) { const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(-w / 2, rise); s.lineTo(w / 2, rise); s.lineTo(w / 2, 0); s.quadraticCurveTo(w * 0.44, rise * 0.72, 0, rise * 0.94); s.quadraticCurveTo(-w * 0.44, rise * 0.72, -w / 2, 0); const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 9 }); g.translate(0, 0, -d / 2); return flat(g); }
export const M4 = (x, y, z, yaw = 0, rx = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, yaw, rz, 'YXZ')), typeof s === 'number' ? V(s, s, s) : V(...s));

export class Buckets {
  map = new Map();
  /** uv: 'local' tiles from the geometry's own axes (after its own scale), 'world' from world axes so neighbouring slabs line up */
  add(mat, geo, m, { tint = 1, uv = 'local', chunk = '', dark = 0, tile } = {}) {
    mat = ALIAS[mat] || mat; const key = mat + '|' + chunk; let b = this.map.get(key); if (!b) this.map.set(key, (b = { mat, chunk, pos: [], nor: [], uv: [], col: [] }));
    const p = geo.attributes.position, n = geo.attributes.normal, T = tile || TILE[mat] || 1, a = V(), c = V(), nm = new THREE.Matrix3().getNormalMatrix(m), t = Array.isArray(tint) ? tint : [tint, tint, tint]; geo.computeBoundingBox(); const y0 = geo.boundingBox.min.y, yh = geo.boundingBox.max.y - y0;
    for (let i = 0; i < p.count; i++) {
      a.fromBufferAttribute(p, i); c.fromBufferAttribute(n, i); const ly = a.y - y0; let q = a, w = c; const wa = a.clone().applyMatrix4(m), wn = c.clone().applyMatrix3(nm).normalize(); if (uv === 'world') { q = wa; w = wn; }
      const ax = Math.abs(w.x), ay = Math.abs(w.y), az = Math.abs(w.z); if (ay > ax && ay > az) b.uv.push(q.x / T, q.z / T); else if (ax > az) b.uv.push((q.z * Math.sign(w.x || 1) * -1) / T, -q.y / T); else b.uv.push((q.x * Math.sign(w.z || 1)) / T, -q.y / T);
      b.pos.push(wa.x, wa.y, wa.z); b.nor.push(wn.x, wn.y, wn.z); const g = dark ? 1 - dark * (1 - smoothstep(0, Math.min(yh, 1.6), ly)) : 1; b.col.push(t[0] * g, t[1] * g, t[2] * g);
    }
    geo.dispose(); return this;
  }
  build(mats, group) {
    for (const b of this.map.values()) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3)); g.computeBoundingSphere(); const m = new THREE.Mesh(g, mats[b.mat]); m.name = `env_${b.mat}_${b.chunk}`; m.castShadow = mats[b.mat].userData.cast !== false; m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m); }
    this.map.clear();
  }
}
