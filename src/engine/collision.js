// Collision: static triangles in a BVH, optional heightfield, and moving solids (doors, lifts).
// Characters are floating capsules: the body collides above step height and a swept sphere finds the
// ground, so stairs, kerbs and rubble never snag, slopes never creep and corners never jitter.
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { clamp, damp } from './util.js';

const V = () => new THREE.Vector3();
export const SURFACES = ['stone', 'wood', 'dirt', 'grass', 'sand', 'metal', 'water', 'carpet', 'ash', 'gravel', 'snow'];
const _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _p = V(), _q = V(), _n = V(), _m4 = new THREE.Matrix4(), _box = new THREE.Box3(), _ray = new THREE.Ray();
const _p0 = V(), _q0 = V(), _D = V();
const UP = new THREE.Vector3(0, 1, 0);

// ---- primitive tests -------------------------------------------------------------------------
/** Closest points between segments p1q1 and p2q2; writes c1,c2 and returns squared distance. */
export function segSeg(p1, q1, p2, q2, c1, c2) {
  const d1x = q1.x - p1.x, d1y = q1.y - p1.y, d1z = q1.z - p1.z, d2x = q2.x - p2.x, d2y = q2.y - p2.y, d2z = q2.z - p2.z;
  const rx = p1.x - p2.x, ry = p1.y - p2.y, rz = p1.z - p2.z;
  const a = d1x * d1x + d1y * d1y + d1z * d1z, e = d2x * d2x + d2y * d2y + d2z * d2z, f = d2x * rx + d2y * ry + d2z * rz;
  let s, t;
  if (a < 1e-10 && e < 1e-10) { s = t = 0; } else if (a < 1e-10) { s = 0; t = clamp(f / e); } else {
    const c = d1x * rx + d1y * ry + d1z * rz;
    if (e < 1e-10) { t = 0; s = clamp(-c / a); } else {
      const b = d1x * d2x + d1y * d2y + d1z * d2z, den = a * e - b * b;
      s = den > 1e-10 ? clamp((b * f - c * e) / den) : 0; t = (b * s + f) / e;
      if (t < 0) { t = 0; s = clamp(-c / a); } else if (t > 1) { t = 1; s = clamp((b - c) / a); }
    }
  }
  c1.set(p1.x + d1x * s, p1.y + d1y * s, p1.z + d1z * s); c2.set(p2.x + d2x * t, p2.y + d2y * t, p2.z + d2z * t);
  return c1.distanceToSquared(c2);
}
const T = new THREE.Triangle(), _s1 = V(), _s2 = V(), _t1 = V(), _t2 = V();
/** Closest points between segment pq and triangle abc. Returns squared distance (0 if crossing). */
function segTri(p, q, a, b, c, onSeg, onTri) {
  T.a.copy(a); T.b.copy(b); T.c.copy(c);
  let best = Infinity;
  const take = (d, s, t) => { if (d < best) { best = d; onSeg.copy(s); onTri.copy(t); } };
  T.closestPointToPoint(p, _t1); take(_t1.distanceToSquared(p), p, _t1);
  T.closestPointToPoint(q, _t1); take(_t1.distanceToSquared(q), q, _t1);
  take(segSeg(p, q, a, b, _s1, _t2), _s1, _t2); take(segSeg(p, q, b, c, _s1, _t2), _s1, _t2); take(segSeg(p, q, c, a, _s1, _t2), _s1, _t2);
  // crossing the interior
  T.getNormal(_s2); const dp = _s2.dot(p) - _s2.dot(a), dq = _s2.dot(q) - _s2.dot(a);
  if (dp * dq < 0) { _t1.copy(p).lerp(q, dp / (dp - dq)); if (T.containsPoint(_t1)) { best = 0; onSeg.copy(_t1); onTri.copy(_t1); } }
  return best;
}
const lowestRoot = (a, b, c, max) => { // smallest t in [0,max] of at^2+bt+c
  const d = b * b - 4 * a * c; if (d < 0 || Math.abs(a) < 1e-12) return -1;
  const s = Math.sqrt(d); let r1 = (-b - s) / (2 * a), r2 = (-b + s) / (2 * a); if (r1 > r2) [r1, r2] = [r2, r1];
  return r1 >= 0 && r1 <= max ? r1 : -1;
};
const _sn = V(), _sc = V(), _se = V(), _sv = V();
/** Sweep a sphere of radius r from o along unit d. Returns distance (<= max) or -1; writes contact. */
function sweepTri(o, d, max, r, a, b, c, contact) {
  T.a.copy(a); T.b.copy(b); T.c.copy(c); T.getNormal(_sn);
  const dist = _sn.dot(o) - _sn.dot(a), nd = _sn.dot(d), side = dist >= 0 ? 1 : -1;
  // already touching?
  T.closestPointToPoint(o, _sc); if (_sc.distanceToSquared(o) <= r * r) { contact.copy(_sc); return 0; }
  if (Math.abs(nd) > 1e-9) { // face
    const t = (side * r - dist) / nd;
    if (t >= 0 && t <= max) { _sc.copy(o).addScaledVector(d, t).addScaledVector(_sn, -side * r); if (T.containsPoint(_sc)) { contact.copy(_sc); return t; } }
  }
  let best = -1, lim = max;
  const verts = [a, b, c];
  for (let i = 0; i < 3; i++) { // vertices
    const v = verts[i], B = 2 * (d.x * (o.x - v.x) + d.y * (o.y - v.y) + d.z * (o.z - v.z)), C = o.distanceToSquared(v) - r * r, t = lowestRoot(1, B, C, lim);
    if (t >= 0) { best = lim = t; contact.copy(v); }
  }
  for (let i = 0; i < 3; i++) { // edges
    const v = verts[i]; _se.subVectors(verts[(i + 1) % 3], v); _sv.subVectors(v, o);
    const ee = _se.lengthSq(), ed = _se.dot(d), ev = _se.dot(_sv);
    const t = lowestRoot(ee * -1 + ed * ed, 2 * (ee * d.dot(_sv) - ed * ev), ee * (r * r - _sv.lengthSq()) + ev * ev, lim);
    if (t >= 0) { const f = (ed * t - ev) / ee; if (f >= 0 && f <= 1) { best = lim = t; contact.copy(v).addScaledVector(_se, f); } }
  }
  return best;
}

