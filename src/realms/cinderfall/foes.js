// Enemies: perception, spacing, attack tokens and swings with stretched, readable wind-ups. The Tithe King (boss.js) extends Foe.
import * as THREE from 'three';
import { CombatActor, WeaponSweep, arcHit, PathFollower, clamp, wrapAngle, approachAngle } from '../../engine/index.js';
import { FOES } from './tuning.js';
import { travelBetween } from './player.js';
import { RUNNER } from './speech.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), _a = V(), _b = V(), _c = V();
/** Wind-up curve: snap into the pose, hang there, then whip through. Share of the clip's anticipation reached at x (0..1). */
const wind = (x) => (x >= 1 ? 1 : x < 0.5 ? 0.8 * (1 - (1 - x / 0.5) ** 2.2) : 0.8 + 0.2 * ((x - 0.5) / 0.5) ** 2.4);

/** Hands out the right to attack. Keeps fights readable: a cap on attackers and a minimum gap between two blows landing. */
export class Director {
  holders = new Set(); blows = [];
  constructor(g) { this.g = g; }
  request(f) { if (this.holders.has(f)) return true; if (this.holders.size >= this.g.diff.tokens) return false; this.holders.add(f); f.tokenAt = this.g.now; return true; }
  release(f) { this.holders.delete(f); }
  clear(at) { const n = this.g.now; this.blows = this.blows.filter((b) => b.at > n - 0.3); return this.blows.every((b) => Math.abs(b.at - at) > 0.42); }
  book(f, at) { this.blows.push({ f, at }); }
  reset() { this.holders.clear(); this.blows = []; }
}

