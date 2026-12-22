// Player cameras. yaw 0 looks down -Z; +look.dx turns right. Both are collision-aware and shake-friendly.
import * as THREE from 'three';
import { clamp, damp, dampAngle, wrapAngle, lerp, noise1 } from './util.js';
const V = () => new THREE.Vector3(); const _d = V(), _r = V(), _o = V(), _w = V();
/** Unit forward for a yaw/pitch (pitch up is positive). */
export const forwardFrom = (yaw, pitch = 0, out = V()) => out.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));

export class ThirdPersonCamera {
  yaw = 0; pitch = -0.18; kickFov = 0; idle = 0; pivot = V(); lockBlend = 0; aim = 0;
  /** opts: distance, height (pivot above feet), shoulder (metres right), fov, radius, minPitch, maxPitch, recenter (seconds of no look input before easing behind the run direction, 0 = off) */
  constructor(ctx, world, opts = {}) { Object.assign(this, { distance: 4.4, height: 1.55, shoulder: 0.32, fov: 58, radius: 0.24, minPitch: -1.15, maxPitch: 0.75, recenter: 1.6, lag: 16, ...opts }); this.ctx = ctx; this.camera = ctx.camera; this.world = world; this.dist = this.distance; this.first = true; this.curFov = this.fov; }
  kick(deg) { this.kickFov += deg; }
  /** Put the camera straight behind a facing yaw (character convention: +Z = yaw 0). */
  snapBehind(charYaw, pitch = -0.18) { this.yaw = wrapAngle(charYaw + Math.PI); this.pitch = pitch; this.first = true; }
  /** target = feet position. opts: velocity (Vector3), lockTarget (Vector3 or null), speedFov (degrees at full sprint), smoothY */
  update(dt, target, { velocity = null, lockTarget = null, speedFov = 0, smoothY = 0 } = {}) {
    const { input } = this.ctx, look = input.look, cam = this.camera;
    const px = target.x, py = target.y + smoothY + this.height, pz = target.z;
    if (this.first || this.pivot.distanceToSquared(_o.set(px, py, pz)) > 64) { this.pivot.set(px, py, pz); this.first = false; this.dist = this.distance; }
    this.pivot.x = damp(this.pivot.x, px, this.lag, dt); this.pivot.z = damp(this.pivot.z, pz, this.lag, dt); this.pivot.y = damp(this.pivot.y, py, 10, dt);
    const looking = Math.abs(look.dx) + Math.abs(look.dy) > 1e-4; this.idle = looking ? 0 : this.idle + dt;
    this.lockBlend = damp(this.lockBlend, lockTarget ? 1 : 0, 9, dt);
    if (lockTarget) { // frame player and foe: look at a point between them, lift with proximity
      const dx = lockTarget.x - this.pivot.x, dz = lockTarget.z - this.pivot.z, d = Math.hypot(dx, dz);
      if (d > 0.3) this.yaw = dampAngle(this.yaw, Math.atan2(-dx, -dz), 9, dt);
      const rise = Math.atan2(lockTarget.y - this.pivot.y, Math.max(d, 1.5)); this.pitch = damp(this.pitch, clamp(rise * 0.55 - 0.2 - 0.14 * clamp(1 - d / 5), this.minPitch, 0.5), 6, dt);
    } else {
      this.yaw -= look.dx; this.pitch = clamp(this.pitch - look.dy, this.minPitch, this.maxPitch);
      const sp = velocity ? Math.hypot(velocity.x, velocity.z) : 0;
      if (this.recenter && input.device !== 'kbm' && this.idle > this.recenter && sp > 2) { const a = wrapAngle(Math.atan2(-velocity.x, -velocity.z) - this.yaw); if (Math.abs(a) < 2.4) this.yaw += a * (1 - Math.exp(-1.1 * dt)) * clamp((this.idle - this.recenter) * 2); this.pitch = damp(this.pitch, -0.2, 0.8, dt); }
    }
    this.yaw = wrapAngle(this.yaw);
    const fwd = forwardFrom(this.yaw, this.pitch, _d), right = _r.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    // the shoulder point is swept too, so hugging a wall never puts the lens inside it
    const shoulder = this.shoulder * (1 - this.lockBlend * 0.4); let sh = shoulder; const so = this.world?.sphereCast(this.pivot, _w.copy(right).multiplyScalar(Math.sign(shoulder) || 1), Math.abs(shoulder) + 0.05, this.radius * 0.8); if (so) sh = Math.sign(shoulder) * Math.max(0, so.distance - 0.05);
    this.sh = damp(this.sh ?? sh, sh, 14, dt); const from = _o.copy(this.pivot).addScaledVector(right, this.sh);
    const wantBase = this.distance * lerp(1, 0.72, this.aim) * lerp(1, 1.1, this.lockBlend) * (this.pitch > 0 ? 1 - this.pitch * 0.55 : 1);
    const back = _w.copy(fwd).negate(), hit = this.world?.sphereCast(from, back, wantBase, this.radius); const want = hit ? Math.max(0.12, hit.distance - 0.04) : wantBase;
    this.hold = want < this.dist - 0.02 ? 0.18 : Math.max(0, (this.hold || 0) - dt); // pull in fast, wait, then ease out
    if (want < this.dist) this.dist = damp(this.dist, want, 45, dt); else if (!this.hold) this.dist = damp(this.dist, want, 4.5, dt); if (hit) this.dist = Math.min(this.dist, want + 0.12);
    cam.position.copy(from).addScaledVector(back, this.dist); cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    this.#fov(dt, speedFov * (velocity ? clamp((Math.hypot(velocity.x, velocity.z) - 3) / 4) : 0) - this.aim * 10);
    this.near = this.dist; // fade the hero when < ~0.9
    return this;
  }
  #fov(dt, add) { this.kickFov = damp(this.kickFov, 0, 7, dt); this.curFov = damp(this.curFov, this.fov + (this.ctx.settings?.fov || 0) + add, 6, dt); const f = this.curFov + this.kickFov; if (Math.abs(this.camera.fov - f) > 0.01) { this.camera.fov = f; this.camera.updateProjectionMatrix(); } }
}

