// The shared humanoid skeleton in JS: same names, rest pose and axes as art/scripts/characters/rig.py, so anims.glb plays on it unchanged.
// Game space, metres, facing +Z, character's left = +X. Bone +Y runs along the bone, +Z is the front; weapon sockets: +Y blade, +Z cutting edge.
import * as THREE from 'three';
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const HUMAN = { hips: 0.95, spine: 1.06, chest: 1.22, neck: 1.465, head: 1.565, top: 1.8, sh: 0.172, shy: 1.452, ua: 0.285, fa: 0.262, hand: 0.18, hipx: 0.092, hipy: 0.925, knee: 0.495, ankle: 0.085, foot: 0.19, arm: 52 };
export const CALLER = { hips: 1.27, spine: 1.38, chest: 1.55, neck: 1.86, head: 1.98, top: 2.26, sh: 0.185, shy: 1.83, ua: 0.47, fa: 0.5, hand: 0.3, hipx: 0.085, hipy: 1.24, knee: 0.66, ankle: 0.1, foot: 0.24, arm: 62 };
export const basis = (y, z) => { const Y = y.clone().normalize(), X = Y.clone().cross(z).normalize(); return new THREE.Matrix4().makeBasis(X, Y, X.clone().cross(Y)); };

export class Rig {
  names = []; parent = {}; head = {}; tail = {}; M = {};
  bone(n, par, h, t, z = V(0, 0, 1)) { this.names.push(n); this.parent[n] = par; this.head[n] = h.clone(); this.tail[n] = t.clone(); this.M[n] = basis(t.clone().sub(h), z).setPosition(h); return this; }
  chain(name, par, pts, z = V(0, 0, 1)) { for (let i = 0; i < pts.length - 1; i++) this.bone(name + (i + 1), i ? name + i : par, pts[i], pts[i + 1], z); }
  len(n) { return this.head[n].distanceTo(this.tail[n]); }
  /** scale: size of the finished character. Sockets are counter-scaled, so whatever hangs from weaponR/weaponL is in plain metres. */
  build(scale = 1, sockets = ['weaponR', 'weaponL']) {
    const root = new THREE.Group(); root.name = 'rig'; root.scale.setScalar(scale); const bones = {}, one = V(1, 1, 1);
    for (const n of this.names) { const b = (bones[n] = new THREE.Bone()); b.name = n; const p = this.parent[n], m = p ? this.M[p].clone().invert().multiply(this.M[n]) : this.M[n].clone(); m.decompose(b.position, b.quaternion, b.scale); b.scale.copy(one); (p ? bones[p] : root).add(b); }
    root.updateMatrixWorld(true); const list = this.names.map((n) => bones[n]), skeleton = new THREE.Skeleton(list); for (const s of sockets) bones[s]?.scale.setScalar(1 / scale); return { root, bones, skeleton };
  }
}
export function humanoid(p = HUMAN, kind = 'human') {
  const r = new Rig(), k = p.top / 1.8, D = Math.PI / 180;
  r.bone('root', null, V(), V(0, 0.12, 0)).bone('hips', 'root', V(0, p.hips, 0), V(0, p.spine, 0.002)).bone('spine', 'hips', V(0, p.spine, 0.002), V(0, p.chest, 0.004)).bone('chest', 'spine', V(0, p.chest, 0.004), V(0, p.neck, -0.022));
  r.bone('neck', 'chest', V(0, p.neck, -0.022), V(0, p.head, 0.004)).bone('head', 'neck', V(0, p.head, 0.004), V(0, p.top, 0.004));
  for (const [S, x] of [['L', 1], ['R', -1]]) {
    const sh = V(x * p.sh, p.shy, -0.012), u = V(x * Math.cos(p.arm * D), -Math.sin(p.arm * D), 0), el = sh.clone().addScaledVector(u, p.ua), f = u.clone().add(V(0, 0, 0.13)).normalize(), wr = el.clone().addScaledVector(f, p.fa), h = f.clone().add(V(-x * 0.1, -0.05, 0.02)).normalize();
    r.bone('shoulder' + S, 'chest', V(x * 0.022, p.shy - 0.022, 0), sh).bone('upperarm' + S, 'shoulder' + S, sh, el).bone('forearm' + S, 'upperarm' + S, el, wr).bone('hand' + S, 'forearm' + S, wr, wr.clone().addScaledVector(h, p.hand));
    const hz = V().setFromMatrixColumn(r.M['hand' + S], 2), palm = h.clone().cross(hz).multiplyScalar(x).normalize(), g = wr.clone().addScaledVector(h, (0.088 * p.hand) / 0.18).addScaledVector(palm, (0.034 * p.hand) / 0.18), bl = hz.clone().addScaledVector(h, 0.3).normalize();
    r.bone('weapon' + S, 'hand' + S, g, g.clone().addScaledVector(bl, 0.15), h);
    const hj = V(x * p.hipx, p.hipy, 0), kn = V(x * (p.hipx + 0.008), p.knee, 0.016 * k), an = V(x * (p.hipx + 0.01), p.ankle, -0.022 * k), toe = an.clone().add(V(x * 0.018, -p.ankle + 0.018, p.foot));
    r.bone('thigh' + S, 'hips', hj, kn).bone('shin' + S, 'thigh' + S, kn, an).bone('foot' + S, 'shin' + S, an, toe, V(0, 1, 0));
  }
  if (kind === 'human') {
    for (const [S, x] of [['C', 0], ['L', 0.185], ['R', -0.185]]) r.chain('cloak_' + S, 'chest', [V(x, 1.41, -0.135 + (x ? 0.02 : 0)), V(x * 1.15, 1.06, -0.175), V(x * 1.25, 0.72, -0.205), V(x * 1.35, 0.36, -0.235)]);
    for (const [S, dx, dz] of [['F', 0, 1], ['B', 0, -1], ['L', 1, 0], ['R', -1, 0]]) { const R = dz ? [0.125, 0.165, 0.2] : [0.165, 0.195, 0.225]; r.chain('robe_' + S, 'hips', [0.99, 0.74, 0.48].map((y, i) => V(dx * R[i], y, dz * R[i]))); }
    r.bone('lantern', 'hips', V(-0.205, 0.965, 0.055), V(-0.215, 0.72, 0.06));
  } else for (const [S, par, x, y, z] of [['A', 'head', 0.03, 1.92, 0.1], ['B', 'chest', -0.1, 1.72, 0.12], ['D', 'hips', 0.09, 1.3, -0.13]]) r.chain('cord_' + S, par, [0, 1, 2, 3].map((i) => V(x, y - 0.24 * i, z + (i ? 0.02 : 0))));
  return r;
}