export class Foe {
  state = 'idle'; t = 0; aware = false; critOpen = false; cool = 0; eager = 0; dir = 1; active = false; alive = true; ringR = 3.5; ringT = 0; think = 0; lastSeen = -99; pi = 0; wait = 0; phase = 1; parriedN = 0; parriedLast = -99;
  constructor(g, spawn) {
    this.g = g; this.spawn = spawn; this.id = spawn.id; this.kind = spawn.kind; const s = (this.spec = FOES[spawn.kind]), { ctx, world, roster } = g; this.R = g.rng;
    const m = roster.model(spawn.kind, s); Object.assign(this, { anim: m.anim, root: m.root, scale: m.scale, fx: m.fx }); this.meta = this.anim.meta; ctx.scene.add(this.root);
    const height = s.height || 1.75 * (s.scale || 1), radius = s.radius || 0.36; this.body = world.createBody({ radius, height: Math.min(height, 2.4), step: 0.35 }); this.body.mass = s.boss === 'big' ? 14 : s.brute ? 4 : 2;
    this.actor = new CombatActor({ team: 'enemy', hp: s.hp, stamina: 58, regen: 22, regenDelay: 1.1, poise: s.poise, poiseReset: s.boss ? 7 : 4, blockCut: 0.94, blockArc: 1.05, staggerTime: s.boss === 'big' ? 1.6 : 0.8, height, radius: radius + 0.04, ctx, name: s.name }); this.actor.foe = this;
    const hand = this.anim.bone('weaponR'), L = s.len / m.scale; this.hand = hand; this.len = L; this.blade = new WeaponSweep(this.actor, { node: hand, from: [0, 0.05, 0], to: [0, L, 0], radius: s.brute ? 0.2 : 0.13, world }); this.trail = ctx.fx.trail(hand, { from: [0, L * 0.35, 0], to: [0, L * 0.98, 0], color: s.boss ? [2.6, 1.2, 0.4] : [1.3, 1.15, 0.95] });
    this.follow = new PathFollower(g.nav); this.vel = V(); this.#events(); this.reset(); this.names = s.brute ? { idle: 'brute_idle', walk: 'brute_walk', run: 'sword_run', sprint: 'sword_run' } : s.ranged ? { idle: 'idle', walk: 'walk', run: 'run', sprint: 'run' } : { idle: 'sword_idle', walk: 'sword_walk', run: 'sword_run', sprint: 'sword_sprint' };
    this.anim.onFootstep = (f, sp) => { if (this.near < 26) ctx.audio.play(s.brute ? 'stalker_step' : 'step_' + (this.body.surface || 'stone'), { pos: this.pos, vol: s.brute ? 0.35 : 0.25 + sp * 0.05, rate: s.brute ? 1.25 : 0.9 }); if (s.boss === 'big' && this.near < 12) ctx.fx.shake(0.03); };
  }
  get pos() { return this.body.position; } get dead() { return this.actor.dead; } get yaw() { return this.actor.yaw; } get attacking() { return this.state === 'attack'; }
  get D() { const d = this.g.diff, k = d[this.kind]; return k ? (this.dk?.of === d ? this.dk : (this.dk = { ...d, of: d, dmg: d.dmg * k.dmg, hp: d.hp * k.hp, windup: d.windup * k.windup, rest: d.rest * k.rest })) : d; }
  /** Seconds until the current attack lands (Infinity when none): used by bots and the lock-on ring. */
  get impactIn() { return this.state === 'attack' && !this.mv.done ? this.mv.windup - this.t : Infinity; }
  reset() {
    const s = this.spawn, a = this.actor; a.maxHp = this.spec.hp * this.D.hp; a.revive(); a.staggerKind = null; this.body.teleport(...s.at); this.body.solid = true; a.yaw = s.yaw || 0; a.pos.copy(this.pos); this.set('idle'); Object.assign(this, { aware: false, critOpen: false, cool: 0, eager: 0, phase: 1, parriedN: 0, pi: 0, lastMove: null, lastSeen: -99, gone: false, barT: 0 }); this.g.director.release(this); this.blade.end(); this.trail.stop(); this.fx.dissolve.value = 0; this.fx.flash.value = 0; this.root.visible = true; this.anim.stopUpper(0.01); this.root.rotation.set(0, a.yaw, 0); this.root.position.copy(this.pos); this.vel.set(0, 0, 0); this.cur.set(0, 0, 0); this.air = false; this.lift = 0; this.posed = false; this.leg = 0; this.jolt.set(0, 0, 0); this.sprung = false; this.spoke = false; this.down = !!s.corpse; if (this.down) { this.body.solid = false; this.anim.play('death', { fade: 0, force: true }); this.anim.update(3); }
  }
  jolt = V(); // the model rocks away from a blow; the body does not
  set(s) { this.state = s; this.t = 0; this.fired = {}; if (s !== 'attack') { this.blade.end(); this.trail.stop(); this.mv = null; } }
  once(k, t = 0) { if (this.t >= t && !this.fired[k]) { this.fired[k] = true; return true; } return false; }
  #events() {
    const a = this.actor, { ctx } = this.g, fx = ctx.fx, s = this.spec;
    a.events.on('hit', (i) => {
      this.fx.flash.value = 1; this.barT = 4; fx.impact(s.armoured || s.guard ? 'armor' : 'flesh', i.point, i.dir, clamp(i.damage / 24, 0.8, 2.2)); this.jolt.copy(i.dir).multiplyScalar(s.boss === 'big' ? 0.05 : clamp(i.damage / 200, 0.08, 0.24)); if (!this.aware) this.wake(true); if (a.dead) return;
      if (!this.attacking && this.state !== 'stagger' && this.state !== 'held' && !a.staggered && !i.attack.crit) this.anim.play('hit', { layer: 'upper', fade: 0.05, force: true, hold: false }); this.onHurt?.(i);
    });
    a.events.on('blocked', (i) => { this.barT = 4; fx.impact('block', i.point, i.dir, 0.9); this.anim.play('block_hit', { layer: 'upper', fade: 0.04, force: true, hold: false }); if (this.R() < 0.55) this.cool = Math.min(this.cool, 0.15); });
    a.events.on('guardbreak', (i) => { fx.impact('block', i.point, i.dir, 2); ctx.audio.play('guard_break', { pos: this.pos }); a.stamina = a.maxStamina; });
    a.events.on('stagger', ({ kind }) => this.onStagger(kind));
    a.events.on('wasParried', () => { this.g.onParry(this); });
    a.events.on('death', () => this.die());
  }
  onStagger(kind) {
    const s = this.spec, a = this.actor, big = s.brute; this.g.director.release(this); this.critOpen = false; this.anim.stopUpper(0.06);
    if (kind === 'parry' && s.parries > 1) { const n = this.g.now; this.parriedN = n - this.parriedLast < 16 ? this.parriedN + 1 : 1; this.parriedLast = n; if (this.parriedN < s.parries) { a.staggered = 0.95; a.poise = Math.max(20, a.maxPoise * 0.6); this.set('recoil'); this.anim.play('brute_stagger', { fade: 0.06, force: true, speed: 1.55 }); this.staggerFor = 0.95; return; } this.parriedN = 0; }
    const open = kind === 'parry' || kind === 'guardbreak' || s.boss === 'big' || s.boss === 'small'; this.set('stagger'); this.staggerKind = open ? (kind === 'parry' ? 'parry' : 'broken') : null; const clip = big ? 'brute_stagger' : open ? 'parried' : 'stagger', m = this.meta[clip]; this.staggerFor = open ? (big ? 2.1 : 1.75) : 0.85; a.staggered = this.staggerFor; this.anim.play(clip, { fade: 0.06, force: true, speed: open ? m.duration / (this.staggerFor + 0.15) : 1.15 }); if (open) { this.g.ctx.audio.play('guard_break', { pos: this.pos, vol: 0.8 }); this.g.ctx.fx.particles('ring', _a.copy(this.pos).setY(this.pos.y + 1.2).clone()); }
  }
  /** Notice the player. */
  wake(hurt = false) { if (this.aware || this.dead) return; if (this.down) { if (this.spawn.trap && !this.sprung && !hurt) return; this.aware = true; this.lastSeen = this.g.now; this.down = false; this.body.solid = true; this.set('rising'); this.anim.play('getup', { fade: 0.12, force: true, speed: 1.15 }); this.g.ctx.audio.play('gasp', { pos: this.pos, rate: 0.55, vol: 1 }); this.g.ctx.fx.particles('dust', this.pos.clone(), { count: 8 }); this.g.onAware?.(this); return; } this.aware = true; this.lastSeen = this.g.now; if (this.state === 'idle' || this.state === 'return') { if (this.spawn.ambush && !hurt) { this.set('engage'); this.eager = 1.4; this.g.ctx.audio.play('gasp', { pos: this.pos, rate: 0.7 }); } else this.set('alert'); } this.g.onAware?.(this); for (const f of this.g.foes) if (f !== this && !f.aware && !f.dead && f.active && !f.spawn.still && f.pos.distanceTo(this.pos) < 5.5) f.wakeIn = 0.35 + this.R() * 0.5; }
  sense(dt) {
    if (this.wakeIn > 0 && (this.wakeIn -= dt) <= 0) return this.wake(); const p = this.g.player; if (p.dead || p.resting || this.g.safe) return; if ((this.think -= dt) > 0) return; this.think = 0.12; const d = this.near, sight = this.spawn.sight || this.spec.sight; if (d > sight && (this.down || !(p.sprinting && d < 7))) return; if (Math.abs(p.pos.y - this.pos.y) > (this.spec.ranged ? 7 : 2.4)) return;
    const ang = Math.abs(this.actor.angleTo(p.pos)); if (!(d < 1.6 || ang < 1.15 || (p.sprinting && d < 7) || this.spawn.ambush || this.down)) return; if (this.sees()) this.wake();
  }
  sees() { const p = this.g.player; return this.g.world.lineOfSight(_a.copy(this.pos).setY(this.pos.y + 1.55), _b.copy(p.pos).setY(p.pos.y + 1.2)); }

  update(dt) {
    const g = this.g, p = g.player, a = this.actor; this.near = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) + Math.max(0, Math.abs(p.pos.y - this.pos.y) - 3); this.active = !this.gone && (this.near < 42 || this.spec.boss === 'big' && this.aware); this.root.visible = this.active; if (!this.active) { if (this.aware && !this.dead) this.reset(); return; }
    this.t += dt; a.update(dt); this.barT -= dt; this.fx.flash.value = Math.max(0, this.fx.flash.value - dt * 9); this.vel.set(0, 0, 0); this.want = null; const S = this.state;
    if (S === 'dead') this.#dying(dt); else if (S === 'rising') { this.face(p.pos, 5, dt); if (this.t > 0.92) { this.set('engage'); this.eager = 1.2; } } else if (S === 'idle') this.#idle(dt); else if (S === 'alert') { this.face(p.pos, 6, dt); if (this.once('cue')) { g.ctx.audio.play(this.spec.armoured ? 'armor_rattle' : 'gasp', { pos: this.pos, rate: this.spec.armoured ? 0.8 : 0.6, vol: 0.8 }); } if (this.t > 0.45) this.set('engage'); }
    else if (S === 'engage') this.engage(dt); else if (S === 'attack') this.#attack(dt); else if (S === 'return') this.#return(dt); else if (S === 'dodge') { const m = this.meta.backstep, d = travelBetween(m, this.t - dt, this.t) * 1.7; a.facing(_a); this.vel.copy(_a).multiplyScalar(d / Math.max(dt, 1e-4)); if (this.t > 0.46) { this.set('engage'); this.cool = 0.15 + this.R() * 0.3; } }
    else if (S === 'stagger' || S === 'recoil') { const sp = this.staggerFor; this.critOpen = S === 'stagger' && this.staggerKind && this.t > 0.12 && this.t < sp - 0.2 ? this.staggerKind : false; if (this.t > sp) { this.critOpen = false; a.staggered = 0; this.set('engage'); this.cool = 0.25 + this.R() * 0.4; } }
    else if (S === 'held') { if (this.t > this.holdFor) { a.staggered = 0; a.poise = a.maxPoise; this.set('engage'); this.cool = 0.7; } else a.staggered = Math.max(a.staggered, 0.1); }
    if (this.dead && S !== 'dead') return; this.special?.(dt);
    // guard is a stance, not a state: up whenever a shield bearer is not swinging
    const guard = this.spec.guard && this.aware && (this.state === 'engage' || this.state === 'alert') && !a.staggered && !p.dead; a.blocking = guard; if (guard && this.anim.currentUpper?.name !== 'block' && this.anim.currentUpper?.name !== 'block_hit' && this.anim.currentUpper?.name !== 'hit') this.anim.play('block', { layer: 'upper', fade: 0.15 }); else if (!guard && this.anim.currentUpper?.name === 'block') this.anim.stopUpper(0.1);
    const b = this.body, heavy = this.spec.boss === 'big' ? 0.12 : 0.8, c0 = this.cur; if (this.attacking || S === 'dodge') c0.copy(this.vel); else c0.lerp(this.vel, 1 - Math.exp(-9 * dt)); b.velocity.x = c0.x + a.knock.x * heavy; b.velocity.z = c0.z + a.knock.z * heavy;
    if (!this.air) b.move(dt); a.pos.copy(b.position); this.root.position.copy(b.position); this.root.position.y += b.smoothY + (this.lift || 0); if (this.jolt.lengthSq() > 1e-6) { this.root.position.add(this.jolt); this.jolt.multiplyScalar(Math.exp(-13 * dt)); } this.root.rotation.y = a.yaw;
    if (['idle', 'alert', 'engage', 'return'].includes(this.state) && !this.posed && !this.down) { const c = Math.cos(a.yaw), s = Math.sin(a.yaw), vx = c0.x, vz = c0.z, q = 1 / this.scale; this.anim.locomotion({ x: (vx * c - vz * s) * q, z: (vx * s + vz * c) * q }, { names: this.names, walk: 1.5, run: this.spec.brute ? 3.4 : 4.2, sprint: 6.8 }); }
    this.anim.update(dt); this.root.updateMatrixWorld(true); if (this.state === 'attack') this.#strike();
  }
  cur = V();
  face(p, rate, dt) { const a = this.actor; a.yaw = wrapAngle(approachAngle(a.yaw, Math.atan2(p.x - this.pos.x, p.z - this.pos.z), rate * dt)); }
  go(x, z, speed) { const l = Math.hypot(x, z) || 1; this.vel.set((x / l) * speed, 0, (z / l) * speed); }
  toward(p, speed, dt, straight) { if (straight) { this.go(p.x - this.pos.x, p.z - this.pos.z, speed); return; } const d = this.follow.update(dt, this.pos, p); if (this.follow.failed) { this.go(p.x - this.pos.x, p.z - this.pos.z, speed * 0.5); return; } this.vel.set(d.x * speed, 0, d.z * speed); if (Math.hypot(d.x, d.z) > 0.1) this.face(_c.copy(this.pos).add(d), 7, dt); }
  #idle(dt) { const P = this.spawn.patrol; this.sense(dt); if (this.down || this.state !== 'idle' || !P) return; if (this.wait > 0) { this.wait -= dt; return; } const q = _c.set(...P[this.pi % P.length]); if (Math.hypot(q.x - this.pos.x, q.z - this.pos.z) < 0.4) { this.pi++; this.wait = 1.2 + this.R() * 1.6; return; } this.go(q.x - this.pos.x, q.z - this.pos.z, 1.25); this.face(q, 3.5, dt); }
  #return(dt) { const h = _b.set(...this.spawn.at).clone(); this.sense(dt); if (this.state !== 'return') return; this.actor.hp = Math.min(this.actor.maxHp, this.actor.hp + this.actor.maxHp * 0.12 * dt); this.toward(h, 2.4, dt, false); if (Math.hypot(h.x - this.pos.x, h.z - this.pos.z) < 0.7 || this.t > 25) { this.reset(); } }
  giveUp() { this.aware = false; this.g.director.release(this); this.set('return'); this.think = 1.5; }

  // ---- spacing and choice
  pick(d) {
    const out = [], hug = this.hugT > 0.9; let sum = 0; for (const [id, m] of Object.entries(this.spec.moves)) { if (!m.w || (m.phase || 1) > this.phase) continue; const reach = m.range[1]; if (d < m.range[0] || d > reach + (m.lunge || 0) * 0.55) continue; let w = m.w; if (id === this.lastMove) w *= 0.3; if (this.eager > 0) w *= m.punish ? 5 : 0.6; if (m.hug) w *= hug ? 5 : 0.35; sum += w; out.push([id, w]); } let r = this.R() * sum; for (const [id, w] of out) if ((r -= w) <= 0) return id; return out[0]?.[0] || null;
  }
  engage(dt) {
    const g = this.g, p = g.player, s = this.spec, d = this.near, n = g.now; this.cool -= dt; this.eager -= dt; this.hugT = d < 1.7 + this.actor.radius ? (this.hugT || 0) + dt : 0; if ((this.seeT = (this.seeT || 0) - dt) <= 0) { this.seeT = 0.15; this.seen = this.sees(); this.clear = this.seen && g.world.lineOfSight(_a.copy(this.pos).setY(this.pos.y + 0.55), _b.copy(p.pos).setY(p.pos.y + 0.55)); if (this.seen) this.lastSeen = n; } const level = Math.abs(p.pos.y - this.pos.y) < 0.55;
    if (p.dead || g.safe) { g.director.release(this); if (this.t > 1.2) this.giveUp(); this.face(p.pos, 2, dt); return; }
    const home = Math.hypot(this.spawn.at[0] - this.pos.x, this.spawn.at[2] - this.pos.z); if (!s.boss && (n - this.lastSeen > 6 || home > 30)) return this.giveUp();
    // a drink or a whiff is an invitation
    if (p.drinking) { if (!this.judged) { this.judged = true; if (this.R() < this.D.punish && d < 8 && this.seen) this.eager = 1.1; } } else this.judged = false;
    if (p.state === 'attack' && p.t < 0.16) { if (!this.reacted) { this.reacted = true; if (s.dodge && d < 2.7 && this.R() < s.dodge && Math.abs(p.actor.angleTo(this.pos)) < 0.9) return this.sidestep(); } } else this.reacted = false;
    if (s.ranged) return this.#archer(dt, d);
    const hasTok = this.cool <= 0 || this.eager > 0 ? g.director.request(this) : false;
    if (hasTok) {
      if (level && this.seen) { const id = this.pick(d); if (id && Math.abs(this.actor.angleTo(p.pos)) < 1.0 && g.director.clear(n + s.moves[id].wind * this.D.windup)) return this.start(id); }
      const sp = s.speed * (d > 6 ? 1.25 : this.eager > 0 ? 1.3 : 1); if (d > 1.25 + this.actor.radius) this.toward(p.pos, sp, dt, level && this.clear); this.face(p.pos, 6, dt); if (n - this.tokenAt > 5) { g.director.release(this); this.cool = 0.6; } return;
    }
    if (!level || !this.clear) { if (d > 2.5 || !this.clear) this.toward(p.pos, s.speed * 0.9, dt, false); return; }
    this.ring(dt, d);
  }
  /** Circle, hold distance, hesitate: pressure without crowding. */
  ring(dt, d) {
    const s = this.spec, p = this.g.player; if ((this.ringT -= dt) <= 0) { this.ringT = 0.9 + this.R() * 1.6; this.ringR = s.ring[0] + this.R() * (s.ring[1] - s.ring[0]); this.hes = this.R() < 0.3 ? 0.4 + this.R() * 0.5 : 0; let bias = 0; for (const f of this.g.foes) if (f !== this && f.aware && !f.dead && f.active && f.pos.distanceTo(this.pos) < 3.4) bias += Math.sign(wrapAngle(Math.atan2(this.pos.x - p.pos.x, this.pos.z - p.pos.z) - Math.atan2(f.pos.x - p.pos.x, f.pos.z - p.pos.z))); this.dir = bias ? Math.sign(bias) : this.R() < 0.5 ? -1 : 1; } if (this.body.touchingWall) this.dir *= this.R() < 0.06 ? -1 : 1;
    this.face(p.pos, 7, dt); if ((this.hes -= dt) > 0) return; const dx = (this.pos.x - p.pos.x) / (d || 1), dz = (this.pos.z - p.pos.z) / (d || 1), rad = clamp((this.ringR - d) * 1.4, -1, 1), far = d > this.ringR + 3, sp = s.speed; const r = rad * sp * (far ? 1 : 0.62), t = far ? 0 : this.dir * sp * 0.4 * (1 - Math.abs(rad) * 0.5); this.vel.set(dx * r + dz * t, 0, dz * r - dx * t);
  }
  sidestep() { this.g.director.release(this); this.set('dodge'); this.anim.play('backstep', { fade: 0.05, force: true, speed: 1.05 }); this.actor.iframes(0.22, 0.02); this.g.ctx.audio.play('roll', { pos: this.pos, vol: 0.5 }); }
  #archer(dt, d) {
    const g = this.g, p = g.player; this.face(p.pos, 5, dt); const still = this.spawn.still; if (!still) { if (!this.seen) this.toward(p.pos, 2.4, dt, false); else if (d < 6 && d > 2.2 && !this.body.touchingWall) this.vel.set(((this.pos.x - p.pos.x) / d) * 2.6, 0, ((this.pos.z - p.pos.z) / d) * 2.6); }
    if (this.cool > 0 || !this.seen || Math.abs(this.actor.angleTo(p.pos)) > 0.5 || !g.director.request(this)) return; const id = d < 2.3 && Math.abs(p.pos.y - this.pos.y) < 0.6 ? 'stab' : 'shot', m = this.spec.moves[id]; if (g.director.clear(g.now + m.wind * this.D.windup)) this.start(id); else g.director.release(this);
  }

  // ---- attacks
  start(id, chained = false) {
    const m = this.spec.moves[id], meta = this.meta[m.clip], g = this.g, h = meta.hit || [m.shot ? meta.ready : meta.event, (m.shot ? meta.ready : meta.event) + 0.05]; const fast = this.phase > 1 ? 0.92 : 1; this.set('attack'); this.lastMove = id; this.combo = chained ? (this.combo || 0) + 1 : 0;
    this.mv = { ...m, id, meta, h0: h[0], h1: h[1], windup: m.wind * this.D.windup * fast, done: false }; g.director.holders.add(this); g.director.book(this, g.now + this.mv.windup); this.anim.stopUpper(0.08); this.entry = this.anim.play(m.clip, { fade: chained ? 0.16 : 0.13, force: true, speed: 0.001 });
    this.mv.follow = null; for (const [n, c] of m.next || []) if (this.combo < 3 && this.R() < c + (this.phase > 1 ? 0.12 : 0)) { this.mv.follow = n; break; } const red = m.tell === 'red'; if (!chained || red) g.ctx.audio.play(red ? 'warning' : this.spec.brute ? 'armor_rattle' : 'cloth', { pos: this.pos, vol: red ? 0.55 : 0.8, rate: red ? 0.8 : 1 });
  }
  #attack(dt) {
    const m = this.mv, g = this.g, p = g.player, a = this.actor, W = m.windup, t = this.t, d = this.near; if (!m) return; const ct = t < W ? m.h0 * wind(t / W) : m.h0 + (t - W), pt = t - dt < W ? m.h0 * wind(Math.max(0, t - dt) / W) : m.h0 + (t - dt - W); this.ct = ct; if (this.entry) { this.entry.time = Math.min(pt, m.meta.duration - 0.002); this.entry.speed = dt > 0 ? (ct - pt) / dt : 0; }
    if (t < W * 0.82) this.face(p.pos, m.track, dt); else if (t < W) this.face(p.pos, m.track * 0.28, dt);
    if (m.tell === 'red' && this.once('tell2', W - 0.2)) g.ctx.fx.particles('flash', this.tip(V()), { scale: 0.9, color: [[7, 0.7, 0.2], [3, 0.1, 0.05]] });
    if (this.once('tell', W - 0.36)) { const tip = this.tip(V()); if (m.tell === 'red') { g.ctx.fx.particles('flash', tip, { scale: 1.1, color: [[7, 0.7, 0.2], [3, 0.1, 0.05]] }); g.ctx.fx.light(tip, 0xff3018, 18, 260); } else g.ctx.fx.particles('glint', tip, { scale: this.spec.brute ? 1.5 : 1 }); }
    // close the gap late in the wind-up, so distance is a tool but not a cheat
    let v = dt > 0 ? (travelBetween(m.meta, pt, ct) * (m.meta.travelUnit ? 0 : this.scale)) / dt : 0; if (m.lunge && t > W * 0.55 && t < W) { const own = travelBetween(m.meta, ct, m.h1) * this.scale, reach = m.range[1] * 0.62 + 0.2, need = clamp(d - own - reach, 0, m.lunge); v += Math.min(need / Math.max(W - t, 0.05), m.lunge / (W * 0.3)); } if (d < 0.75 + this.actor.radius && v > 0) v *= 0.1; if (!m.leap) { a.facing(_a); this.vel.copy(_a).multiplyScalar(v); }
    this.onAttackTick?.(dt, m, ct); if (this.state !== 'attack') return;
    if (m.follow && ct >= (m.meta.next ?? m.h1 + 0.28)) { const f = this.spec.moves[m.follow]; if (!p.dead && d < f.range[1] + (f.lunge || 0) + 0.8 && Math.abs(a.angleTo(p.pos)) < 1.7) return this.start(m.follow, true); m.follow = null; } if (ct >= m.meta.duration * (this.spec.boss ? 0.93 : 0.96)) this.endAttack();
  }
  endAttack() { const r = this.spec.rest, k = this.D.rest * (this.phase > 1 ? 0.75 : 1); this.set('engage'); this.cool = (r[0] + this.R() * (r[1] - r[0])) * k; this.g.director.release(this); this.eager = 0; if (this.R() < 0.35) this.ringT = 0; }
  /** Point the camera and lock ring look at. */
  aim(out) { return out.copy(this.root.position).setY(this.root.position.y + this.actor.height * 0.62); }
  tip(out) { return this.hand.localToWorld(out.set(0, this.len * 0.9, 0)); }
  payload(m, k = 1) { return { damage: m.dmg * this.D.dmg * k, poise: m.poise ?? 25, knock: this.spec.brute ? 5 : 3, parryable: m.tell !== 'red', blockable: m.tell !== 'red', stamina: m.dmg * 0.95, hitstop: this.spec.brute ? 95 : 65, kind: m.id, foe: this }; }
  #strike() {
    const m = this.mv; if (!m) return; const g = this.g, W = m.windup, len = m.h1 - m.h0, fx = g.ctx.fx;
    if (m.shot) { if (this.once('loose', W)) { m.done = true; g.hazards.arrow(this, m); this.anim.play('bow_release', { fade: 0.03, force: true }); this.entry = null; } if (this.t > W + 0.55) this.endAttack(); return; } if (m.cast || m.rain) return;
    if (this.once('whoosh', W - 0.09)) g.ctx.audio.play(this.spec.brute ? 'heavy_whoosh' : 'sword_whoosh', { pos: this.pos, rate: this.spec.brute ? 0.85 : 0.95 });
    if (this.once('go', W)) { if (m.arc) { for (const h of arcHit(this.actor, [g.player.actor], this.payload(m), { range: m.arc[0], angle: m.arc[1] })) this.landed(h, m); } else { this.blade.begin(this.payload(m)); this.trail.start(); } m.done = true; }
    if (this.blade.active) { for (const h of this.blade.update([g.player.actor])) this.landed(h, m); if (this.blade.onWall && this.once('wall')) fx.impact('stone', this.blade.onWall.point, V().copy(this.blade.onWall.normal).negate()); if (this.t >= W + len) { this.blade.end(); this.trail.stop(); } }
    if (m.shock && this.state === 'attack' && this.once('shock', W + (m.meta.impact ?? m.h1) - m.h0)) this.shock(m);
  }
  shock(m) { const g = this.g, fx = g.ctx.fx, p = m.leap ? V().copy(this.pos) : V().copy(this.pos).addScaledVector(this.actor.facing(_a), this.spec.len * 0.85); fx.particles('shock', p.clone().setY(this.pos.y + 0.06), { scale: m.shock / 3 }); fx.decal('crack', p.clone().setY(this.pos.y + 0.02), undefined, m.shock); fx.shake(clamp(0.8 - this.near * 0.05, 0.1, 0.7)); g.ctx.audio.play('slam', { pos: p }); g.ctx.input.rumble(0.8, 0.5, 180); const pl = g.player; if (Math.hypot(pl.pos.x - p.x, pl.pos.z - p.z) < m.shock && Math.abs(pl.pos.y - this.pos.y) < 0.6 && !(this.hitP === this.combo + m.id && g.now - this.hitAt < 0.5)) pl.actor.receive({ ...this.payload(m, 0.6), from: p }, this.actor); }
  landed(h, m) { this.hitP = this.combo + m.id; this.hitAt = this.g.now; if (h.result === 'blocked') this.g.ctx.fx.shove(0.5, 0.3); this.onLanded?.(h, m); }

  // ---- being beaten
  grab(s) { this.set('held'); this.holdFor = s; this.critOpen = false; this.actor.staggerKind = null; this.actor.staggered = s; this.aware = true; this.anim.stopUpper(0.05); this.anim.play(this.spec.brute ? 'brute_stagger' : 'stagger', { fade: 0.08, force: true, speed: 0.55 }); }
  critHit(dmg, by, point) { if (this.dead) return; this.actor.staggerKind = null; this.actor.receive({ damage: dmg, poise: 0, parryable: false, blockable: false, hitstop: 100, crit: true, knock: 0.5 }, by, point); }
  die() { this.critOpen = false; this.g.director.release(this); this.set('dead'); this.body.solid = false; this.anim.stopUpper(0.05); this.deathClip = this.spec.brute ? 'brute_death' : 'death'; this.anim.play(this.deathClip, { fade: 0.08, force: true, speed: this.spec.brute ? 1.1 : 1.25 }); this.g.onFoeDeath(this); }
  #dying(dt) { const D = this.meta[this.deathClip].duration / 1.2, t0 = D * 0.72; if (this.t > t0) { const k = (this.t - t0) / 1.5; this.fx.dissolve.value = clamp(k); if ((this.puff = (this.puff || 0) - dt) <= 0 && k < 1) { this.puff = 0.12; const c = V((this.R() - 0.5) * 0.9, 0.25 + this.R() * 0.3, (this.R() - 0.5) * 0.9).add(this.pos); this.g.ctx.fx.particles('cinders', c, { count: 4 }); this.g.ctx.fx.particles('ash', c, { count: 5, power: 0.4 }); } if (k >= 1) { this.gone = true; this.root.visible = false; } } }
}
/** Carries the day's takings and will not fight for them. He bolts along `spawn.route`, spills coin when hit, and cowers where the route ends. */
export class Runner extends Foe {
  engage(dt) {
    const g = this.g, R = this.spawn.route, p = g.player, q = R[this.leg]; if (p.dead) { this.giveUp(); return; }
    if (q && !this.spoke) { this.spoke = true; g.say('Tithe Runner', RUNNER, 1800, 'runner', { pos: this.pos }); }
    if (q) { if (Math.hypot(q[0] - this.pos.x, q[2] - this.pos.z) < 0.7) { this.leg++; return; } this.toward(_c.set(...q).clone(), this.spec.speed * (this.near < 3 ? 1.08 : this.near > 11 ? 0.55 : 0.92), dt, false); if (this.R() < dt * 5) g.ctx.fx.particles('spark', V().copy(this.pos).setY(this.pos.y + 0.9), { count: 3, power: 0.35 }); return; }
    this.face(p.pos, 8, dt); if (!this.posed) { this.posed = true; this.anim.play('rest_in', { fade: 0.2, force: true }); }
  }
  onHurt() { this.posed = false; const g = this.g, n = 18; g.addCinders(n); g.ctx.fx.particles('pickup', V().copy(this.pos).setY(this.pos.y + 1.1), { count: 10, power: 1.3 }); g.ctx.audio.play('coin_burst', { pos: this.pos, vol: 0.6 }); }
}