export class FirstPersonCamera {
  yaw = 0; pitch = 0; leanT = 0; lean = 0; dip = 0; dipV = 0; phase = 0; eye = 0; kickFov = 0; roll = 0;
  sway = { x: 0, y: 0 };  // use to lag a held lantern or weapon
  onStep = null;          // (foot 0|1, speed) called on each footfall
  /** opts: height (standing eye), crouchHeight, fov, stride (metres per step), bob (0..1), leanAngle, leanOffset */
  constructor(ctx, world, opts = {}) { Object.assign(this, { height: 1.62, crouchHeight: 0.95, fov: 66, stride: 0.82, bob: 1, leanAngle: 0.2, leanOffset: 0.38, radius: 0.16, ...opts }); this.ctx = ctx; this.camera = ctx.camera; this.world = world; this.eye = this.height; this.curFov = this.fov; this.bobW = 0; }
  kick(deg) { this.kickFov += deg; }
  land(speed) { this.dipV -= clamp(speed * 0.16, 0, 1.6); }
  /** feet = body.position. opts: speed (horizontal m/s), grounded, crouch bool, lean -1..1, smoothY, fovAdd */
  update(dt, feet, { speed = 0, grounded = true, crouch = false, lean = 0, smoothY = 0, fovAdd = 0 } = {}) {
    const { input, settings } = this.ctx, look = input.look, calm = settings?.reducedMotion ? 0.25 : 1;
    this.yaw = wrapAngle(this.yaw - look.dx); this.pitch = clamp(this.pitch - look.dy, -1.48, 1.48);
    this.sway.x = damp(this.sway.x + look.dx * 0.6, 0, 9, dt); this.sway.y = damp(this.sway.y + look.dy * 0.6, 0, 9, dt);
    this.eye = damp(this.eye, crouch ? this.crouchHeight : this.height, 11, dt);
    // footsteps drive the bob, so sound and picture always agree
    const moving = grounded && speed > 0.25; this.bobW = damp(this.bobW, moving ? clamp(speed / 3, 0.35, 1.25) : 0, 8, dt);
    if (moving) { const p0 = this.phase; this.phase += (speed * dt) / (this.stride * (0.75 + 0.25 * clamp(speed / 3, 0.6, 2))); if (Math.floor(this.phase) !== Math.floor(p0)) this.onStep?.(Math.floor(this.phase) & 1, speed); }
    const s = this.phase * Math.PI, b = this.bobW * this.bob * calm, bobY = (Math.abs(Math.sin(s)) - 0.6) * 0.036 * b, bobX = Math.cos(s) * 0.022 * b;
    this.dipV += (-this.dip * 190 - this.dipV * 17) * dt; this.dip = clamp(this.dip + this.dipV * dt, -0.35, 0.1);
    const t = this.ctx.time?.now ?? 0, breathe = Math.sin(t * 1.35) * 0.0045 * calm;
    const right = _r.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); const base = _o.set(feet.x, feet.y + smoothY + this.eye, feet.z);
    let L = lean; if (lean && this.world) { const h = this.world.sphereCast(base, _w.copy(right).multiplyScalar(Math.sign(lean)), this.leanOffset, this.radius); if (h) L = Math.sign(lean) * (h.distance / this.leanOffset) * Math.abs(lean); }
    this.lean = damp(this.lean, L, 9, dt); this.roll = damp(this.roll, -input.move.x * 0.012 * calm, 6, dt);
    const head = base.y + bobY + this.dip + breathe - Math.abs(this.lean) * 0.06; let y = head;
    if (this.world) { const up = this.world.raycast(_w.set(feet.x, feet.y + 0.5, feet.z), _d.set(0, 1, 0), this.eye); if (up) y = Math.min(head, up.point.y - 0.12); }
    this.camera.position.set(base.x, y, base.z).addScaledVector(right, bobX + this.lean * this.leanOffset);
    this.camera.rotation.set(this.pitch + this.dip * 0.12 + bobY * 0.12, this.yaw, -this.lean * this.leanAngle + this.roll + bobX * 0.15, 'YXZ');
    this.kickFov = damp(this.kickFov, 0, 7, dt); this.curFov = damp(this.curFov, this.fov + (settings?.fov || 0) + fovAdd, 7, dt); const f = this.curFov + this.kickFov; if (Math.abs(this.camera.fov - f) > 0.01) { this.camera.fov = f; this.camera.updateProjectionMatrix(); }
    return this;
  }
}
/** Trauma-style shake: offsets the camera only while rendering, so gameplay never sees it. */
export class CameraShake {
  trauma = 0; punch = V(); punchV = V(); #q = new THREE.Quaternion(); #p = V(); #e = new THREE.Euler();
  add(a) { this.trauma = clamp(this.trauma + a, 0, 1); }
  /** Springy directional kick in radians/s (x right, y up); 1 is a solid hit. */
  shove(x, y) { this.punchV.x += x; this.punchV.y += y; }
  update(dt) { this.trauma = Math.max(0, this.trauma - dt * (0.9 + this.trauma * 1.4)); this.punchV.addScaledVector(this.punch, -260 * dt).multiplyScalar(Math.exp(-20 * dt)); this.punch.addScaledVector(this.punchV, dt); }
  apply(cam, t, scale) { this.#p.copy(cam.position); this.#q.copy(cam.quaternion); const s = this.trauma ** 2 * scale, f = 23; if (s < 1e-5 && this.punch.lengthSq() < 1e-8) return; cam.quaternion.multiply(_quat.setFromEuler(this.#e.set(noise1(t * f, 1) * 0.05 * s + this.punch.y * scale, noise1(t * f, 2) * 0.05 * s - this.punch.x * scale, noise1(t * f, 3) * 0.06 * s))); cam.position.addScaledVector(_w.set(noise1(t * f, 4), noise1(t * f, 5), 0).applyQuaternion(cam.quaternion), 0.12 * s); }
  restore(cam) { cam.position.copy(this.#p); cam.quaternion.copy(this.#q); }
}
const _quat = new THREE.Quaternion();
