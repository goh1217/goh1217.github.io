// What happens after the clip has been applied: soles and fallen bodies are kept out of the floor, and cloth, cords, chains and tails lag behind the body.
// CharacterAnimator calls before() ahead of the mixer and after(dt) behind it. Everything is undone in before(), so clips always start from clean bones.
import * as THREE from 'three';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), a = V(), b = V(), c = V(), ax = V(), q = new THREE.Quaternion(), qp = new THREE.Quaternion(), qi = new THREE.Quaternion(), clampLen = (v, m) => { const l = v.length(); if (l > m) v.multiplyScalar(m / l); return v; };
/** Rotate a bone by angle about a world-space axis. */
function turn(bone, axis, angle) { if (Math.abs(angle) < 1e-5) return; bone.parent.getWorldQuaternion(qp); q.setFromAxisAngle(axis, angle); qi.copy(qp).invert(); bone.quaternion.premultiply(qp).premultiply(q).premultiply(qi); bone.updateMatrixWorld(true); }
/**
 * spec: { chains: [{bones:[...], len, k spring, d drag, max bend 0..1, guard:'back'|'front'|null}], feet: [{bone, toe:[x,y,z], ball, heel} in bone space], body: [{bone, p, r}] }
 * Points and radii are in rest metres; `scale` turns them into world size.
 */
