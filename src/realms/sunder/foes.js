// Stormlings: quick, low, readable. They circle, one or two at a time break off, crouch, and leap. Logic only.
import * as THREE from 'three';
import { CombatActor, Projectiles } from '../../engine/combat.js';
import { clamp, damp, dampAngle, rng, wrapAngle } from '../../engine/util.js';
import { FOES } from './tuning.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), _d = V();

export class Foe {
  st = 'idle'; t = 0; rest = 1; gait = 0; crouch = 0; flash = 0; glow = 0; gone = false; rise = 0; deadT = 0;
  constructor(g, kind, x, z, { camp = null, goal = null } = {}) {
    const d = (this.d = FOES[kind]); this.g = g; this.kind = kind; this.camp = camp; this.home = V(x, 0, z); this.goal = goal; this.R = g.rng;
    this.body = g.world.createBody({ radius: d.r, height: d.h, step: 0.45, slope: 55, gravity: 20 }); this.body.mass = kind === 'brute' ? 4 : 0.6; const gr = g.world.groundAt(x, z, g.world.heightAt(x, z) + 3); this.body.teleport(x, (gr?.point.y ?? g.world.heightAt(x, z)) + 0.05, z); this.home.y = this.body.position.y;
    const a = (this.actor = new CombatActor({ team: 'enemy', hp: d.hp * (g.diff.foe * 0.5 + 0.5), poise: d.poise, radius: d.r + 0.12, height: d.h, staggerTime: 0.75, ctx: g.ctx, name: kind })); a.foe = this; a.yaw = this.R() * 6; a.pos.copy(this.body.position); this.side = this.R() < 0.5 ? -1 : 1;
    a.events.on('hit', (i) => { this.flash = 1; g.ctx.fx.impact('armor', i.point, i.dir, kind === 'brute' ? 1.3 : 0.9); g.ctx.fx.particles('storm', i.point, { count: 7 }); this.wake(); if (a.dead) return; if (this.st === 'wind' && kind !== 'brute') this.go('back'); });
    a.events.on('stagger', () => this.go('hurt')); a.events.on('death', () => this.die());
  }
  go(st) { if (this.st === 'wind' || this.st === 'leap') this.g.release(this); this.st = st; this.t = 0; }
  wake() { if (this.st === 'idle') { this.go('back'); this.g.ctx.audio.play('stalker_click', { pos: this.actor.pos, rate: 1.5, vol: 0.7 }); for (const f of this.g.foes) if (f !== this && f.st === 'idle' && f.camp && f.camp === this.camp) { f.go('back'); f.t = -this.R() * 0.4; } } }
  die() { this.go('dead'); const { ctx } = this.g, p = this.actor.pos.clone().setY(this.actor.pos.y + 0.6); this.body.solid = false; ctx.fx.particles('ash', p, { count: 26 }); ctx.fx.particles('storm', p, { count: 26, power: 1.3 }); ctx.fx.light(p, 0x9fc4ff, 22, 260, 9); ctx.audio.play('zap', { pos: p, vol: 0.7, rate: this.kind === 'brute' ? 0.6 : 1 }); this.g.onKill(this); }
  update(dt) {
    const { g, actor: a, body: b, d } = this, hero = g.player.actor; this.t += dt; this.flash = damp(this.flash, 0, 9, dt); this.rise = Math.min(1, this.rise + dt * 2.2); a.update(dt); if (this.st === 'dead') { this.deadT += dt; if (this.deadT > 0.7) this.gone = true; return; }
    const p = b.position, foc = this.goal && !this.angry ? this.goal : hero, dx = foc.pos.x - p.x, dz = foc.pos.z - p.z, dist = Math.hypot(dx, dz), dy = foc.pos.y - p.y; const R = this.R, tempo = g.diff.foe; let vx = 0, vz = 0, turn = 9, face = Math.atan2(dx, dz); const wound = this.kind === 'spitter';
    if (this.goal && !hero.dead && a.distanceTo(hero) < 5) this.angry = true;
    let gravity = true;
    if (this.st === 'idle') { face = a.yaw; if (this.t > 3) { this.t = -R() * 3; this.wx = this.home.x + R.range(-5, 5); this.wz = this.home.z + R.range(-5, 5); } if (this.wx !== undefined && Math.hypot(this.wx - p.x, this.wz - p.z) > 1) { face = Math.atan2(this.wx - p.x, this.wz - p.z); vx = Math.sin(face) * 1.5; vz = Math.cos(face) * 1.5; } const see = a.distanceTo(hero) < (g.player.mode === 'glide' ? 12 : 17) && Math.abs(hero.pos.y - p.y) < 9 && !hero.dead; if (see || this.goal) this.wake(); }
    else if (this.st === 'hurt') { if (a.staggered <= 0) this.go('back'); face = a.yaw; }
    else if (this.st === 'back') { // circling, waiting for an opening
      const want = this.goal && foc === this.goal ? 2.6 : wound ? 10 : this.kind === 'brute' ? 3.2 : 4.6; const f = clamp((dist - want) * 0.7, -1, 1), s = Math.abs(dist - want) < 3 ? this.side * 0.75 : 0.2 * this.side; const sp = d.speed * (dist > want + 5 ? 1.35 : 1) * (0.8 + tempo * 0.2); vx = ((dx / (dist || 1)) * f + (dz / (dist || 1)) * s) * sp; vz = ((dz / (dist || 1)) * f - (dx / (dist || 1)) * s) * sp;
      this.rest -= dt * tempo; if (this.rest < 0 && this.t > 0.35 && !hero.dead && dist < (wound ? d.range : 7.5) && Math.abs(dy) < (wound ? 9 : 3) && g.claim(this)) { this.go('wind'); g.ctx.audio.play(wound ? 'warning' : 'stalker_click', { pos: p, vol: wound ? 0.35 : 0.8, rate: this.kind === 'brute' ? 0.7 : 1.2 }); }
      if (hero.dead || (!this.goal && (a.distanceTo(hero) > 40 || Math.hypot(p.x - this.home.x, p.z - this.home.z) > 55))) { if (!this.goal) { this.go('idle'); this.wx = this.home.x; this.wz = this.home.z; } }
      if (this.t > 2.5 && R() < dt * 0.6) this.side *= -1;
    } else if (this.st === 'wind') { turn = this.t < d.wind * 0.75 ? 10 : 1.5; const w = d.wind / (0.75 + tempo * 0.25); this.crouch = clamp(this.t / (w * 0.6)); this.glow = clamp(this.t / w); if (this.t >= w) { if (wound) { this.spit(foc); this.g.release(this); this.rest = R.range(...d.rest); this.st = 'back'; this.t = 0; } else { this.go2leap(face, dist); } } }
    else if (this.st === 'leap') { gravity = true; face = this.aim; turn = 30; const v = b.velocity; vx = Math.sin(this.aim) * this.lv; vz = Math.cos(this.aim) * this.lv; if (this.t > 0.06 && !this.bit) { const reach = d.r + 0.75; for (const t of [hero, ...(this.goal && foc === this.goal ? [this.goal] : [])]) { if (this.bit || t.dead) continue; const q = Math.hypot(t.pos.x - p.x, t.pos.z - p.z); if (q < reach + t.radius && Math.abs(t.pos.y - p.y) < 1.7) { const r = t.receive({ damage: d.dmg * (t === hero ? g.diff.dmg : 0.42), poise: this.kind === 'brute' ? 60 : 12, knock: this.kind === 'brute' ? 11 : 5, cause: this.kind === 'brute' ? 'You stood where the big one landed.' : 'It crouched before it leapt. That was your moment.' }, a); if (r !== 'evaded') this.bit = true; } } }
      if ((b.grounded && this.t > 0.16) || this.t > 1.4) { if (this.kind === 'brute') { g.ctx.fx.particles('shock', p); g.ctx.fx.shake(0.3 * clamp(1.4 - a.distanceTo(hero) / 14)); g.ctx.audio.play('slam', { pos: p, vol: 0.8 }); if (!this.bit && a.distanceTo(hero) < 3.1 && Math.abs(hero.pos.y - p.y) < 0.7) hero.receive({ damage: d.dmg * 0.7 * g.diff.dmg, poise: 40, knock: 8, cause: 'You stood where the big one landed.' }, a); } this.go('land'); v.x *= 0.3; v.z *= 0.3; } }
    else if (this.st === 'land') { face = a.yaw; this.crouch = 1 - clamp(this.t / 0.5); if (this.t > (this.kind === 'brute' ? 1.1 : 0.7)) { this.rest = R.range(...d.rest); this.go('back'); } }
    if (this.st !== 'wind' && this.st !== 'land') { this.crouch = damp(this.crouch, 0, 10, dt); this.glow = damp(this.glow, 0, 8, dt); }
    if (a.staggered) { vx = vz = 0; } a.yaw = dampAngle(a.yaw, face, turn, dt); const v = b.velocity, k = b.grounded ? 12 : 3; if (this.st !== 'leap' || b.grounded === false && this.t < 0.02) { v.x = damp(v.x, vx + a.knock.x, k, dt); v.z = damp(v.z, vz + a.knock.z, k, dt); } else { v.x = vx; v.z = vz; }
    if (b.grounded && b.touchingWall && this.st === 'back' && dist > 3) { b.jump(7); } b.move(dt, { gravity }); a.pos.copy(p); this.gait += Math.hypot(v.x, v.z) * dt; this.air = b.grounded ? 0 : 1;
    if (g.waterAt(p.x, p.z) > p.y + 0.9 || p.y < this.home.y - 30) { a.dead = true; this.die(); }
  }
  go2leap(face, dist) { this.st = 'leap'; this.t = 0; this.aim = this.actor.yaw + clamp(wrapAngle(face - this.actor.yaw), -0.3, 0.3); this.lv = clamp(dist * 1.75, 4, this.d.leap + 2.5); this.bit = false; this.body.jump(this.kind === 'brute' ? 7.4 : 5.2); this.g.ctx.audio.play('sword_whoosh', { pos: this.body.position, rate: 0.7, vol: 0.6 }); this.g.holdToken(this, 0.8); }
  spit(foc) { const from = this.body.position.clone().setY(this.body.position.y + 1.1), to = foc.pos.clone().setY(foc.pos.y + 1), v = (foc === this.g.player.actor ? this.g.player.body.velocity : V()), T = from.distanceTo(to) / 15; to.addScaledVector(_d.set(v.x, 0, v.z), T * 0.55); const vel = to.sub(from).divideScalar(Math.max(T, 0.2)); vel.y += 0.5 * 4 * T; this.g.bolts.fire({ pos: from, vel, radius: 0.24, gravity: 4, life: 3.5, owner: this.actor, attack: { damage: this.d.dmg * this.g.diff.dmg, poise: 10, knock: 3, cause: 'The bolt was slow. Step aside, or cut in close.' } }); this.g.ctx.audio.play('zap', { pos: from, vol: 0.55, rate: 1.3 }); }
  remove() { this.g.world.removeBody(this.body); }
}
export const makeBolts = (g) => new Projectiles({ scene: null, world: g.world, onImpact: (i) => { g.ctx.fx.particles('storm', i.point, { count: 12 }); g.ctx.audio.play('zap', { pos: i.point, vol: 0.4, rate: 1.6 }); } });
