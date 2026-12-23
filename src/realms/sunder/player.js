// The Wayfarer on the isle: run, leap, climb anything steep, fly, swim, fight. Logic only; anim calls go to g.view.hero when there is one.
import * as THREE from 'three';
import { CharacterMotor, moveToWorld } from '../../engine/collision.js';
import { CombatActor, arcHit } from '../../engine/combat.js';
import { ThirdPersonCamera } from '../../engine/camera.js';
import { clamp, damp, dampAngle, lerp, wrapAngle, smoothstep } from '../../engine/util.js';
import { MOVE, HERO, LIGHT, DODGE, PLUNGE } from './tuning.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), DOWN = V(0, -1, 0);
const _w = V(), _a = V(), _b = V(), _c = V(), _d = V();
const STEEP = 0.64;

export class Player {
  mode = 'ground'; t = 0; wish = V(); climbN = V(0, 0, 1); climbK = 0; pushT = 0; noGrab = 0; speed = 0; pitch = 0; bank = 0; heading = 0; combo = 0; atk = null; lastSafe = V(); safeT = 0; airPeak = 0; wet = 0; heat = 0; act = null; lock = null; sprintOn = false; stepD = 0; climbMove = { x: 0, y: 0 }; tired = false; gifts = {};
  constructor(g) {
    this.g = g; const { ctx, world } = g; this.ctx = ctx; this.world = world; this.body = world.createBody({ radius: 0.34, height: 1.72, step: 0.42, slope: 49, gravity: MOVE.gravity, maxFall: 42 });
    this.motor = new CharacterMotor(this.body, { accel: MOVE.accel, decel: MOVE.decel, airAccel: MOVE.airAccel, jumpSpeed: MOVE.jump, turn: 13, coyote: 0.14 });
    this.actor = new CombatActor({ team: 'player', hp: HERO.hp, stamina: HERO.stamina, regen: HERO.regen, regenDelay: HERO.regenDelay, poise: 40, ctx, name: 'hero' });
    this.cam = new ThirdPersonCamera(ctx, world, { distance: 5.4, height: 1.6, shoulder: 0.35, fov: 62, recenter: 1.4, minPitch: -1.3, maxPitch: 0.95 });
    const E = this.actor.events; E.on('hit', (i) => this.onHit(i)); E.on('stagger', () => this.set('ground')); E.on('evaded', () => { if (!this.slowed) { this.slowed = 1; ctx.time.slowmo(0.35, 260); ctx.audio.play('sword_whoosh', { vol: 0.4, rate: 0.6 }); ctx.time.after(1, () => { this.slowed = 0; }); } });
  }
  get pos() { return this.body.position; } get yaw() { return this.motor.yaw; } set yaw(v) { this.motor.yaw = v; }
  hero(fn, ...a) { this.g.view?.hero?.[fn]?.(...a); }
  set(mode) { if (mode === this.mode) return; const from = this.mode; this.mode = mode; this.t = 0; if (from === 'glide') { this.hero('sail', false); } if (from === 'attack' || from === 'plunge') { this.atk = null; this.hero('swing', false); } if (mode === 'climb') { this.combo = 0; } this.hero('mode', mode, from); }
  place(x, y, z, yaw = this.yaw) { this.body.teleport(x, y, z); this.yaw = yaw; this.cam.snapBehind(yaw); this.set('ground'); this.lastSafe.set(x, y, z); this.airPeak = y; this.lock = null; this.motor.impulse.set(0, 0, 0); this.noGrab = 0; this.wet = 0; }
  drain(rate, dt) { const k = this.g.diff.stamina; const ok = this.actor.drain(rate * k, dt); if (!ok && !this.tired) { this.tired = true; this.ctx.audio.play('gasp', { vol: 0.5 }); } return ok; }