// ---- world -----------------------------------------------------------------------------------
/** A solid with its own transform. Set .position/.quaternion (or .setYaw) each tick; characters standing on it are carried. */
class Mover {
  constructor(geometry, surface, data) { this.geometry = geometry; this.surface = surface; this.data = data; this.bvh = new MeshBVH(geometry, { maxLeafTris: 4 }); this.enabled = true; this.position = V(); this.quaternion = new THREE.Quaternion(); this.matrix = new THREE.Matrix4(); this.inverse = new THREE.Matrix4(); this.prev = new THREE.Matrix4(); this.box = new THREE.Box3(); geometry.computeBoundingBox(); this.sync(); this.prev.copy(this.matrix); }
  setYaw(y) { this.quaternion.setFromAxisAngle(UP, y); return this; }
  /** Apply the transform now. Call after moving it (CollisionWorld.update does this for all movers). */
  sync() { this.prev.copy(this.matrix); this.matrix.makeRotationFromQuaternion(this.quaternion).setPosition(this.position); this.inverse.copy(this.matrix).invert(); this.box.copy(this.geometry.boundingBox).applyMatrix4(this.matrix); return this; }
}

export class CollisionWorld {
  autoUpdate = false;
  #parts = []; movers = []; bodies = []; heightfield = null; bvh = null; #surf = null; #tris = []; #nTris = 0;
  // --- building
  /** Add every mesh below object (world transforms applied). surface: name or mesh => name (default mesh.userData.surface || 'stone'). filter: mesh => bool */
  addObject(object, { surface, filter } = {}) {
    object.updateWorldMatrix(true, true);
    object.traverse((m) => { if (m.isMesh && !m.isSkinnedMesh && (!filter || filter(m))) this.addGeometry(m.geometry, m.matrixWorld, (typeof surface === 'function' ? surface(m) : surface) || m.userData.surface || m.material?.userData?.surface || 'stone', m.isInstancedMesh ? m : null); });
    return this;
  }
  addGeometry(geometry, matrix = new THREE.Matrix4(), surface = 'stone', instanced = null) {
    const src = geometry.index ? geometry.toNonIndexed() : geometry, pos = src.attributes.position;
    for (let k = 0; k < (instanced?.count ?? 1); k++) {
      const out = new Float32Array(pos.count * 3); if (instanced) { instanced.getMatrixAt(k, _m4); _m4.premultiply(matrix); } else _m4.copy(matrix);
      const flip = _m4.determinant() < 0;
      for (let i = 0; i < pos.count; i++) { _a.fromBufferAttribute(pos, i).applyMatrix4(_m4); const j = flip ? i - (i % 3) + [0, 2, 1][i % 3] : i; _a.toArray(out, j * 3); }
      this.#parts.push([out, Math.max(0, SURFACES.indexOf(surface))]);
    }
    return this;
  }
  /** center [x,y,z], size [w,h,d] in metres, yaw radians */
  addBox(center, size, yaw = 0, surface = 'stone') { const g = new THREE.BoxGeometry(...size); this.addGeometry(g, new THREE.Matrix4().makeRotationY(yaw).setPosition(...center), surface); g.dispose(); return this; }
  addCylinder(base, radius, height, surface = 'stone', sides = 12) { const g = new THREE.CylinderGeometry(radius, radius, height, sides); this.addGeometry(g, new THREE.Matrix4().setPosition(base[0], base[1] + height / 2, base[2]), surface); g.dispose(); return this; }
  /** heights: Float32Array (nx*nz, row major, x fastest) centred on origin [x,z]; size [w,d]. surfaceAt(x,z,slope) -> surface name. */
  setHeightfield({ heights, nx, nz, size, origin = [0, 0], surfaceAt }) { this.heightfield = { heights, nx, nz, w: size[0], d: size[1], x0: origin[0] - size[0] / 2, z0: origin[1] - size[1] / 2, cx: size[0] / (nx - 1), cz: size[1] / (nz - 1), surfaceAt }; let hi = -1e9, lo = 1e9; for (const h of heights) { if (h > hi) hi = h; if (h < lo) lo = h; } this.heightfield.max = hi; this.heightfield.min = lo; return this; }
  /** Must be called once after adding static geometry. */
  build() {
    const n = this.#parts.reduce((s, p) => s + p[0].length, 0); if (!n) return this;
    const pos = new Float32Array(n), surf = new Uint8Array(n / 3); let o = 0;
    for (const [p, s] of this.#parts) { pos.set(p, o); surf.fill(s, o / 3, (o + p.length) / 3); o += p.length; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.geometry = g; this.#surf = surf; this.bvh = new MeshBVH(g, { maxLeafTris: 6 }); this.#parts = [];
    g.computeBoundingBox(); this.bounds = g.boundingBox.clone();
    return this;
  }
  /** Moving solid from a geometry or {size:[w,h,d], offset:[x,y,z]} box. Returns a Mover {position, quaternion, setYaw(), enabled, data}. */
  addMover(shape, { surface = 'stone', data = null, position, yaw } = {}) {
    let g; if (shape.isBufferGeometry) g = shape.clone(); else { g = new THREE.BoxGeometry(...shape.size); if (shape.offset) g.translate(...shape.offset); }
    const m = new Mover(g, surface, data); if (position) m.position.set(...(position.toArray?.() ?? position)); if (yaw) m.setYaw(yaw); m.sync(); m.prev.copy(m.matrix); this.movers.push(m); return m;
  }
  removeMover(m) { this.movers = this.movers.filter((x) => x !== m); }
  /** Call once per tick BEFORE moving bodies, after changing mover transforms. */
  update() { for (const m of this.movers) m.sync(); }
  #surfaceOf(vertex) { return SURFACES[this.#surf[vertex]]; }

  // --- heightfield
  heightAt(x, z) {
    const f = this.heightfield; if (!f) return -Infinity;
    const u = (x - f.x0) / f.cx, v = (z - f.z0) / f.cz; if (u < 0 || v < 0 || u > f.nx - 1 || v > f.nz - 1) return -Infinity;
    const i = Math.min(u | 0, f.nx - 2), j = Math.min(v | 0, f.nz - 2), a = u - i, b = v - j, k = j * f.nx + i, H = f.heights;
    const h00 = H[k], h10 = H[k + 1], h01 = H[k + f.nx], h11 = H[k + f.nx + 1];
    return a + b <= 1 ? h00 + (h10 - h00) * a + (h01 - h00) * b : h11 + (h01 - h11) * (1 - a) + (h10 - h11) * (1 - b);
  }
  normalAt(x, z, out = V()) { const f = this.heightfield, e = Math.min(f.cx, f.cz) * 0.5; const h = this.heightAt(x, z), hx = this.heightAt(x + e, z), hz = this.heightAt(x, z + e); return out.set(h - hx, e, h - hz).normalize(); }
  #fieldTris(box, cb) {
    const f = this.heightfield; if (!f || box.min.y > f.max) return;
    const i0 = Math.max(0, Math.floor((box.min.x - f.x0) / f.cx)), i1 = Math.min(f.nx - 2, Math.floor((box.max.x - f.x0) / f.cx)), j0 = Math.max(0, Math.floor((box.min.z - f.z0) / f.cz)), j1 = Math.min(f.nz - 2, Math.floor((box.max.z - f.z0) / f.cz)), H = f.heights;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const k = j * f.nx + i, x = f.x0 + i * f.cx, z = f.z0 + j * f.cz;
      if (Math.max(H[k], H[k + 1], H[k + f.nx], H[k + f.nx + 1]) < box.min.y) continue;
      cb(x, H[k], z, x, H[k + f.nx], z + f.cz, x + f.cx, H[k + 1], z);
      cb(x + f.cx, H[k + f.nx + 1], z + f.cz, x + f.cx, H[k + 1], z, x, H[k + f.nx], z + f.cz);
    }
  }
  /** Collect world-space triangles overlapping box into a reused list. Entries: {a,b,c,surface,mover} */
  #gather(box) {
    this.#nTris = 0;
    const push = (surface, mover) => { let t = this.#tris[this.#nTris]; if (!t) t = this.#tris[this.#nTris] = { a: V(), b: V(), c: V() }; t.surface = surface; t.mover = mover; this.#nTris++; return t; };
    this.bvh?.shapecast({ intersectsBounds: (b) => b.intersectsBox(box), intersectsTriangle: (tri, i) => { const t = push(null, null); t.a.copy(tri.a); t.b.copy(tri.b); t.c.copy(tri.c); t.surface = this.#surfaceOf(this.geometry.index.getX(i * 3)); } });
    this.#fieldTris(box, (ax, ay, az, bx, by, bz, cx, cy, cz) => { const t = push(null, null); t.a.set(ax, ay, az); t.b.set(bx, by, bz); t.c.set(cx, cy, cz); t.field = true; t.surface = 'field'; });
    for (const m of this.movers) {
      if (!m.enabled || !m.box.intersectsBox(box)) continue;
      const lb = new THREE.Box3().copy(box).applyMatrix4(m.inverse);
      m.bvh.shapecast({ intersectsBounds: (b) => b.intersectsBox(lb), intersectsTriangle: (tri) => { const t = push(m.surface, m); t.a.copy(tri.a).applyMatrix4(m.matrix); t.b.copy(tri.b).applyMatrix4(m.matrix); t.c.copy(tri.c).applyMatrix4(m.matrix); } });
    }
    return this.#nTris;
  }
  #fieldSurface(p, n) { return this.heightfield.surfaceAt?.(p.x, p.z, n.y) ?? 'grass'; }

  // --- queries
  /** Nearest hit or null: {point, normal, distance, surface, mover, back}. dir must be unit length. */
  raycast(origin, dir, max = 100, { movers = true, ignore = null } = {}) {
    let best = null;
    _ray.origin.copy(origin); _ray.direction.copy(dir);
    const h = this.bvh?.raycastFirst(_ray, THREE.DoubleSide, 0, max);
    if (h) best = { point: h.point.clone(), normal: h.face.normal.clone(), distance: h.distance, surface: this.#surfaceOf(h.face.a), mover: null };
    if (movers) for (const m of this.movers) {
      if (!m.enabled || m === ignore) continue;
      const lr = new THREE.Ray().copy(_ray).applyMatrix4(m.inverse), r = m.bvh.raycastFirst(lr, THREE.DoubleSide, 0, best?.distance ?? max);
      if (r && (!best || r.distance < best.distance)) best = { point: r.point.applyMatrix4(m.matrix), normal: r.face.normal.clone().transformDirection(m.matrix), distance: r.distance, surface: m.surface, mover: m };
    }
    if (this.heightfield) { const t = this.#rayField(origin, dir, best?.distance ?? max); if (t >= 0) { const point = V().copy(origin).addScaledVector(dir, t), normal = this.normalAt(point.x, point.z); best = { point, normal, distance: t, surface: this.#fieldSurface(point, normal), mover: null }; } }
    if (best) { best.back = best.normal.dot(dir) > 0; if (best.back) best.normal.negate(); } // back: hit from inside a solid
    return best;
  }
  #rayField(o, d, max) {
    const f = this.heightfield, at = (t) => o.y + d.y * t - this.heightAt(o.x + d.x * t, o.z + d.z * t);
    if (Math.abs(d.x) + Math.abs(d.z) < 1e-6) { const h = this.heightAt(o.x, o.z), t = (h - o.y) / d.y; return h > -1e8 && t >= 0 && t <= max ? t : -1; }
    let t0 = 0; if (o.y > f.max) { if (d.y >= 0) return -1; t0 = (f.max - o.y) / d.y; }
    let g0 = at(t0); if (g0 < 0) return -1; const st = Math.min(f.cx, f.cz) * 0.5;
    for (let t = t0 + st; t0 < max; t0 = t, t += st) {
      const e = Math.min(t, max), g = at(e);
      if (g < 0) { let a = t0, b = e; for (let i = 0; i < 12; i++) { const m = (a + b) / 2; at(m) < 0 ? (b = m) : (a = m); } return b; }
      if (d.y > 0 && o.y + d.y * e > f.max) return -1;
    }
    return -1;
  }
  /** Swept sphere, same result shape as raycast. `distance` is how far the centre travels. */
  sphereCast(origin, dir, max, radius, { movers = true, ignore = null, walkableOnly = 0 } = {}) {
    _box.setFromPoints([_a.copy(origin), _b.copy(origin).addScaledVector(dir, max)]).expandByScalar(radius);
    const full = this.movers; if (!movers) this.movers = []; const n = this.#gather(_box); this.movers = full;
    let best = max, hit = null;
    for (let i = 0; i < n; i++) {
      const t = this.#tris[i]; if (t.mover && t.mover === ignore) continue;
      const d = sweepTri(origin, dir, best, radius, t.a, t.b, t.c, _p);
      if (d >= 0 && (d < best || !hit)) { if (walkableOnly) { faceNormal(t, _n); if (Math.abs(_n.y) < walkableOnly) continue; } best = d; hit ||= { point: V(), normal: V() }; hit.tri = t; hit.point.copy(_p); }
    }
    if (!hit) return null;
    hit.distance = best; hit.normal.copy(origin).addScaledVector(dir, best).sub(hit.point); hit.face = faceNormal(hit.tri, V());
    if (hit.normal.lengthSq() < 1e-10) hit.normal.copy(hit.face); hit.normal.normalize(); if (hit.face.dot(dir) > 0) hit.face.negate();
    hit.mover = hit.tri.mover; hit.surface = hit.tri.surface === 'field' ? this.#fieldSurface(hit.point, hit.face) : hit.tri.surface; delete hit.tri;
    return hit;
  }
  /** True when nothing solid lies between the points. */
  lineOfSight(a, b, opts) { _d.subVectors(b, a); const l = _d.length(); return l < 1e-4 || !this.raycast(a, _e.copy(_d).divideScalar(l), l - 0.02, opts); }
  /** Ground under a point: {point, normal, surface} or null. */
  groundAt(x, z, fromY = 1000, max = 2000) { return this.raycast(V().set(x, fromY, z), V().set(0, -1, 0), max); }
  /** Does an upright capsule (feet position) overlap anything? */
  overlaps(feet, radius, height, skin = 0) { _p.set(feet.x, feet.y + radius, feet.z); _q.set(feet.x, feet.y + height - radius, feet.z); _box.setFromPoints([_p, _q]).expandByScalar(radius); const n = this.#gather(_box), r = radius - skin; for (let i = 0; i < n; i++) { const t = this.#tris[i]; if (segTri(_p, _q, t.a, t.b, t.c, _a, _b) < r * r) return true; } return false; }
  /** Push a vertical capsule out of the world. seg p..q is modified. Calls onHit(normal, depth, surface, mover). */
  depenetrate(p, q, r, onHit, iterations = 5) {
    _box.setFromPoints([p, q]).expandByScalar(r * 1.5 + 0.02); const n = this.#gather(_box); let any = false;
    // Contacts become planes and are solved together from the starting point, so corners settle instead of ping-ponging.
    const p0 = _p0.copy(p), q0 = _q0.copy(q), planes = [], D = _D.set(0, 0, 0);
    for (let k = 0; k < iterations; k++) {
      let deep = 1e-4, T0 = null; const nx = _c;
      for (let i = 0; i < n; i++) {
        const t = this.#tris[i], d2 = segTri(p, q, t.a, t.b, t.c, _a, _b);
        if (d2 >= r * r) continue; const d = Math.sqrt(d2), depth = r - d;
        if (depth > deep) { deep = depth; T0 = t; if (d > 1e-5) nx.subVectors(_a, _b).divideScalar(d); else { faceNormal(t, nx); if (nx.dot(_d.copy(p).add(q).multiplyScalar(0.5).sub(t.a)) < 0) nx.negate(); } }
      }
      if (!T0) break; any = true;
      _n.copy(nx); const push = onHit(_n, deep, T0) ?? deep, c = _n.dot(D) + push, same = planes.find((l) => l.n.dot(_n) > 0.9995);
      if (same) same.c = Math.max(same.c, c); else planes.push({ n: _n.clone(), c, l: 0 });
      D.set(0, 0, 0); for (const l of planes) l.l = 0;
      for (let it = planes.length > 1 ? 24 : 1; it > 0; it--) for (const l of planes) { const add = Math.max(-l.l, l.c - l.n.dot(D)); l.l += add; D.addScaledVector(l.n, add); }
      p.copy(p0).add(D); q.copy(q0).add(D);
    }
    return any;
  }
  createBody(opts) { const b = new Body(this, opts); this.bodies.push(b); return b; }
  removeBody(b) { this.bodies = this.bodies.filter((x) => x !== b); }
  /** Wireframe for debugging: scene.add(world.debugMesh()) */
  debugMesh(color = 0x44ffaa) { return new THREE.Mesh(this.geometry, new THREE.MeshBasicMaterial({ color, wireframe: true, transparent: true, opacity: 0.35, depthTest: false })); }
  dispose() { this.geometry?.dispose(); for (const m of this.movers) m.geometry.dispose(); this.movers = []; this.bodies = []; this.bvh = null; this.heightfield = null; }
}
function faceNormal(t, out) { return out.subVectors(t.b, t.a).cross(_d.subVectors(t.c, t.a)).normalize(); }

/** Character body. position = feet. Set velocity, call move(dt). */
export class Body {
  position = V(); velocity = V(); grounded = false; groundNormal = new THREE.Vector3(0, 1, 0); surface = 'stone'; mover = null;
  airTime = 0; fallSpeed = 0; smoothY = 0; // add smoothY to the visual's y: hides stair pops
  wallNormal = V(); touchingWall = false;  // last wall contact this move, for climbing and slides
  constructor(world, { radius = 0.35, height = 1.75, step = 0.35, slope = 48, gravity = 22, solid = true, maxFall = 40 } = {}) { Object.assign(this, { world, radius, height, step, gravity, solid, maxFall }); this.minY = Math.cos((slope * Math.PI) / 180); }
  teleport(x, y, z) { this.position.set(x, y, z); this.velocity.set(0, 0, 0); this.smoothY = 0; this.mover = null; this.airTime = 0; this.fallSpeed = 0; this.#ground(this.step + 0.3, 0); return this; }
  jump(speed) { this.velocity.y = speed; this.grounded = false; this.mover = null; this.airTime = Math.max(this.airTime, 0.001); }
  /** Integrate velocity with collision. Returns true when it landed this call (fallSpeed holds the impact speed). */
  move(dt, { gravity = true, snap = true } = {}) {
    if (dt <= 0) return false;
    const pos = this.position, v = this.velocity, wasGrounded = this.grounded, y0 = pos.y;
    this.touchingWall = false;
    if (this.mover?.enabled) { // ride lifts and turning platforms
      _a.copy(pos).applyMatrix4(_m4.copy(this.mover.prev).invert()).applyMatrix4(this.mover.matrix); pos.copy(_a);
    }
    if (gravity && !this.grounded) v.y = Math.max(v.y - this.gravity * dt, -this.maxFall);
    if (this.grounded && v.y < 0) v.y = 0;
    const dist = v.length() * dt, n = Math.min(24, Math.max(1, Math.ceil(dist / (this.radius * 0.6)))), h = dt / n;
    let landed = false;
    for (let i = 0; i < n; i++) {
      pos.x += v.x * h; pos.y += v.y * h; pos.z += v.z * h;
      this.#collide();
      const was = this.grounded; if (snap || !was) this.#ground(was ? this.step + 0.06 : Math.max(0.02, -v.y * h), v.y); else this.grounded = false;
      if (this.grounded && !was && !wasGrounded) { landed = true; this.fallSpeed = -v.y; v.y = 0; }
      if (this.grounded && v.y < 0) v.y = 0;
    }
    if (this.solid) this.#separate();
    if (this.grounded) { this.airTime = 0; const gn = this.groundNormal, pop = pos.y - y0 + ((gn.x * v.x + gn.z * v.z) / gn.y) * dt; if (wasGrounded && Math.abs(pop) > 0.004 && !this.mover) this.smoothY = clamp(this.smoothY - pop, -0.32, 0.32); } else this.airTime += dt;
    this.smoothY = damp(this.smoothY, 0, 20, dt);
    return landed;
  }
  #collide() {
    const { position: pos, velocity: v, radius: r } = this;
    const lift = this.grounded ? this.step : Math.min(this.step, 0.12); // in the air the feet are nearly full size
    _p.set(pos.x, pos.y + lift + r, pos.z); _q.set(pos.x, Math.max(pos.y + this.height - r, pos.y + lift + r + 0.01), pos.z);
    const sx = _p.x, sy = _p.y, sz = _p.z;
    this.world.depenetrate(_p, _q, r, (nrm, depth, tri) => {
      // Grounded bodies get height only from the ground probe, so anything the raised capsule touches is an obstacle.
      if (nrm.y > this.minY && (!this.grounded || Math.hypot(nrm.x, nrm.z) < 0.05)) { if (v.y < 0) v.y = 0; return depth; } // soft landing on something walkable: the probe settles it
      if (nrm.y > -0.3) { // wall or steep slope: slide sideways, never climb it
        const hl = Math.hypot(nrm.x, nrm.z);
        if (hl > 0.05 && (this.grounded || nrm.y > 0)) { const k = depth / hl; nrm.set(nrm.x / hl, 0, nrm.z / hl); depth = Math.min(k, depth * 2.5); }
        this.touchingWall = true; this.wallNormal.copy(nrm); this.wallSurface = tri.surface;
      } else if (this.grounded) { const hl = Math.hypot(nrm.x, nrm.z); if (hl > 0.15) nrm.set(nrm.x / hl, 0, nrm.z / hl); }
      const vn = v.dot(nrm); if (vn < 0) v.addScaledVector(nrm, -vn);
      return depth + 1e-4;
    });
    pos.x += _p.x - sx; pos.y += _p.y - sy; pos.z += _p.z - sz;
  }
  #ground(reach, vy) {
    const pos = this.position, w = this.world, pr = Math.min(this.radius * 0.72, 0.28), step = this.grounded ? this.step : Math.min(this.step, 0.2), top = step + pr;
    if (vy > 0.01) { this.grounded = false; this.mover = null; return; }
    const o = V().set(pos.x, pos.y + top, pos.z), down = V().set(0, -1, 0);
    const hit = w.sphereCast(o, down, step + reach, pr);
    if (!hit) { this.grounded = false; this.mover = null; return; }
    let y = o.y - hit.distance - pr, nrm = hit.face, ok = hit.face.y >= this.minY, surface = hit.surface, mover = hit.mover;
    const ray = w.raycast(o, down, top + reach + pr); // exact height under the centre on slopes and flats
    if (ray && ray.normal.y >= this.minY && ray.point.y <= y + 0.02 && ray.point.y >= y - (pr / Math.max(ray.normal.y, 0.2) - pr) - 0.015) { y = ray.point.y; nrm = ray.normal; ok = true; surface = ray.surface; mover = ray.mover; } else if (!ok || hit.normal.y < hit.face.y - 0.05) { // touching an edge: is there a walkable top just beyond it?
      const dx = hit.point.x - pos.x, dz = hit.point.z - pos.z, l = Math.hypot(dx, dz) || 1;
      const edge = w.raycast(V().set(hit.point.x + (dx / l) * 0.02, hit.point.y + 0.05, hit.point.z + (dz / l) * 0.02), down, 0.12);
      if (edge && edge.normal.y >= this.minY) { nrm = edge.normal; ok = true; surface = edge.surface; } else ok = hit.normal.y >= this.minY && !!ray && ray.normal.y >= this.minY;
    }
    if (!ok) { // too steep: slide down it
      this.grounded = false; this.mover = null; if (y > pos.y) { const v = this.velocity; pos.y = Math.max(pos.y, y - 0.05); const vn = v.dot(hit.normal); if (vn < 0) v.addScaledVector(hit.normal, -vn); pos.addScaledVector(_n.set(hit.normal.x, 0, hit.normal.z), 0.02); }
      return;
    }
    if (y > pos.y && y - pos.y > 0.02 && w.overlaps(_e.set(pos.x, y + this.step, pos.z), this.radius * 0.9, this.height - this.step, 0.03)) { this.grounded = false; return; } // no headroom to step up
    pos.y = y; this.grounded = true; this.groundNormal.copy(nrm); this.surface = surface; this.mover = mover;
  }
  #separate() {
    const p = this.position;
    for (const b of this.world.bodies) {
      if (b === this || !b.solid || Math.abs(b.position.y - p.y) > (b.height + this.height) * 0.45) continue;
      const dx = p.x - b.position.x, dz = p.z - b.position.z, r = this.radius + b.radius, d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue; const d = Math.sqrt(d2) || 1e-3, share = (b.mass ?? 1) / ((b.mass ?? 1) + (this.mass ?? 1));
      const push = (r - d) * share; p.x += (d2 ? dx / d : 1) * push; p.z += (d2 ? dz / d : 0) * push; this.#collide();
    }
  }
}

/** Ready-made humanoid movement: acceleration, coyote time, jump buffering, variable jump height, slope speed. */
export class CharacterMotor {
  constructor(body, { accel = 60, decel = 70, airAccel = 18, turn = 14, jumpSpeed = 7.4, coyote = 0.11 } = {}) { Object.assign(this, { body, accel, decel, airAccel, turn, jumpSpeed, coyote }); this.yaw = 0; this.impulse = V(); this.speed = 0; this.canJump = true; }
  /** wish: world-space desired velocity (x,z in m/s). jump: true when a buffered jump should fire. Returns {jumped, landed} */
  update(dt, wish, { jump = false, holdJump = true, face = null, gravity = true } = {}) {
    const b = this.body, v = b.velocity; let jumped = false;
    if (b.grounded) this.canJump = true;
    if (jump && this.canJump && (b.grounded || b.airTime < this.coyote)) { b.jump(this.jumpSpeed); jumped = true; this.canJump = false; this.cut = false; }
    if (!b.grounded && !holdJump && v.y > 2 && !this.cut) { v.y *= 0.55; this.cut = true; }
    const want = Math.hypot(wish.x, wish.z), a = (b.grounded ? (want > 0.05 ? this.accel : this.decel) : this.airAccel) * dt;
    const dx = wish.x - v.x, dz = wish.z - v.z, l = Math.hypot(dx, dz), k = l > a ? a / l : 1;
    v.x += dx * k; v.z += dz * k;
    const im = this.impulse; v.x += im.x; v.z += im.z; if (im.y) { b.jump(im.y); } im.set(0, 0, 0);
    const landed = b.move(dt, { gravity });
    this.speed = Math.hypot(v.x, v.z);
    const tgt = face ?? (want > 0.05 ? Math.atan2(wish.x, wish.z) : null);
    if (tgt !== null) { let d = tgt - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this.turnRate = d * (1 - Math.exp(-this.turn * dt)); this.yaw += this.turnRate; }
    return { jumped, landed };
  }
}
/** Camera-relative stick to world direction: out.x/out.z, length = stick deflection. yaw = camera yaw. */
export function moveToWorld(move, yaw, out = V()) { const s = Math.sin(yaw), c = Math.cos(yaw); return out.set(move.x * c - move.y * s, 0, -move.x * s - move.y * c); }
