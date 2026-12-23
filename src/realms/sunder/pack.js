// The storm hounds you see: a small pool of skinned stormlings lent to the nearest foes. Everyone further off, or everyone if the
// character will not load, stays with the simple instanced creature in view.js.
import * as THREE from 'three';
import { loadCharacter, characterAssets, clamp } from '../../engine/index.js';
import { MOVES } from './foes.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), BLUE = new THREE.Color(0x3aa8ff), RED = new THREE.Color(0xff3a1c), PALE = new THREE.Color(0xcfe0ff);
export const packAssets = characterAssets('stormling').slice(0, 1).map((url) => ({ url, optional: true }));
const SIZE = { low: 5, medium: 7, high: 9, ultra: 10 }, AIR = { brute: 0.74 };

export class Pack {
  static async create(view) { const p = new Pack(); Object.assign(p, { view, g: view.g, slots: [], frustum: new THREE.Frustum(), vp: new THREE.Matrix4(), ball: new THREE.Sphere(V(), 1.6) }); try { const n = SIZE[view.ctx.quality.tier] ?? 7; for (let i = 0; i < n; i++) p.slots.push(p.slot(await loadCharacter(view.ctx, 'stormling'))); } catch (e) { console.warn('[sunder] stormling did not load, using the simple one', e?.message); for (const s of p.slots) s.a.dispose(); p.slots = []; } return p; }
  slot(a) { a.uniqueMaterials(); const mats = {}, meshes = []; a.model.traverse((o) => { if (!o.isMesh) return; meshes.push(o); for (const m of [o.material].flat()) mats[m.name] = m; }); for (const k of ['hide', 'slate']) if (mats[k]) { const m = mats[k]; m.emissiveMap = m.map; m.emissive.set(0x5f7ba8); m.emissiveIntensity = 0.42; } this.view.scene.add(a.root); a.root.position.y = -60; const s = { a, mats, meshes, foe: null, dead: 0, stride: a.strideScale, warm: 2, tail: 0, hit: 0, clip: '' }; a.play('idle', { fade: 0 }); a.update(0.01); return s; }
  has(f) { return f.slot?.foe === f; }
  drop(s) { if (s.foe) s.foe.slot = null; s.foe = null; s.dead = 0; s.a.root.visible = false; }
  lend(s, f) { this.drop(s); s.foe = f; f.slot = s; s.st = ''; s.tail = s.hit = 0; s.clip = ''; s.a.strideScale = s.stride * f.d.scale; s.a.phase = Math.random(); s.yaw = f.actor.yaw; }
  update(dt) {
    if (!this.slots.length) return; const { g } = this, cam = this.view.ctx.camera, c = cam.position, far = (f) => f.body.position.distanceTo(c);
    for (const s of this.slots) if (s.foe && !s.dead && s.foe.gone && s.foe.st !== 'dead') this.drop(s);
    const want = g.foes.filter((f) => !this.has(f) && f.st !== 'dead' && far(f) < 48).sort((a, b) => far(a) - far(b)); for (const f of want) { let s = this.slots.find((q) => !q.foe); if (!s) { s = this.slots.filter((q) => !q.dead).sort((a, b) => far(b.foe) - far(a.foe))[0]; if (!s || far(s.foe) < far(f) + 5) break; } this.lend(s, f); }
    cam.updateMatrixWorld(); this.frustum.setFromProjectionMatrix(this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    for (const s of this.slots) { if (s.warm > 0) { s.warm--; s.a.root.visible = true; if (!s.foe) continue; } if (!s.foe) { s.a.root.visible = false; continue; } this.pose(s, dt); }
  }
  pose(s, dt) {
    const f = s.foe, { a } = s, r = a.root, st = f.st; const p = f.body.position; if (st === 'dead' && !s.dead) { s.dead = 0.001; a.play('death', { fade: 0.08, speed: 1.15, force: true }); } if (s.dead) { s.dead += dt; if (s.dead > 1.9) return this.drop(s); }
    const k = f.d.scale * (0.3 + 0.7 * f.rise); r.scale.setScalar(k); r.position.set(p.x, p.y + (f.body.smoothY || 0) - Math.max(0, s.dead - 1.2) * 1.1 * k, p.z); r.rotation.y = f.actor.yaw; this.ball.center.copy(r.position).y += 0.6 * k; this.ball.radius = 1.5 * k; const d = r.position.distanceTo(this.view.ctx.camera.position); r.visible = d < 4 || this.frustum.intersectsSphere(this.ball); const sh = d < 17; for (const m of s.meshes) if (m.material.name !== 'glow') m.castShadow = sh;
    if (!s.dead) this.act(s, f, dt); if (r.visible || s.dead) a.update(dt); // unseen ones cost nothing
    const raid = f.goal && !f.angry ? 1 : 0, live = s.dead ? Math.max(0, 1 - s.dead * 1.4) : 1, gl = s.mats.glow; if (gl) { gl.emissive.copy(BLUE).lerp(RED, raid); gl.emissiveIntensity = (3.6 + f.glow * 9 + f.flash * 6) * live; } for (const n of ['hide', 'slate']) { const m = s.mats[n]; if (m) { m.emissive.set(0x5f7ba8).lerp(PALE, f.flash); m.emissiveIntensity = (0.42 + f.flash * 0.9) * (0.35 + 0.65 * live); } }
  }
  /** The rules own time; the clip is scrubbed so its hit frame is the frame that hurts. */
  scrub(s, clip, t, fresh) { const e = s.a.play(clip, { speed: 0, fade: 0.09, loop: false, force: fresh }); if (e) { e.speed = 0; e.time = clamp(t, 0, s.a.duration(clip) - 0.002); } }
  act(s, f, dt) {
    const { a } = s, st = f.st, fresh = st !== s.st, was = s.st; s.st = st; const M = MOVES[f.kind === 'spitter' ? 'spit' : f.move || 'pounce']; if (f.flash > s.lastFlash + 0.3) s.hit = 0.3; s.lastFlash = f.flash; s.hit -= dt;
    if (st === 'wind') return this.scrub(s, M.clip, M.hit[0] * clamp(f.t / f.w), fresh);
    if (st === 'strike') return this.scrub(s, M.clip, M.hit[0] + f.t);
    if (st === 'leap') return this.scrub(s, M.clip, M.hit[0] + (M.hit[1] - M.hit[0]) * clamp(f.t / (AIR[f.kind] || 0.52)));
    if (st === 'land') return this.scrub(s, M.clip, M.hit[1] + f.t);
    if (st === 'hurt') { if (fresh) a.play('stagger', { fade: 0.07, force: true, speed: 1.3 }); return; }
    if (was === 'wind' && f.kind === 'spitter') { s.tail = 0.5; const e = a.play('roar', { fade: 0.05 }); if (e) e.speed = 1; } if ((s.tail -= dt) > 0) return;
    if (s.hit > 0) { a.play('hit', { fade: 0.05 }); return; } if (f.air && f.body.airTime > 0.15) { a.play('fall', { fade: 0.12 }); return; }
    const v = f.body.velocity, c = Math.cos(f.actor.yaw), q = Math.sin(f.actor.yaw), z = 1 / f.d.scale; a.locomotion({ x: (v.x * c - v.z * q), z: (v.x * q + v.z * c) }, { walk: 1.1 / z, run: 4.4 / z, sprint: 7 / z });
  }
  get drawn() { return this.slots.filter((s) => s.a.root.visible).length; }
  dispose() { for (const s of this.slots) { for (const k in s.mats) s.mats[k].dispose(); s.a.dispose(); } }
}