  // ------------------------------------------------------------------ frame
  update(dt) {
    const { ctx, body, actor, g } = this, input = ctx.input; if (dt <= 0) { this.look(dt); return; } this.t += dt; this.noGrab = Math.max(0, this.noGrab - dt); this.furled = Math.max(0, (this.furled || 0) - dt); actor.update(dt); if (this.tired && actor.stamina > 25) this.tired = false;
    const mv = g.frozen ? { x: 0, y: 0 } : input.move; moveToWorld(mv, this.cam.yaw, this.wish); this.push = Math.min(1, Math.hypot(mv.x, mv.y));
    if (body.position.y < -40) g.washAshore('The island let you go.'); // under the sea floor: put back on the last safe ground
    const wind = g.windAt(body.position); this.wind = wind;
    if (actor.dead) { this.motor.update(dt, _w.set(0, 0, 0), { face: this.yaw }); return this.finish(dt); }
    const m = this.mode; if (m === 'mantle') this.mantle(dt); else if (m === 'climb') this.climb(dt); else if (m === 'glide') this.glide(dt); else if (m === 'swim') this.swim(dt); else if (m === 'dodge') this.dodge(dt); else if (m === 'attack') this.attack(dt); else if (m === 'plunge') this.plunge(dt); else this.free(dt);
    this.finish(dt);
  }
  finish(dt) {
    const p = this.body.position, { g, body } = this; const f = this.world.heightAt(p.x, p.z); if (f > -1e8 && p.y < f - 0.6 && this.mode !== 'mantle') { p.y = f; body.velocity.y = 0; } // the land is always the lowest thing
    const R = Math.hypot(p.x, p.z); if (R > 246) { body.velocity.x -= (p.x / R) * 30 * dt * clamp((R - 246) / 4, 0, 3); body.velocity.z -= (p.z / R) * 30 * dt * clamp((R - 246) / 4, 0, 3); if (R > 260) { p.x *= 260 / R; p.z *= 260 / R; } this.heading = dampAngle(this.heading, Math.atan2(-p.x, -p.z), 2.2, dt); }
    const w = g.waterAt(p.x, p.z), deep = w - p.y; if (deep > 1.15 && !['swim', 'mantle'].includes(this.mode)) { const hit = -body.velocity.y; this.set('swim'); this.airPeak = p.y; this.ctx.audio.play('step_water', { vol: 1, rate: 0.6 }); this.ctx.fx.particles('splash', _a.copy(p).setY(w), { count: 24, power: 1 + clamp(hit / 14) * 1.5 }); body.velocity.y *= 0.25; g.onWater?.(); }
    this.wet = deep > 0.1 ? 1 : damp(this.wet, 0, 0.6, dt);
    if (body.grounded && deep < 0.5 && this.mode === 'ground') { this.safeT += dt; if (this.safeT > 0.5 && !g.inHazard(p)) { this.safeT = 0; this.lastSafe.copy(p); } }
    if (body.grounded || this.mode !== 'ground' && this.mode !== 'plunge') this.airPeak = p.y; else this.airPeak = Math.max(this.airPeak, p.y);
    this.actor.pos.copy(p); this.actor.yaw = this.yaw; this.speed = Math.hypot(body.velocity.x, body.velocity.z); this.look(dt);
  }
  look(dt) {
    const c = this.cam, gl = this.mode === 'glide', cl = this.mode === 'climb'; c.distance = damp(c.distance, gl ? 6.5 + clamp(this.air / 26) * 1.9 + (this.wind?.y > 1 ? 0.9 : 0) : cl ? 6.3 : this.g.camDist || 5.4, 2.6, dt || 0.001); c.height = damp(c.height, gl ? 1.3 : cl ? 1.6 + clamp(this.climbMove.y, -1, 1) * 0.55 : 1.6, 3, dt || 0.001); this.dipV = (this.dipV || 0) + (-(this.dip || 0) * 160 - (this.dipV || 0) * 17) * (dt || 0); this.dip = clamp((this.dip || 0) + this.dipV * (dt || 0), -0.55, 0.3);
    if (this.lock && (this.lock.dead || this.lock.gone || this.lock.pos.distanceTo(this.pos) > 26)) this.lock = null;
    c.update(dt, this.pos, { velocity: this.body.velocity, speedFov: gl ? 13 : this.sprintOn ? 9 : 3, smoothY: this.body.smoothY + (this.ctx.settings?.reducedMotion ? 0 : this.dip || 0), lockTarget: this.lock ? _d.copy(this.lock.pos).setY(this.lock.pos.y + this.lock.height * 0.7) : null });
    if (!this.ctx.settings?.reducedMotion) c.camera.rotation.z = damp(this.roll || 0, gl ? -this.bank * 0.16 : 0, 5, dt || 0); this.roll = c.camera.rotation.z;
  }
  // ------------------------------------------------------------------ on foot and in the air
  free(dt) {
    const { body, actor, motor, ctx, g } = this, input = ctx.input, air = !body.grounded, v = body.velocity;
    if (!g.frozen && !actor.staggered) {
      if (input.pressed('lock')) this.lock = this.lock ? null : g.pickLock();
      if (input.consume('attack')) { if (air && this.above() > 2.2) return this.startPlunge(); if (!air || body.airTime < 0.2) return this.startAttack(0); }
      if (input.consume('dodge') && !air && actor.spend(DODGE.cost)) return this.startDodge();
    }
    const run = input.down('sprint') || g.autoSprint, moving = this.push > 0.3; if (!moving || this.tired) this.sprintOn = false; else if (run && !this.tired) this.sprintOn = true; else this.sprintOn = false;
    if (this.sprintOn && !air) { if (!this.drain(MOVE.sprintCost, dt)) this.sprintOn = false; }
    const top = this.sprintOn ? MOVE.sprint : MOVE.run, up = air ? 1 : clamp(1 + (body.groundNormal.x * this.wish.x + body.groundNormal.z * this.wish.z) * 0.55, 0.6, 1.2), wade = clamp(1 - (g.waterAt(this.pos.x, this.pos.z) - this.pos.y) * 0.45, 0.45, 1); // downhill is quicker, water slower
    if (air) { const keep = Math.max(top, Math.min(this.airSpeed || 0, 12)); _w.copy(this.wish).multiplyScalar(keep); } else { this.airSpeed = Math.max(this.speed, top * this.push); _w.copy(this.wish).multiplyScalar((actor.staggered ? 0 : top) * up * wade); }
    _w.add(actor.knock); if (this.wind.h > 0.1) { _w.x += this.wind.x * (air ? 0.7 : 0.35); _w.z += this.wind.z * (air ? 0.7 : 0.35); } // storm shoulders you about
    if (air && this.wind.y > 0 && v.y < 4) v.y += this.wind.y * 1.6 * dt; // an updraft softens a fall even without the sail
    // jump: ground, or open the sail in the air
    const canJump = body.grounded || (body.airTime < motor.coyote && motor.canJump); const want = !g.frozen && !actor.staggered && input.consume('jump', canJump ? 160 : 40);
    if (want && !canJump) { if (!(this.furled > 0) && (this.above() > 1.1 || v.y > 2)) { this.openSail(); if (this.mode === 'glide') return this.glide(dt); } }
    if (body.grounded) motor.jumpSpeed = MOVE.jump * (this.sprintOn ? 1.06 : 1);
    const face = actor.staggered ? this.yaw : this.lock && !this.sprintOn ? Math.atan2(this.lock.pos.x - this.pos.x, this.lock.pos.z - this.pos.z) : this.push > 0.1 ? Math.atan2(this.wish.x, this.wish.z) : this.yaw;
    const r = motor.update(dt, _w, { jump: want && canJump, holdJump: input.down('jump') || this.g.botJump, face });
    if (r.jumped) { ctx.audio.play('jump', { vol: 0.7 }); this.hero('play', 'jump'); this.airPeak = this.pos.y; }
    if (r.landed) this.landed(body.fallSpeed);
    if (body.grounded) this.steps(dt); if (this.noGrab <= 0 && !actor.staggered) this.tryGrab(dt);
  }
  steps(dt) { if (this.g.view?.hero) return; this.stepD += this.speed * dt; if (this.stepD > 2) { this.stepD = 0; this.footstep(); } }
  footstep() { const s = this.g.waterAt(this.pos.x, this.pos.z) > this.pos.y + 0.05 ? 'water' : this.body.surface; this.ctx.audio.play('step_' + s, { pos: this.pos, vol: 0.35 + this.speed * 0.05 }); if (s === 'water') this.ctx.fx.particles('splash', this.pos, { count: 5, power: 0.7 }); else if (this.sprintOn) this.ctx.fx.particles('dust', this.pos, { count: 2, power: 0.6 }); }
  above(max = 60) { const h = this.world.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.3, max); return Math.min(h ? this.pos.y - h.point.y : max, this.pos.y - this.g.waterAt(this.pos.x, this.pos.z)); }
  landed(fall) {
    const { ctx } = this; ctx.audio.play('land', { pos: this.pos, vol: clamp(fall / 14, 0.25, 1) }); ctx.fx.particles('dust', this.pos, { count: Math.round(4 + fall), power: 0.6 + fall * 0.05 }); this.airSpeed = this.speed; this.dipV = -clamp(fall, 2, 18) * 0.26;
    if (fall > MOVE.safeFall && !this.g.safeLanding?.(this.pos)) { const k = (fall - MOVE.safeFall) / (MOVE.deadFall - MOVE.safeFall); this.hurt(Math.round(12 + 100 * k * k), 'You trusted the ground. Open the sail before it arrives.'); ctx.fx.shake(0.5); if (!this.actor.dead) this.actor.stagger(0.35); } else if (fall > 9) { ctx.fx.shake(0.1); const run = this.push > 0.4; this.hero('play', run ? 'roll' : 'land', run ? { speed: 1.5, fade: 0.05 } : {}); if (run) ctx.audio.play('roll', { pos: this.pos, vol: 0.7 }); this.cam.kick(-2); }
  }
  hurt(dmg, cause) { const a = this.actor; if (a.dead || this.ctx.debug?.god) return; dmg *= this.g.diff.dmg; this.g.cause = cause; a.hp -= dmg; this.ctx.fx.pulse(0.6); this.ctx.audio.play('hurt'); if (a.hp <= 0) { a.hp = 0; a.dead = true; a.events.emit('death', {}); } }
  onHit(i) { const { ctx } = this; ctx.fx.impact('flesh', i.point, i.dir, 1.2); ctx.fx.pulse(0.55); ctx.fx.aberrate(0.007); ctx.audio.play('hurt', { vol: 0.8 }); this.g.cause = i.attack.cause || this.g.cause; if (this.mode === 'glide' || this.mode === 'climb') { if (i.damage > 8) { this.set('ground'); this.noGrab = 0.5; this.body.velocity.addScaledVector(i.dir, 4); } } else if (this.mode === 'ground') this.hero('play', 'hit'); this.g.onHeroHit?.(i); }

  // ------------------------------------------------------------------ climbing
  /** A steep face in front of the chest or knees? */
  probe(dir, reach, y = 1.05) { const h = this.world.raycast(_a.copy(this.pos).setY(this.pos.y + y), dir, reach); return h && !h.back && h.normal.y < STEEP && h.normal.y > -0.35 && h.surface !== 'metal' && h.surface !== 'wood' && !this.g.slickAt(h.point) ? h : null; }
  tryGrab(dt) {
    const b = this.body; if (this.push < 0.35 || this.actor.stamina <= 4 || this.tired) { this.pushT = 0; return; }
    const dir = _b.copy(this.wish).setY(0).normalize(), reach = b.radius + (b.grounded ? 0.28 : MOVE.grabReach), hit = this.probe(dir, reach) || this.probe(dir, reach, 0.45);
    if (!hit || -(hit.normal.x * dir.x + hit.normal.z * dir.z) < 0.42 * Math.hypot(hit.normal.x, hit.normal.z)) { this.pushT = 0; return; }
    this.pushT += dt; const lip = this.ledge(_c.set(-hit.normal.x, 0, -hit.normal.z).normalize(), 0.3, b.grounded ? 1.25 : 2.3); // low things are vaulted, tall ones climbed
    if (lip && this.pushT > (b.grounded ? 0.07 : 0)) return this.startMantle(lip);
    if (this.pushT > (b.grounded ? 0.13 : 0.02) && (b.grounded || b.velocity.y < 5.5)) { this.climbN.copy(hit.normal); const fast = Math.max(0, b.velocity.y); b.velocity.set(0, 0, 0); b.grounded = false; this.set('climb'); this.lunge = Math.min(3, fast * 0.6); this.climbK = 0; this.ctx.audio.play('cloth', { vol: 0.6 }); this.ctx.fx.particles('dust', hit.point, { count: 3 }); this.yaw = Math.atan2(-hit.normal.x, -hit.normal.z); }
  }
  /** Standing room just past a lip in direction dir, between lo and hi metres above the feet. */
  ledge(dir, lo, hi, ahead = 0.62) {
    const p = this.pos, o = _a.set(p.x + dir.x * ahead, p.y + hi + 0.25, p.z + dir.z * ahead); const h = this.world.raycast(o, DOWN, hi - lo + 0.3); if (!h || h.normal.y < 0.68 || h.point.y - p.y < lo) return null;
    const t = V().copy(h.point); if (this.world.raycast(_d.set(p.x, t.y + 0.4, p.z), dir, ahead + 0.1)) return null; // the way over the lip must be open, or we would step inside a thick wall
    if (this.world.overlaps(_d.set(t.x, t.y + 0.45, t.z), 0.26, 1.2, 0.02)) return null; if (this.world.raycast(_d.set(p.x, p.y + 1.5, p.z), UP, Math.max(0.2, t.y - p.y + 0.2))) return null; return t;
  }
  startMantle(to) { this.set('mantle'); this.from = this.pos.clone(); this.to = to; const h = to.y - this.pos.y; this.mT = clamp(0.16 + h * 0.13, 0.2, 0.46); this.keep = Math.min(this.speed, 7); this.body.velocity.set(0, 0, 0); this.pushT = 0; if (h > 0.9) this.actor.spend(3); this.yaw = Math.atan2(to.x - this.from.x, to.z - this.from.z); this.ctx.audio.play('cloth', { vol: 0.5, rate: 1.2 }); }
  mantle() { const k = clamp(this.t / this.mT), p = this.body.position; p.lerpVectors(this.from, this.to, smoothstep(0.35, 1, k)); p.y = lerp(this.from.y, this.to.y, smoothstep(0, 0.75, k)) + Math.sin(k * Math.PI) * 0.12; if (k >= 1) { const f = this.keep; this.body.teleport(this.to.x, this.to.y + 0.02, this.to.z); this.body.velocity.set(Math.sin(this.yaw) * f, 0, Math.cos(this.yaw) * f); this.set('ground'); } }
  climb(dt) {
    const { body, ctx, actor, g } = this, input = ctx.input, mv = g.frozen ? { x: 0, y: 0 } : input.move, n = this.climbN; const nh = _c.set(n.x, 0, n.z).normalize();
    if (input.consume('dodge') || actor.stamina <= 0) { if (actor.stamina <= 0) ctx.ui.toast('Your grip gives out'); return this.letGo(1.5); }
    const right = _a.crossVectors(UP, nh).normalize(), tang = _b.copy(UP).addScaledVector(n, -n.y).normalize(); // right along the face as the climber sees it: camera handles strafing
    // stick is read against the wall, with the camera deciding which way is sideways
    const side = right.x * Math.cos(this.cam.yaw) + right.z * -Math.sin(this.cam.yaw); let sx = mv.x * (Math.abs(side) > 0.25 ? Math.sign(side) : 1), sy = mv.y; const facing = -(nh.x * -Math.sin(this.cam.yaw) + nh.z * -Math.cos(this.cam.yaw)); if (g.climbByWish) { sx = this.wish.dot(right); sy = -this.wish.dot(nh); }
    this.climbMove.x = sx; this.climbMove.y = sy; this.facing = facing; const mag = Math.min(1, Math.hypot(sx, sy));
    if (input.consume('jump', 160)) { if (sy < -0.4 && Math.abs(sx) < 0.6 || mag < 0.15) { this.letGo(6.5, 6.4); ctx.audio.play('jump'); this.hero('play', 'jump'); return; } if (actor.spend(MOVE.leapCost * g.diff.stamina)) { this.lunge = MOVE.leap; this.lungeX = sx; ctx.audio.play('jump', { vol: 0.8, rate: 0.9 }); ctx.fx.particles('dust', this.pos, { count: 5 }); this.cam.kick(2); } }
    this.lunge = Math.max(0, (this.lunge || 0) - 13 * dt); const fast = MOVE.climb * (this.gifts.gloves ? 1.25 : 1); this.drain(mag > 0.1 ? MOVE.climbCost * (0.55 + 0.45 * mag) : MOVE.hangCost, dt);
    const v = body.velocity.set(0, 0, 0).addScaledVector(tang, sy * fast + this.lunge * (this.lunge > 0 && sy >= -0.1 ? 1 : 0)).addScaledVector(right, sx * fast * 0.85 + (this.lunge > 0 ? (this.lungeX || 0) * this.lunge : 0)); this.climbK += Math.abs(v.y) * dt + Math.abs(sx) * dt * 2; if (this.climbK > 1.15) { this.climbK = 0; ctx.audio.play('step_stone', { pos: this.pos, vol: 0.4, rate: 0.8 }); ctx.fx.particles('chips', _d.copy(this.pos).addScaledVector(nh, -0.3).setY(this.pos.y + 1.5), { count: 2, scale: 0.6 }); }
    const vy = v.y; body.move(dt, { gravity: false, snap: false }); if (body.grounded && vy < 0) { this.set('ground'); this.noGrab = 0.4; return; } body.grounded = false;
    // over the top?
    if (sy > 0.1 || this.lunge > 0.5) { const top = !this.world.raycast(_d.copy(this.pos).setY(this.pos.y + 1.75), _w.copy(nh).negate(), 1.3) && this.ledge(_w.copy(nh).negate(), 0.35, 2.05, 0.75); if (top) return this.startMantle(top); }
    // hold to the face: along the smoothed normal, then straight in, then sideways round a corner
    let h = null; const from = _d.copy(this.pos).setY(this.pos.y + 0.85); for (const d of [_w.copy(n).negate(), nh.clone().negate(), nh.clone().multiplyScalar(-0.75).addScaledVector(right, 0.66 * Math.sign(sx || 1)), nh.clone().multiplyScalar(-0.75).addScaledVector(right, -0.66 * Math.sign(sx || 1)), nh.clone().multiplyScalar(-0.8).setY(-0.6)]) { h = this.world.raycast(from, d.normalize(), 1.25); if (h && !h.back) break; h = null; }
    if (!h) { const top = this.ledge(nh.clone().negate(), 0.2, 2.1, 0.8); if (top) return this.startMantle(top); if (sy > 0.1) return this.crest(nh); return this.letGo(0.4); }
    if (Math.abs(sx) > 0.3) { const c = this.world.raycast(from, _w.copy(right).multiplyScalar(Math.sign(sx)), 0.62); if (c && !c.back && c.normal.y < STEEP) h = c; } // inside corner: step onto the next wall
    if (h.normal.y > 0.7) { const d = nh.clone().negate(), top = sy > 0.1 && (this.ledge(d, 0.15, 2.1, 0.9) || this.ledge(d, 0.15, 2.1, 1.3)); if (top) return this.startMantle(top); if (sy > 0.1) return this.crest(nh); body.velocity.set(-nh.x * 2.5, 1, -nh.z * 2.5); this.set('ground'); this.noGrab = 0.12; return; }
    if (h.surface === 'metal' || h.surface === 'wood' || h.normal.y < -0.5) return this.letGo(1);
    if (g.slickAt(h.point)) { body.velocity.set(0, 0, 0); this.pos.y -= 3.2 * dt; if (!this.slipT || this.ctx.time.now - this.slipT > 1.5) { this.slipT = this.ctx.time.now; ctx.ui.toast('Too wet to hold'); } }
    n.lerp(h.normal, 1 - Math.exp(-14 * dt)).normalize(); const gap = _w.subVectors(from, h.point).dot(h.normal) - 0.44; this.pos.addScaledVector(_w.copy(h.normal).setY(0).normalize(), clamp(-gap, -4 * dt, 6 * dt)); this.yaw = dampAngle(this.yaw, Math.atan2(-n.x, -n.z), 12, dt);
  }
  /** Nothing to stand on at the top (a thin fin): vault clean over it. */
  crest(nh) { this.body.velocity.set(-nh.x * 4.5, 6.4, -nh.z * 4.5); this.body.grounded = false; this.body.airTime = 1; this.motor.canJump = false; this.airSpeed = 5; this.set('ground'); this.noGrab = 0.22; this.hero('play', 'jump'); }
  letGo(push = 1.5, up = 0) { const n = this.climbN; this.noGrab = up ? 0.28 : 0.55; this.body.velocity.set(n.x * push, up, n.z * push); this.body.airTime = 1; this.body.grounded = false; this.motor.canJump = false; this.airSpeed = push; this.set('ground'); if (up) this.yaw = Math.atan2(n.x, n.z); }

  // ------------------------------------------------------------------ the sail
  openSail() { if (this.actor.stamina <= 2 || this.tired) { this.ctx.audio.play('error', { vol: 0.5 }); return; } const v = this.body.velocity; this.heading = this.push > 0.2 ? Math.atan2(this.wish.x, this.wish.z) : this.speed > 2 ? Math.atan2(v.x, v.z) : this.yaw; this.air = clamp(Math.hypot(v.x, v.z) + Math.max(0, -v.y) * 0.3, 7, 15); this.pitch = v.y > 2 ? 0.12 : -0.05; this.lift = clamp(v.y, -5, 7); this.bank = 0; this.set('glide'); this.ctx.audio.play('sail_open'); this.cam.kick(5); this.hero('sail', true); this.g.stat('glides'); }
  glide(dt) {
    if (this.wind.y > 1 !== !!this.inLift) { this.inLift = this.wind.y > 1; if (this.inLift) { this.ctx.audio.play('sail_open', { vol: 0.6, rate: 0.72 }); this.cam.kick(4); this.dipV = 2.2; } }
    const { body, ctx, g, wind } = this, input = ctx.input, mv = g.frozen ? { x: 0, y: 0 } : input.move;
    if (!g.frozen) { if (input.consume('attack')) return this.startPlunge(); if (input.consume('jump', 80) || input.consume('dodge')) { this.airSpeed = this.air; this.furled = 0.3; ctx.audio.play('cloth', { rate: 0.8 }); this.set('ground'); return this.free(dt); } }
    if (!(wind.y > 1) && !this.drain(MOVE.glideCost * (this.gifts.cloak ? 0.35 : 1), dt)) { ctx.ui.toast('Your arms give out'); this.airSpeed = this.air; return this.set('ground'); }
    // Steer by leaning: the stick turns relative to the camera, forward dives, back flares. Speed and height trade both ways.
    const cy = this.cam.yaw + Math.PI; let turn, dive; if (this.push > 0.12) { const want = Math.atan2(this.wish.x, this.wish.z), off = wrapAngle(want - this.heading); const back = Math.abs(off) > 2.1; turn = back ? clamp(wrapAngle(cy - this.heading) * 1.2, -1, 1) : clamp(off * 1.5, -1, 1); dive = back ? -mag(mv) : clamp(Math.cos(off) * this.push * 0.36); if (g.sailPitch !== undefined) dive = g.sailPitch; } else { turn = clamp(wrapAngle(cy - this.heading) * 0.9, -0.8, 0.8); dive = 0; }
    if (input.down('sprint') && this.push > 0.12) dive = 1; this.bank = damp(this.bank, turn, 5, dt); this.heading = wrapAngle(this.heading + this.bank * (2.5 - clamp(this.air / 21) * 0.7) * dt);
    this.pitch = damp(this.pitch, dive > 0 ? -0.05 - dive * 0.62 : -0.05 - dive * 0.42, 3.4, dt); const a0 = this.air; this.air += (-Math.sin(this.pitch) * 19 - (this.air - MOVE.glideCruise) * (this.air > MOVE.glideCruise ? 0.28 : -0.0) - 0.0062 * this.air * this.air - Math.abs(this.bank) * 0.8) * dt; if (dive === 0 && this.air < MOVE.glideCruise) this.air = damp(this.air, MOVE.glideCruise, 0.9, dt); this.air = clamp(this.air, 4.5, MOVE.glideMax);
    const stall = clamp((MOVE.glideMin + 1.4 - this.air) / 3), sink = 0.95 + stall * 4.6 + Math.abs(this.bank) * 0.5, climb = Math.sin(this.pitch + 0.05) * this.air * 0.95; let vy = climb - sink; if (wind.y > 0) vy = Math.max(vy, 0) * 0.3 + wind.y; this.lift = damp(this.lift, vy, wind.y > 0 ? 3.4 : 5, dt);
    const hold = this.hold = damp(this.hold ?? 1, wind.y > 1 && dive < 0.6 ? 0.42 : 1, 5, dt); const v = body.velocity; v.set(Math.sin(this.heading) * this.air * Math.cos(this.pitch) * hold + wind.x, this.lift, Math.cos(this.heading) * this.air * Math.cos(this.pitch) * hold + wind.z); this.yaw = this.heading; const land = body.move(dt, { gravity: false }); if (body.touchingWall) { const s = Math.hypot(v.x, v.z); if (s < this.air * 0.55 * hold) { this.air = Math.max(4.5, s); } }
    if (body.grounded || land) { this.airSpeed = this.air; this.set('ground'); this.motor.canJump = true; this.dipV = -clamp(this.air * 0.16 - this.lift * 0.2, 0.8, 4); ctx.audio.play('land', { vol: clamp(this.air / 24, 0.3, 0.8), pos: this.pos }); ctx.audio.play('cloth', { vol: 0.5, rate: 0.75 }); ctx.fx.particles('dust', this.pos, { count: 6 + Math.round(this.air * 0.5) }); this.hero('play', 'land'); return; }
    if (this.above(1.4) < 0.45 && this.lift < 0 && g.waterAt(this.pos.x, this.pos.z) < this.pos.y - 0.4) { this.airSpeed = this.air; this.set('ground'); return; } if (this.push > 0.3 && this.noGrab <= 0) this.tryGrab(dt);
  }
  // ------------------------------------------------------------------ water
  swim(dt) {
    const { body, g, ctx } = this, v = body.velocity, w = g.waterAt(this.pos.x, this.pos.z), top = w - 1.22; const sp = MOVE.swim * (ctx.input.down('sprint') ? 1.45 : 1), tow = g.currentAt(this.pos); if (!this.drain(MOVE.swimCost * (ctx.input.down('sprint') ? 1.8 : 1) * (this.push > 0.1 ? 1 : 0.35), dt) && !ctx.debug?.god) { this.sinkT = (this.sinkT || 0) + dt; if (this.sinkT > 0.6) { this.sinkT = 0; return g.washAshore('The sea is patient. You were not.'); } } else this.sinkT = 0;
    v.x = damp(v.x, this.wish.x * sp + tow.x, 4, dt); v.z = damp(v.z, this.wish.z * sp + tow.z, 4, dt); v.y = damp(v.y, clamp((top + Math.sin(ctx.time.now * 1.7) * 0.06 - this.pos.y) * 5, -4, 7), 7, dt); if (this.push > 0.1) this.yaw = dampAngle(this.yaw, Math.atan2(this.wish.x, this.wish.z), 7, dt); body.move(dt, { gravity: false });
    if (Math.random() < dt * 5) ctx.fx.particles('splash', _a.copy(this.pos).setY(w), { count: 4, power: 0.5 }); if (body.grounded && w - this.pos.y < 1.05 || w - this.pos.y < 0.8) { this.set('ground'); return; }
    if (this.push > 0.3 && this.noGrab <= 0) { const dir = _b.copy(this.wish).normalize(), h = this.probe(dir, 0.95, 1.25) || this.probe(dir, 0.95, 0.5); if (h) { const lip = this.ledge(_c.set(-h.normal.x, 0, -h.normal.z).normalize(), 0.3, 2.2); if (lip) return this.startMantle(lip); if (this.actor.stamina > 4) { this.climbN.copy(h.normal); v.set(0, 0, 0); this.pos.y += 0.35; this.set('climb'); this.lunge = 2.4; } } }
  }
  // ------------------------------------------------------------------ blade and boots
  startDodge() { const d = this.push > 0.2 ? _w.copy(this.wish).normalize() : _w.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); this.dodgeDir = d.clone(); this.back = this.push <= 0.2; this.set('dodge'); this.actor.iframes(DODGE.iframes, 0.02); this.ctx.audio.play('roll', { pos: this.pos }); this.ctx.fx.particles('dust', this.pos, { count: 5 }); this.hero('play', this.back ? 'backstep' : 'roll', { speed: this.back ? 1.05 : 1.32, fade: 0.06 }); if (!this.back) this.yaw = Math.atan2(d.x, d.z); }
  dodge(dt) { const k = this.t / DODGE.time, s = DODGE.speed * (this.back ? 0.62 : 1) * (1 - k * k * 0.72); _w.copy(this.dodgeDir).multiplyScalar(s); this.body.velocity.x = _w.x; this.body.velocity.z = _w.z; this.motor.update(dt, _w, { face: this.yaw }); if (k > 0.62 && this.ctx.input.consume('attack')) return this.startAttack(0, true); if (k >= 1 || (k > 0.7 && this.ctx.input.buffered('jump', 100))) { this.set('ground'); } }
  startAttack(i, dash = false) {
    if (!this.actor.spend(9)) return; this.combo = i; const A = LIGHT[i]; this.set('attack'); this.t = 0; this.atk = { A, hit: new Set(), dash }; const t = this.lock || this.g.aimTarget(); this.target = t; if (t) this.yaw = Math.atan2(t.pos.x - this.pos.x, t.pos.z - this.pos.z); else if (this.push > 0.2) this.yaw = Math.atan2(this.wish.x, this.wish.z);
    this.hero('play', A.clip, { fade: 0.06, speed: i === 2 ? 1.2 : 1.35, force: true }); this.hero('swing', true); this.ctx.audio.play(i === 2 ? 'heavy_whoosh' : 'sword_whoosh', { pos: this.pos, delay: A.at[0] * 0.7, vol: 0.8 });
  }
  attack(dt) {
    const { atk, ctx, g } = this; if (!atk || this.actor.staggered) return this.set('ground'); const { A } = atk, t = this.t, input = ctx.input; const live = t >= A.at[0] && t <= A.at[1]; const near = this.target && !this.target.dead ? this.actor.distanceTo(this.target) - this.target.radius : 9; const go = t < A.at[1] ? A.step * (atk.dash ? 1.6 : 1) * (near < 1 ? 0.15 : near < 6 && near > 1.6 ? 1.7 : 1) : 0.4;
    if (this.target && !this.target.dead && t < A.at[0]) this.yaw = dampAngle(this.yaw, Math.atan2(this.target.pos.x - this.pos.x, this.target.pos.z - this.pos.z), 14, dt); _w.set(Math.sin(this.yaw) * go, 0, Math.cos(this.yaw) * go).add(this.actor.knock); this.motor.update(dt, _w, { face: this.yaw }); this.actor.pos.copy(this.pos); this.actor.yaw = this.yaw;
    if (live) { const mult = (this.gifts.edge ? 1.33 : 1) * (g.power || 1), out = arcHit(this.actor, g.targets().filter((q) => !atk.hit.has(q)), { damage: A.dmg * mult, poise: A.poise, knock: A.knock, parryable: false, hitstop: this.combo === 2 ? 85 : 48 }, { range: A.range, angle: A.angle, height: 2.6 }); for (const h of out) { atk.hit.add(h.target); if (this.combo === 2) ctx.fx.shake(0.22); g.onStrike?.(h); } if (!atk.poke) { atk.poke = true; g.pokeAt?.(_a.set(this.pos.x + Math.sin(this.yaw) * 1.4, this.pos.y + 1, this.pos.z + Math.cos(this.yaw) * 1.4)); } }
    if (t > A.at[1]) this.hero('swing', false); if (t > A.next * 0.92 && input.consume('attack', 260)) { this.atk = null; this.mode = 'ground'; return this.startAttack((this.combo + 1) % 3); }
    if (t > A.at[1] && (input.buffered('dodge') || input.buffered('jump', 120))) return this.set('ground'); if (t >= A.end || (t > A.next && this.push > 0.4)) this.set('ground');
  }
  startPlunge() { this.set('plunge'); this.fallFrom = this.pos.y; this.body.velocity.set(this.body.velocity.x * 0.3, 3.5, this.body.velocity.z * 0.3); this.hero('play', 'plunge', { fade: 0.1, speed: 0.12 }); this.hero('swing', true); this.ctx.audio.play('sword_draw', { vol: 0.7 }); const t = this.g.aimTarget(9); if (t) { this.yaw = Math.atan2(t.pos.x - this.pos.x, t.pos.z - this.pos.z); this.plungeAt = t; } else this.plungeAt = null; }
  plunge(dt) {
    const b = this.body, v = b.velocity; if (this.t > 0.16) v.y = damp(v.y, -PLUNGE.speed, 7, dt); if (this.plungeAt && !this.plungeAt.dead) { const h = Math.max(0.2, (b.position.y - this.plungeAt.pos.y) / PLUNGE.speed); v.x = clamp((this.plungeAt.pos.x - b.position.x) / h, -11, 11); v.z = clamp((this.plungeAt.pos.z - b.position.z) / h, -11, 11); } b.move(dt, { gravity: false });
    if (this.g.waterAt(b.position.x, b.position.z) > b.position.y + 0.8) return this.set('ground'); if (!b.grounded && this.t > 0.3 && Math.abs(v.y) < 1) this.stuck = (this.stuck || 0) + dt; else this.stuck = 0; if (this.stuck > 0.3) return this.set('ground'); if (!b.grounded) return;
    const drop = this.fallFrom - b.position.y, { ctx, g } = this, big = this.gifts.thunder, range = PLUNGE.range * (big ? 1.7 : 1), p = b.position; this.actor.pos.copy(p); for (const t of g.targets()) if (!t.dead && Math.hypot(t.pos.x - p.x, t.pos.z - p.z) < range + t.radius && Math.abs(t.pos.y - p.y) < 3) { t.receive({ damage: Math.min(PLUNGE.max, PLUNGE.dmg + drop * PLUNGE.perMetre) * (big ? 1.3 : 1) * (this.gifts.edge ? 1.33 : 1), poise: 90, knock: 9, parryable: false, hitstop: 100 }, this.actor); g.onStrike?.({ target: t }); }
    ctx.fx.particles('shock', _a.copy(p).setY(p.y + 0.15)); if (big) { ctx.fx.particles('storm', _a.setY(p.y + 0.4), { count: 40, power: 1.6 }); ctx.audio.play('zap', { pos: p }); ctx.fx.light(_a.setY(p.y + 1.5), 0x9fc0ff, 40, 260, 14); } ctx.fx.shake(0.4); ctx.fx.decal('crack', p, b.groundNormal, 2.4); ctx.audio.play('slam', { pos: p, vol: 0.9 }); this.hero('play', 'plunge', { fade: 0.03, from: 0.12, speed: 1.4, force: true }); this.hero('swing', false); this.set('ground'); this.actor.stagger(0.24, 'land'); this.airPeak = p.y; g.pokeAt?.(p);
  }
}
const mag = (m) => Math.min(1, Math.hypot(m.x, m.y));