export const secondary = (spec) => (anim) => {
  const B = anim.bones, saved = [], keep = (o, pos) => saved.push([o, o.quaternion.clone(), pos ? o.position.clone() : null]); const S = (spec.chains || []).map((s) => ({ hem: 0.03, ...s, list: s.bones.map((n) => B[n]).filter(Boolean), tip: V(0, s.last, 0), s: V(), v: V(), live: false })).filter((s) => s.list.length); let was = null;
  return {
    before() { for (let i = saved.length - 1; i >= 0; i--) { const [o, r, p] = saved[i]; o.quaternion.copy(r); if (p) o.position.copy(p); } saved.length = 0; },
    after(dt) {
      const root = anim.root; root.updateWorldMatrix(true, true); const floor = root.getWorldPosition(c).y, fy = floor, k = spec.scale * (root.matrixWorld.getMaxScaleOnAxis() || 1), hips = B.hips, at = (bone, p, out) => out.set(...p).applyMatrix4(bone.matrixWorld);
      let low = 0; for (const p of spec.body || []) low = Math.min(low, at(B[p.bone], p.p, a).y - p.r * k - fy); if (low < -1e-4) { keep(hips, true); hips.position.y -= low / k; hips.updateMatrixWorld(true); }
      for (const f of spec.feet || []) { const o = B[f.bone]; keep(o, true); for (let n = 0; n < 3; n++) { let best = null, worst = -0.004; o.getWorldPosition(b); for (const p of f.points) { const y = at(o, p, a).y - fy; if (y < worst) { worst = y; best = p; } } if (!best) break; at(o, best, a).sub(b); const flat = Math.hypot(a.x, a.z); if (flat < 0.02) break; ax.set(-a.z, 0, a.x).normalize(); turn(o, ax, Math.min((-worst / flat) * 1.05, 0.5)); } let w = 0; for (const p of f.points) w = Math.min(w, at(o, p, a).y - fy); if (w < -0.006) { o.getWorldPosition(b); b.y -= w; o.parent.worldToLocal(b); o.position.copy(b); o.updateMatrixWorld(true); } } // a low ankle: the boot slides up the greave
      if (!S.length) return; const p = root.getWorldPosition(ax.clone()), jump = !was || was.distanceToSquared(p) > 2.25; was = p.clone(); root.getWorldQuaternion(qi); const fwd = V(0, 0, 1).applyQuaternion(qi);
      for (const s of S) {
        const top = s.list[0], end = s.list.at(-1), L = s.len * k, want = a.copy(s.tip).applyMatrix4(end.matrixWorld); want.y = Math.max(want.y, fy + s.hem * k); if (jump || !s.live || dt <= 0) { if (jump || !s.live) { s.s.copy(want); s.v.set(0, 0, 0); s.live = true; } }
        let left = Math.min(dt, 0.1); while (left > 1e-5) { const h = Math.min(left, 1 / 90); left -= h; b.copy(want).sub(s.s).multiplyScalar(s.k).addScaledVector(s.v, -s.d); s.v.addScaledVector(b, h); s.s.addScaledVector(s.v, h); }
        const off = b.copy(s.s).sub(want); clampLen(off, L * s.max); if (s.guard) { const f = off.dot(fwd) * (s.guard === 'back' ? 1 : -1); if (f > 0) off.addScaledVector(fwd, -f * (s.guard === 'back' ? 1 : -1)); } s.s.copy(want).add(off); if (s.s.y < fy + s.hem * k) { s.s.y = fy + s.hem * k; s.v.y = Math.max(s.v.y, 0); }
        const goal = s.s.clone(), n = s.list.length; for (let i = 0; i < n * 2; i++) { const o = s.list[i % n]; if (i < n) keep(o); else if (i === n && V().copy(s.tip).applyMatrix4(end.matrixWorld).distanceToSquared(goal) < 4e-4) break; o.getWorldPosition(b); const now = V().copy(s.tip).applyMatrix4(end.matrixWorld).sub(b).normalize(), to = goal.clone().sub(b).normalize(), axis = V().crossVectors(now, to), sn = axis.length(); if (sn < 1e-5) continue; turn(o, axis.multiplyScalar(1 / sn), Math.atan2(sn, now.dot(to)) * (i % n === n - 1 ? 1 : 1 / (n - (i % n) + 0.4))); }
      }
    },
  };
};
const local = (rig, bone, p) => V(...p).applyMatrix4(rig.M[bone].clone().invert()).toArray();
/** Settings for a person-shaped rig. o: scale, chains to simulate {cloak, robe, cord}, girth m for the body, foot reach */
export function humanMotion(rig, { scale = 1, m = 1, toe = 0.165, heel = -0.085, tip = 0.03, cloak = null, robe = null, cords = null, head = 0.11 } = {}) {
  const chains = [], add = (names, o) => { if (names.every((n) => rig.M[n])) chains.push({ bones: names, len: names.reduce((s, n) => s + rig.len(n), 0), last: rig.len(names.at(-1)), ...o }); };
  if (cloak) for (const s of 'CLR') add([1, 2, 3].map((i) => `cloak_${s}${i}`), { k: 70, d: 6.5, max: 0.4, guard: 'back', hem: 0.25, ...cloak }); if (robe) for (const s of 'FBLR') add([1, 2].map((i) => `robe_${s}${i}`), { k: 110, d: 8, max: 0.22, hem: 0.12, guard: s === 'F' ? 'front' : s === 'B' ? 'back' : null, ...robe }); if (cords) for (const s of 'ABD') add([1, 2, 3].map((i) => `cord_${s}${i}`), { k: 45, d: 3.2, max: 0.55, guard: null, ...cords });
  const feet = [], body = []; for (const S of ['L', 'R']) { const f = 'foot' + S, h = rig.head[f]; feet.push({ bone: f, points: [[h.x, tip, toe], [h.x, 0.002, lerp(heel, toe, 0.68)], [h.x, 0.002, heel]].map((p) => local(rig, f, p)) }); const mid = (n, t, r) => body.push({ bone: n + S, p: [0, rig.len(n + S) * t, 0], r: r * m }); mid('thigh', 0.45, 0.085); mid('shin', 0, 0.075); mid('shin', 0.5, 0.06); mid('upperarm', 0, 0.085); mid('forearm', 0, 0.055); mid('hand', 0, 0.035); mid('hand', 0.45, 0.035); }
  body.push({ bone: 'hips', p: [0, 0, 0], r: 0.12 * m }, { bone: 'chest', p: [0, 0.1, 0], r: 0.15 * m }, { bone: 'head', p: [0, rig.len('head') * 0.5, 0.01], r: head }); return secondary({ scale, chains, feet, body });
}
const lerp = (x, y, t) => x + (y - x) * t;
