// The lamplighter's gloves. A hand is a dozen capsules melted together and skinned once at load (surface nets), lit in the shader by the lantern's own flame.
import * as THREE from 'three';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const WRIST = V(0.028, 0.112, 0.074), ARM = V(0.42, -0.5, 0.76).normalize();

/** Closed right hand round a bar along x through (0, 0.15, 0). Returns a distance function. */
function handField() {
  const caps = [], C = (g, a, b, r0, r1) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; caps.push({ g, a, d, l2: d[0] ** 2 + d[1] ** 2 + d[2] ** 2, r0, r1 }); }, W = WRIST, at = (k) => [W.x + ARM.x * k, W.y + ARM.y * k, W.z + ARM.z * k];
  for (let i = 0; i < 4; i++) { const x = -0.0315 + i * 0.0205, e = [0, 0.004, 0.002, -0.004][i], s = [1, 1.04, 1, 0.86][i], k = [x * 1.0, 0.1605 + e, 0.027 + i * 0.0018], p = [x * 0.99, 0.176 + e, -0.007 * s], q = [x * 0.97, 0.1555 + e * 0.5, -0.0255 * s], t = [x * 0.95, 0.1375, -0.012]; C(i + 1, k, p, 0.0112 * s, 0.0102 * s); C(i + 1, p, q, 0.0104 * s, 0.0094 * s); C(i + 1, q, t, 0.0095 * s, 0.0085 * s); C(0, k, [W.x + (i - 1.5) * 0.0085, W.y + 0.01, W.z - 0.008], 0.0128, 0.0165); }
  C(0, [-0.012, 0.142, 0.032], [W.x - 0.006, W.y + 0.004, W.z - 0.01], 0.014, 0.02); C(0, [0.018, 0.142, 0.036], [W.x + 0.006, W.y + 0.004, W.z - 0.01], 0.014, 0.02); C(0, at(-0.006), at(0.05), 0.0235, 0.0285);
  C(5, [0.004, 0.124, 0.056], [-0.034, 0.136, 0.034], 0.0165, 0.0118); C(5, [-0.034, 0.136, 0.034], [-0.0405, 0.141, 0.006], 0.0114, 0.0105); C(5, [-0.0405, 0.141, 0.006], [-0.027, 0.138, -0.017], 0.0106, 0.009);
  const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }, G = new Float64Array(6);
  return (x, y, z) => {
    G.fill(1); for (const c of caps) { const px = x - c.a[0], py = y - c.a[1], pz = z - c.a[2], h = clamp((px * c.d[0] + py * c.d[1] + pz * c.d[2]) / c.l2), dx = px - c.d[0] * h, dy = py - c.d[1] * h, dz = pz - c.d[2] * h; G[c.g] = smin(G[c.g], Math.sqrt(dx * dx + dy * dy + dz * dz) - (c.r0 + (c.r1 - c.r0) * h), c.g ? 0.003 : 0.014); }
    let f = G[1]; for (let i = 2; i < 5; i++) f = smin(f, G[i], 0.0022); let d = smin(f, G[0], 0.011); d = smin(d, G[5], 0.007);
    // leather: creases over the joints, gathered wrist, three stitched ridges on the back
    const s = (x - WRIST.x) * ARM.x + (y - WRIST.y) * ARM.y + (z - WRIST.z) * ARM.z; if (s > -0.02) d += 0.0011 * Math.sin(s * 760 + Math.sin(x * 130) * 0.8) * clamp((s + 0.02) * 60) * clamp((0.034 - s) * 90);
    d += 0.00055 * Math.sin(z * 520 + x * 190) * Math.sin(x * 240 - y * 150) * (1 - clamp(Math.abs(s + 0.05) * 9)); if (s < -0.015 && y > 0.14 && z > 0.02 && z < 0.062) for (let i = 0; i < 3; i++) { const u = clamp((z - 0.02) / 0.05), lx = -0.021 + i * 0.0205 + (0.02 - i * 0.008) * u; d -= 0.0012 * Math.exp(-(((x - lx) / 0.0016) ** 2)); }
    return d;
  };
}
/** Surface nets over a box: smooth, closed, few triangles */
export function skin(f, lo, hi, h) {
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / h) + 1), [nx, ny, nz] = n, F = new Float32Array(nx * ny * nz), id = (i, j, k) => i + nx * (j + ny * k); for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) F[id(i, j, k)] = f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h);
  const vid = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = [], E = []; for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) E.push([a, a | b]);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { let c = 0, x = 0, y = 0, z = 0; for (const [a, b] of E) { const fa = F[id(i + (a & 1), j + ((a >> 1) & 1), k + (a >> 2))], fb = F[id(i + (b & 1), j + ((b >> 1) & 1), k + (b >> 2))]; if (fa < 0 === fb < 0) continue; const t = fa / (fa - fb); x += (a & 1) + t * ((b & 1) - (a & 1)); y += ((a >> 1) & 1) + t * (((b >> 1) & 1) - ((a >> 1) & 1)); z += (a >> 2) + t * ((b >> 2) - (a >> 2)); c++; } if (c) { vid[id(i, j, k)] = pos.length / 3; pos.push(lo[0] + (i + x / c) * h, lo[1] + (j + y / c) * h, lo[2] + (k + z / c) * h); } }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const s = F[id(i, j, k)] < 0; if (s !== F[id(i + 1, j, k)] < 0) quad(vid[id(i, j - 1, k - 1)], vid[id(i, j, k - 1)], vid[id(i, j, k)], vid[id(i, j - 1, k)], !s); if (s !== F[id(i, j + 1, k)] < 0) quad(vid[id(i - 1, j, k - 1)], vid[id(i - 1, j, k)], vid[id(i, j, k)], vid[id(i, j, k - 1)], !s); if (s !== F[id(i, j, k + 1)] < 0) quad(vid[id(i - 1, j - 1, k)], vid[id(i, j - 1, k)], vid[id(i, j, k)], vid[id(i - 1, j, k)], !s); }
  const N = pos.length / 3, nor = new Float32Array(N * 3), col = new Float32Array(N * 3), e = 0.0007; for (let i = 0; i < N; i++) { const [x, y, z] = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]; let a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e); const l = Math.hypot(a, b, c) || 1; a /= l; b /= l; c /= l; nor.set([a, b, c], i * 3); let o = 0; for (const s of [0.004, 0.009, 0.018]) o += clamp(f(x + a * s, y + b * s, z + c * s) / s); const v = 0.12 + 0.88 * (o / 3) ** 1.6; col.set([v, v, v], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx); return g;
}
/** Coat sleeve: a tube that sags, folds and rolls in at the cuff */
function sleeve() {
  const RN = 64, SN = 48, pos = [], col = [], idx = [], x = V(1, 0, 0).addScaledVector(ARM, -ARM.x).normalize(), y = ARM.clone().cross(x), p = V();
  for (let i = 0; i <= RN; i++) { const t = i / RN, roll = i < 3, s = roll ? 0.052 - i * 0.006 : 0.036 + (t - 3 / RN) * 0.4, band = !roll && s < 0.094; for (let j = 0; j <= SN; j++) { const a = (j / SN) * PI * 2; let r = roll ? 0.0325 + i * 0.0035 : 0.0435 + s * 0.075 + (band ? 0.0035 : 0), f = 0; if (!roll) { const w = band ? 0.25 : 1; f = Math.sin(s * 95 + Math.sin(a + 0.6) * 2.4) * 0.5 + Math.sin(s * 171 - Math.sin(a * 2) * 1.7 + 1) * 0.3 + Math.sin(a * 3 + s * 40) * 0.3; r += f * 0.0042 * w; } p.copy(WRIST).addScaledVector(ARM, s).addScaledVector(x, Math.cos(a) * r).addScaledVector(y, Math.sin(a) * r); p.y -= Math.max(0, s - 0.09) ** 2 * 0.35; pos.push(p.x, p.y, p.z); const v = roll ? 0.15 + i * 0.25 : clamp(0.72 + f * 0.36) * (Math.abs(s - 0.095) < 0.004 ? 0.35 : 1); col.push(v, v, v); } }
  for (let i = 0; i < RN; i++) for (let j = 0; j < SN; j++) { const a = i * (SN + 1) + j, b = a + SN + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** Lit by the flame at `flame` (object space) plus what the room throws back. Maps go on from three sides: there are no seams to hide. */
export function handMaterial(src, { color, tile, gloss, flame, bump = 0.7, fuzz = 0 }) {
  const m = new THREE.MeshBasicMaterial({ color, vertexColors: true }), blank = () => { const t = new THREE.DataTexture(new Uint8Array([160, 160, 160, 255]), 1, 1); t.needsUpdate = true; return t; }, u = { tA: { value: src?.map || blank() }, tN: { value: src?.normalMap || null }, uFlame: { value: flame }, uK: { value: new THREE.Vector4(tile, gloss, src?.normalMap ? bump : 0, fuzz) } };
  if (!u.tN.value) { u.tN.value = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1); u.tN.value.needsUpdate = true; } m.userData.u = u;
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 oP, oN, oE;').replace('#include <begin_vertex>', '#include <begin_vertex>\n oP = position; oN = normal; oE = (inverse(modelViewMatrix) * vec4(0.0, 0.0, 0.0, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 oP, oN, oE; uniform sampler2D tA, tN; uniform vec3 uFlame; uniform vec4 uK;').replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 n = normalize(oN), w = pow(abs(n), vec3(4.0)); w /= w.x + w.y + w.z; vec3 q = oP * uK.x; vec3 tx = texture2D(tA, q.zy).rgb * w.x + texture2D(tA, q.xz).rgb * w.y + texture2D(tA, q.xy).rgb * w.z;
        vec2 a = texture2D(tN, q.zy).xy - 0.5, b = texture2D(tN, q.xz).xy - 0.5, c = texture2D(tN, q.xy).xy - 0.5; n = normalize(n + uK.z * 2.0 * (vec3(0.0, a.y, a.x) * w.x + vec3(b.x, 0.0, b.y) * w.y + vec3(c.x, c.y, 0.0) * w.z));
        vec3 L = uFlame - oP; float d2 = dot(L, L); L = normalize(L); vec3 E = normalize(oE - oP), H = normalize(L + E); float nl = max(0.0, dot(n, L) * 0.75 + 0.25), at = 0.03 / (0.012 + d2), nv = max(0.0, dot(n, E));
        vec3 back = normalize(vec3(-0.35, 0.35, -0.85)); float bl = max(0.0, dot(n, back) * 0.6 + 0.4), top = max(0.0, n.y); float lum = dot(tx, vec3(0.33)); vec3 al = diffuseColor.rgb * mix(vec3(lum), tx, 0.5) * 2.4;
        float fl = max(0.0, dot(n, normalize(vec3(-0.75, 0.35, 0.55)))); vec3 lit = vec3(3.6, 2.0, 0.95) * nl * at + vec3(1.5, 0.95, 0.55) * bl + vec3(1.15, 0.78, 0.5) * fl + vec3(0.1, 0.14, 0.2) * top + vec3(0.16, 0.11, 0.08);
        float sp = pow(max(0.0, dot(n, H)), 26.0) * at * 1.6 + pow(max(0.0, dot(n, normalize(back + E))), 18.0) * 0.5; diffuseColor.rgb = al * lit + vec3(1.0, 0.62, 0.32) * sp * uK.y * (0.5 + lum) * vColor.r + uK.w * pow(1.0 - nv, 3.0) * vec3(0.3, 0.19, 0.11) * (bl + nl * at); }`); };
  m.customProgramCacheKey = () => 'hbhand'; return m;
}
/** {hand, sleeve, mats}: right hand; mirror x for the left */
export function buildGlove(M) {
  const f = handField(), geo = skin(f, [-0.062, 0.03, -0.047], [0.092, 0.196, 0.14], 0.0021), sl = sleeve(), flame = V(0, -0.012, 0);
  const make = (fl) => { const leather = handMaterial(M.leather_worn, { color: 0x8a5532, tile: 9, gloss: 0.5, flame: fl, bump: 0.9 }), wool = handMaterial(M.cloth_heavy, { color: 0x5a4c44, tile: 7, gloss: 0.03, flame: fl, bump: 1.1, fuzz: 0.5 }), g = new THREE.Group(); g.add(new THREE.Mesh(geo, leather), new THREE.Mesh(sl, wool)); wool.side = THREE.DoubleSide; g.traverse((o) => { o.castShadow = o.receiveShadow = false; }); return { group: g, mats: [leather, wool] }; };
  return { right: make(flame), left: make(V(-0.5, -0.1, 0.05)) };
}
