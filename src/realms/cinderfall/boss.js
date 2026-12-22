// The Tithe King. A two-phase duel: he taxes what he hits, needs two clean parries before he opens, and sets his hoard alight at half health.
import * as THREE from 'three';
import { clamp } from '../../engine/index.js';
import { Foe } from './foes.js';
import { ARENA } from './layout.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), BARKS = ['Your interest is noted.', 'Rounded up.', 'A processing fee.', 'Late. Again.', 'I keep every receipt.'];
export class King extends Foe {
  reset() { super.reset(); this.taken = 0; this.turned = false; this.introT = 0; this.posed = false; this.air = false; this.lift = 0; this.castN = 0; }
  sense() {}
  begin(first) { this.set('intro'); this.first = first; this.aware = true; this.lastSeen = this.g.now; this.anim.play('brute_idle', { fade: 0.2 }); this.introT = first ? 3.2 : 0.9; if (first) { this.g.ctx.audio.play('boss_intro'); this.g.ctx.time.after(0.5, () => this.g.ctx.ui.title('The Tithe King', 'He counted the city until it was gone')); this.g.ctx.time.after(1.2, () => this.g.say('The Tithe King', 'You are in arrears.')); } }
  special(dt) {
    const g = this.g, s = this.state; if (s === 'intro') { if (this.first && this.once('roar', 1.5)) { this.anim.play('brute_roar', { fade: 0.2, speed: 1.25 }); } if (this.first && this.once('sound', 2.1)) { g.ctx.audio.play('boss_roar', { pos: this.pos }); g.ctx.fx.shake(0.5); } this.face(g.player.pos, 2, dt); if (this.t > this.introT) { this.set('engage'); this.cool = 0.4; } return; }
    if (this.phase === 1 && this.actor.hp < this.actor.maxHp * 0.52 && !this.dead && !['held', 'phase', 'stagger'].includes(s) && !(s === 'attack' && !this.mv.done)) { this.phase = 2; g.director.release(this); this.set('phase'); this.air = false; this.lift = 0; this.actor.iframes(2.7); this.actor.poise = this.actor.maxPoise; this.parriedN = 0; this.anim.stopUpper(0.1); this.anim.play('brute_roar', { fade: 0.18, force: true }); g.say('The Tithe King', 'Then burn with the rest of it.'); g.onPhase?.(this); }
    if (s === 'phase') { this.face(g.player.pos, 1.5, dt); if (this.once('blast', 0.85)) { const fx = g.ctx.fx; g.ctx.audio.play('boss_roar', { pos: this.pos, rate: 0.9 }); g.ctx.audio.play('explosion', { pos: this.pos, vol: 0.8 }); fx.shake(0.8); fx.flash(0xff8a40, 260, 0.35); fx.particles('shock', V().copy(this.pos).setY(this.pos.y + 0.1), { scale: 2.2 }); fx.particles('embers', V().copy(this.pos).setY(this.pos.y + 1.4), { count: 60, power: 2.5 }); g.env.setHeat(1); const p = g.player, d = this.near; if (d < 6) p.actor.knock.add(V().subVectors(p.pos, this.pos).setY(0).normalize().multiplyScalar(13 * (1 - d / 8))); } if (this.t > 2.35) { this.set('engage'); this.cool = 0; this.lastMove = null; if (this.near > 5) this.queue = 'windfall'; } }
  }
  engage(dt) { if (this.queue) { const q = this.queue; this.queue = null; return this.start(q); } super.engage(dt); }
  /** The King strolls. Running is for debtors: he only hurries when you do. */
  ring(dt, d) { const s = this.spec.speed; this.spec.speed = d > 7 ? s : s * 0.72; super.ring(dt, d); this.spec.speed = s; }
  onAttackTick(dt, m, ct) {
    const g = this.g, p = g.player, W = m.windup, hot = this.phase > 1;
    if (m.leap) { const a0 = 0.52, a1 = 1.08; if (ct >= a0 && !this.jump) { this.jump = { a: V().copy(this.pos), b: null }; this.air = true; } if (this.jump) { const J = this.jump; if (!J.b || ct < a0 + 0.24) { const to = V().copy(p.pos).addScaledVector(V(p.body.velocity.x, 0, p.body.velocity.z), 0.18), dx = to.x - J.a.x, dz = to.z - J.a.z, l = Math.hypot(dx, dz) || 1, k = Math.max(0, l - 1.3) / l, A = ARENA.king; J.b = V(clamp(J.a.x + dx * k, A.min[0] + 1.4, A.max[0] - 1.4), this.g.world.groundAt(J.a.x + dx * k, J.a.z + dz * k, 9)?.point.y ?? 6, clamp(J.a.z + dz * k, A.min[1] + 5.5, A.max[1] - 1.4)); } const k = clamp((ct - a0) / (a1 - a0)), e = k * k * (3 - 2 * k); this.body.position.lerpVectors(J.a, J.b, e); this.lift = Math.sin(k * Math.PI) * 1.5; if (k >= 1) { this.air = false; this.lift = 0; this.jump = null; m.leapDone = true; } } }
    if (m.cast) { const vols = hot ? 2 : 1; for (let v = 0; v < vols; v++) if (this.once('cast' + v, W + v * 0.42)) { m.done = true; const n = hot ? 5 : 3, base = Math.atan2(p.pos.x + p.body.velocity.x * 0.22 - this.pos.x, p.pos.z + p.body.velocity.z * 0.22 - this.pos.z); for (let i = 0; i < n; i++) g.hazards.coin(this, m, base + (i - (n - 1) / 2) * 0.2 + (v ? 0.1 : 0), 13.5); g.ctx.audio.play('coin_burst', { pos: this.pos }); g.ctx.audio.play('heavy_whoosh', { pos: this.pos, rate: 1.3 }); } }
    if (m.rain && this.once('rain', W)) { m.done = true; g.ctx.audio.play('boss_roar', { pos: this.pos, vol: 0.8 }); g.ctx.fx.shake(0.35); for (let i = 0; i < 7; i++) g.ctx.time.after(0.15 + i * 0.36, () => { if (this.dead || p.dead || this.gone) return; const lead = i % 2 ? 0.55 : 0; g.hazards.strike(V(p.pos.x + p.body.velocity.x * lead + (Math.random() - 0.5) * 0.8, p.pos.y, p.pos.z + p.body.velocity.z * lead + (Math.random() - 0.5) * 0.8), { delay: 1.0, radius: 1.6, dmg: 27, owner: this.actor }); }); }
    // phase two: his swings throw burning coin off the blade
    if (hot && (m.id === 'levy' || m.id === 'audit' || m.id === 'arrears') && this.once('crescent', W + 0.12)) g.hazards.wave(V().copy(this.pos), this.actor.yaw, { owner: this.actor, dmg: 21 });
    if (hot && (m.id === 'foreclose' || m.id === 'windfall') && this.once('burst', W + 0.35)) { const n = 5, a0 = this.R() * 6.28; for (let i = 0; i < n; i++) { const a = a0 + (i / n) * 6.283; g.hazards.strike(V(this.pos.x + Math.sin(a) * 4.4, this.pos.y, this.pos.z + Math.cos(a) * 4.4), { delay: 0.95, radius: 1.35, dmg: 24, owner: this.actor }); } }
  }
  start(id, chained) { this.jump = null; super.start(id, chained); }
  endAttack() { this.jump = null; this.air = false; this.lift = 0; super.endAttack(); }
  onStagger(k) { this.jump = null; this.air = false; this.lift = 0; super.onStagger(k); }
  onLanded(h, m) { if (h.result !== 'hit' && h.result !== 'stagger') return; const g = this.g, n = Math.min(g.run.cinders, Math.round(12 + g.run.cinders * 0.09)); if (n > 0) { g.addCinders(-n); this.taken += n; g.ctx.fx.particles('pickup', V().copy(g.player.pos).setY(g.player.pos.y + 1.2), { count: 8 }); g.ctx.ui.toast(`${n} cinders levied`); if (this.R() < 0.4) g.say('The Tithe King', BARKS[Math.floor(this.R() * BARKS.length)]); } void m; }
  critHit(d, by, p) { super.critHit(d, by, p); if (this.taken > 0) { this.g.addCinders(this.taken); this.g.ctx.ui.toast(`${this.taken} cinders taken back`); this.taken = 0; } this.g.ctx.fx.particles('pickup', p, { count: 24, power: 1.6 }); this.g.ctx.audio.play('coin_burst', { pos: p }); }
}
export class Warden extends Foe {
  sense() {} begin() { this.aware = true; this.lastSeen = this.g.now; this.set('alert'); }
  onHurt() { if (this.phase === 1 && this.actor.hp < this.actor.maxHp * 0.45) this.phase = 2; }
}

