// The Wayfarer: a state machine whose timings come from the clips themselves (anims.json), so what you see is what you can cancel.
import * as THREE from 'three';
import { CombatActor, CharacterMotor, WeaponSweep, moveToWorld, clamp, wrapAngle, lerp, approachAngle } from '../../engine/index.js';
import { PLAYER as P } from './tuning.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), _w = V(), _d = V();
/** Root displacement between two clip times from the `travel` table. */
export function travelBetween(meta, t0, t1) { const T = meta?.travel; if (!T) return 0; const at = (t) => { if (t <= T[0][0]) return T[0][1]; for (let i = 1; i < T.length; i++) if (t <= T[i][0]) { const a = T[i - 1], b = T[i]; return a[1] + ((b[1] - a[1]) * (t - a[0])) / (b[0] - a[0] || 1); } return T[T.length - 1][1]; }; return at(t1) - at(t0); }

export class Player {
  /** Hang a light off the hero. Near masonry it is drawn in and dimmed, or it would scorch the wall it hangs beside. */
  #studio(light, power, dx, dz, dt) { const o = _w.set(this.pos.x, this.pos.y + 1.5, this.pos.z), d = _d.set(dx, 1, dz), len = d.length(); d.divideScalar(len); const h = this.g.world.sphereCast(o, d, len, 0.9), k = h ? clamp(h.distance / len) : 1; light.userData.k = lerp(light.userData.k ?? k, k, Math.min(1, dt * 10)); light.position.copy(o).addScaledVector(d, len * light.userData.k); light.intensity = power * light.userData.k ** 1.5; }
  state = 'move'; t = 0; lock = null; sprinting = false; speedK = 0; levels = { vigor: 0, edge: 0, breath: 0 }; hasArt = false; flasks = 3; maxFlasks = 3; parrySpam = 0; lastParry = -9; grace = 0; combo = 0;
  constructor(g) {
    this.g = g; const { ctx, world, roster } = g, m = roster.model('wayfarer'); this.anim = m.anim; this.root = m.root; ctx.scene.add(this.root); this.meta = this.anim.meta;
    this.body = world.createBody({ radius: 0.34, height: 1.75 }); this.body.mass = 1.2; this.motor = new CharacterMotor(this.body, { accel: 46, decel: 58, turn: 15 }); this.actor = new CombatActor({ team: 'player', hp: P.hp, stamina: P.stamina, poise: 1e9, regen: P.regen, regenDelay: P.regenDelay, blockCut: 0.78, blockArc: 1.25, height: 1.75, radius: 0.32, ctx, name: 'Wayfarer' });
    const hand = this.anim.bone('weaponR'); this.hand = hand; this.blade = new WeaponSweep(this.actor, { node: hand, from: [0, P.blade[0], 0], to: [0, P.blade[1], 0], radius: P.bladeRadius, world }); this.trail = ctx.fx.trail(hand, { from: [0, 0.3, 0], to: [0, 0.98, 0], color: [2.4, 1.7, 0.9] });
    this.lamp = new THREE.PointLight(0xffb469, 7, 8, 1.7); ctx.scene.add(this.lamp); this.cool = new THREE.PointLight(0x9fb6e6, 9, 6.5, 1.5); this.rim = new THREE.PointLight(0xffb27a, 7, 5, 1.5); this.bossKey = new THREE.PointLight(0xffc890, 0, 11, 1.5); this.bossRim = new THREE.PointLight(0x8fb2ff, 0, 9, 1.5); ctx.scene.add(this.cool, this.rim, this.bossKey, this.bossRim); /* cool from behind the lens, warm from ahead: keeps the hero off the background */ this.lampBone = this.anim.bone('lantern') || this.root; ctx.player = this;
    this.anim.onFootstep = (f, sp) => { if (this.body.grounded) ctx.audio.play('step_' + (this.body.surface || 'stone'), { pos: this.body.position, vol: 0.22 + sp * 0.06 }); }; this.#events();
  }
  get pos() { return this.body.position; } get yaw() { return this.motor.yaw; } get dead() { return this.actor.dead; }
  get busy() { return this.state !== 'move' && this.state !== 'block'; } get resting() { return this.state === 'rest'; }
  get drinking() { return this.state === 'drink' && this.t < 0.95; }
  applyLevels(full = false) { const a = this.actor, L = this.levels, hp = P.hp + L.vigor * P.level.vigor, st = P.stamina + L.breath * P.level.breath, k = a.hp / a.maxHp; a.maxHp = hp; a.maxStamina = st; a.hp = full ? hp : Math.min(hp, Math.max(a.dead ? 0 : 1, k * hp)); if (full) a.stamina = st; this.power = 1 + L.edge * P.level.edge; }
  #events() {
    const { ctx } = this.g, fx = ctx.fx, a = this.actor;
    a.events.on('hit', (i) => {
      this.g.onPlayerHurt?.(i); fx.impact('flesh', i.point, i.dir, 1.25); fx.pulse(0.55); fx.aberrate(0.007); ctx.audio.play('hurt', { vol: 0.7 }); fx.shove(-i.dir.x * 1.2, 0.8); this.#stopBlade(); if (a.dead) return; this.lastHit = i;
      const big = (i.attack.poise ?? 20) >= 50; this.#set('hurt'); this.big = big; this.anim.stopUpper(0.08); const front = Math.abs(a.angleTo(i.attacker?.pos || i.point)) < 1.7; this.anim.play(big ? 'stagger' : front ? 'hit' : 'hit_back', { fade: 0.05, force: true }); a.iframes(big ? 0.75 : P.hurtGrace, 0.01);
    });
    a.events.on('blocked', (i) => { fx.impact('block', i.point, i.dir, 1); this.anim.play('block_hit', { layer: 'upper', fade: 0.04, force: true, hold: false }); this.blockHit = 0.3; });
    a.events.on('guardbreak', (i) => { fx.impact('block', i.point, i.dir, 2); ctx.audio.play('guard_break', { pos: this.pos }); fx.shake(0.4); this.anim.stopUpper(0.05); this.#set('broken'); this.anim.play('parried', { fade: 0.06, force: true }); });
    a.events.on('parried', (i) => { const p = i.attacker ? V().lerpVectors(this.pos, i.attacker.pos, 0.45).setY(this.pos.y + 1.35) : i.point; fx.impact('parry', p, i.dir); ctx.time.slowmo(0.35, 260); this.g.camKick(-3); this.parrySpam = 0; a.stamina = Math.min(a.maxStamina, a.stamina + 18); this.parriedAt = a.now; this.g.stats.parries++; });
    a.events.on('evaded', (i) => { if (this.state === 'roll' && this.t < 0.2 && !this.perfect) { this.perfect = true; a.stamina = Math.min(a.maxStamina, a.stamina + 9); ctx.time.slowmo(0.55, 150); fx.particles('glint', V().copy(this.pos).setY(this.pos.y + 1), { scale: 1.2 }); ctx.audio.play('cloth', { vol: 0.9, rate: 1.4 }); this.g.stats.perfect++; } });
    a.events.on('death', (i) => { this.#stopBlade(); this.anim.stopUpper(0.1); this.#set('dead'); this.anim.play('death', { fade: 0.1, force: true }); this.g.onPlayerDeath(i); });
    a.events.on('dealt', (i) => { this.g.onDealt?.(i); });
    a.events.on('wasBlocked', () => { this.g.camKick(1); });
  }
  #set(s) { this.state = s; this.t = 0; this.fired = {}; this.actor.blocking = false; }
  #once(k, t) { if (this.t >= t && !this.fired[k]) { this.fired[k] = true; return true; } return false; }
  #stopBlade() { this.blade.end(); this.trail.stop(); }
  spawn(at, yaw, { rest = false } = {}) { this.actor.revive(); this.applyLevels(true); this.body.teleport(...at); this.motor.yaw = yaw; this.actor.pos.copy(this.pos); this.actor.yaw = yaw; this.lock = null; this.anim.stopUpper(0.01); this.#stopBlade(); this.#set(rest ? 'rest' : 'move'); if (rest) this.anim.play('rest', { fade: 0.01, force: true }); else { this.anim.play('getup', { fade: 0.01, force: true, speed: 1.5 }); this.#set('rise'); } this.lamp.intensity = 7; }
  rest() { this.#set('rest'); this.#stopBlade(); this.anim.play('rest_in', { fade: 0.2, onEnd: () => { if (this.state === 'rest') this.anim.play('rest', { fade: 0.2 }); } }); }
  stand() { if (this.state !== 'rest') return; this.#set('rise'); this.anim.play('getup', { fade: 0.2, speed: 1.6 }); }
  interact() { this.#set('use'); this.anim.play('interact', { fade: 0.12, speed: 1.25 }); }
  hold(s = 'cut') { this.#set(s); }
  free() { this.#set('move'); }

  // ---- per tick
  update(dt) {
    const { g, actor: a, anim, body } = this, { ctx } = g, inp = ctx.input; this.t += dt; a.update(dt); this.grace -= dt; this.parrySpam = Math.max(0, this.parrySpam - dt * 0.9); this.blockHit = Math.max(0, (this.blockHit || 0) - dt);
    if (inp.device === 'touch' || inp.device === 'pad') this.aimAssist = 1.25; else this.aimAssist = 1;
    const wish = moveToWorld(inp.move, g.cam.yaw, _w), stick = Math.min(1, wish.length()); let face = null, speed = 0; this.stick = stick; const lk = this.lock, S = this.state; this.g.updateLock(dt);
    const free = S === 'move' || S === 'block', can = (t) => this.t >= t;
    // --- choose actions
    if (free && !a.staggered) this.#actions(inp, wish, stick);
    else if (S === 'attack') { const m = this.am; if (can(m.next / this.rate) && this.#attackInput(inp, wish)) { /* chained */ } else if (can(m.cancel / this.rate)) this.#evade(inp, wish, stick) || this.#guard(inp) || (can(m.recover / this.rate) && (stick > 0.2 || this.t > m.duration / this.rate) && this.#toMove()); }
    else if (S === 'charge') this.#charge(inp, dt); else if (S === 'roll' || S === 'backstep') { const c = this.am.cancel / this.rate; if (can(c)) this.#attackInput(inp, wish) || this.#evade(inp, wish, stick) || this.#guard(inp) || this.#drink(inp) || ((stick > 0.2 || can(this.am.duration / this.rate)) && this.#toMove()); }
    else if (S === 'parry') { if (can(0.24) && inp.down('parry')) this.#block(); else if (can(0.4)) this.#attackInput(inp, wish) || this.#evade(inp, wish, stick) || (can(0.5) && this.#toMove()); else if (can(0.12) && a.parrying === false && this.parriedAt > a.now - 0.4) this.#attackInput(inp, wish) || this.#evade(inp, wish, stick); }
    else if (S === 'drink') { if (this.#once('gulp', 0.7)) { this.flasks--; a.heal(a.maxHp * P.flaskHeal); ctx.audio.play('flask', { pos: this.pos }); ctx.fx.particles('heal', V().copy(this.pos).setY(this.pos.y + 1.1)); this.g.stats.flasks++; } if (can(0.86)) this.#evade(inp, wish, stick) || this.#attackInput(inp, wish) || (can(1.12) && this.#toMove()); }
    else if (S === 'hurt') { const c = this.big ? 0.78 : 0.3; if (can(c)) this.#evade(inp, wish, stick) || this.#guard(inp) || (can(this.big ? 1.05 : 0.4) && this.#toMove()); }
    else if (S === 'broken') { if (can(1.25)) this.#evade(inp, wish, stick) || (can(1.4) && this.#toMove()); } else if (S === 'crit') this.#critTick(); else if (S === 'rise') { if (can(0.55)) this.#evade(inp, wish, stick) || this.#attackInput(inp, wish) || ((stick > 0.2 || can(0.72)) && this.#toMove()); } else if (S === 'use') { if (can(0.75)) this.#toMove(); }
    // --- movement for the (possibly new) state
    const st = this.state; this.sprinting = false;
    if (st === 'move' || st === 'block') {
      const sprint = st === 'move' && inp.down('sprint') && stick > 0.5 && a.stamina > 0 && !this.winded; if (sprint) { this.sprinting = true; if (g.inCombat) { if (!a.drain(P.sprintCost, dt)) this.winded = 0.8; } } this.winded = this.winded > 0 ? this.winded - dt : 0;
      speed = sprint ? P.sprint : st === 'block' ? P.blockSpeed : stick < 0.55 ? 1.9 : lk ? P.strafe : P.run; if (lk && !sprint) { const to = _d.set(lk.pos.x - this.pos.x, 0, lk.pos.z - this.pos.z).normalize(), f = stick ? wish.dot(to) / stick : 0; if (st === 'move') speed *= f > 0.6 ? 1.12 : f < -0.6 ? 0.84 : 1; face = Math.atan2(to.x, to.z); } wish.multiplyScalar(stick > 0.01 ? speed / Math.max(stick, 0.55) : 0); if (stick < 0.55 && stick > 0.01) wish.setLength(speed * stick * 1.6);
      a.blocking = st === 'block'; if (st === 'block' && !inp.down('parry')) { this.#toMove(); }
    } else if (st === 'drink') { wish.multiplyScalar(P.drinkSpeed); if (lk) face = this.#yawTo(lk.pos); }
    else { wish.set(0, 0, 0); face = this.motor.yaw; this.#rootMotion(dt, wish); if ((st === 'attack' || st === 'charge') && this.aimYaw !== null) { const hot = st === 'charge' ? 6 : this.t < this.am.hit[0] / this.rate ? 9 : 0; if (st === 'charge') this.aimYaw = this.#aim(moveToWorld(inp.move, g.cam.yaw, _d), stick); face = approachAngle(this.motor.yaw, this.aimYaw, hot * dt); this.motor.yaw = face; } if (st === 'crit' && this.victim) face = this.#yawTo(this.victim.pos); if ((st === 'roll') && this.rollYaw !== undefined) { face = this.rollYaw; } }
    wish.add(a.knock); const landed = this.motor.update(dt, wish, { face: face ?? (stick < 0.05 ? this.motor.yaw : null) }).landed; if (landed && body.fallSpeed > 5) { ctx.audio.play('land', { pos: this.pos }); ctx.fx.particles('dust', this.pos); }
    a.pos.copy(body.position); a.yaw = this.motor.yaw;
    // --- pose
    this.root.position.copy(body.position); this.root.position.y += body.smoothY; this.root.rotation.y = this.motor.yaw;
    if (st === 'move' || st === 'block' || st === 'drink') { const c = Math.cos(this.yaw), s = Math.sin(this.yaw), vx = body.velocity.x - a.knock.x, vz = body.velocity.z - a.knock.z; anim.locomotion({ x: vx * c - vz * s, z: vx * s + vz * c }, { names: { idle: 'sword_idle', walk: 'sword_walk', run: 'sword_run', sprint: 'sword_sprint' }, walk: 1.7, run: 4.4, sprint: 6.9 }); }
    if (this.state === 'block' && this.blockHit <= 0 && anim.currentUpper?.name !== 'block') anim.play('block', { layer: 'upper', fade: 0.1 }); else if (this.state !== 'block' && ['block', 'block_hit'].includes(anim.currentUpper?.name)) anim.stopUpper(0.12);
    anim.update(dt); this.root.updateMatrixWorld(true); this.#blade();
    this.lampBone.getWorldPosition(this.lamp.position); this.lamp.position.y += 0.15; this.lamp.position.addScaledVector(a.facing(_d), 0.35); { const y = g.cam.yaw, s = Math.sin(y), c = Math.cos(y); this.#studio(this.cool, 9, s * 2.2 - c * 1.5, c * 2.2 + s * 1.5, dt); this.#studio(this.rim, 7, -s * 1.3 + c * 1.2, -c * 1.3 - s * 1.2, dt); const b = g.fight, on = b && !b.gone ? 1 : 0, H = b?.actor.height || 2; this.bossKey.intensity += (15 * on - this.bossKey.intensity) * Math.min(1, dt * 2); this.bossRim.intensity += (20 * on - this.bossRim.intensity) * Math.min(1, dt * 2); if (on) { this.bossKey.position.set(b.pos.x + s * 2.6 - c * 1.8, b.pos.y + H + 0.5, b.pos.z + c * 2.6 + s * 1.8); this.bossRim.position.set(b.pos.x - s * 2 + c * 1.3, b.pos.y + H + 0.9, b.pos.z - c * 2 - s * 1.3); } }
  }
  #yawTo(p) { return Math.atan2(p.x - this.pos.x, p.z - this.pos.z); }
  #toMove() { this.#set('move'); this.combo = 0; return true; }
  #actions(inp, wish, stick) {
    if (this.#evade(inp, wish, stick) || this.#attackInput(inp, wish) || this.#drink(inp)) return; if (this.state === 'move') this.#guard(inp);
    if (inp.device !== 'kbm' ? inp.pressed('interact') : inp.pressed('interact')) this.g.interact();
  }
  #guard(inp) { if (inp.consume('parry', 150)) { if (!this.actor.spend(P.cost.parry)) return false; const D = this.g.diff, now = this.actor.now; const k = [1, 0.62, 0.36][Math.min(2, Math.floor(this.parrySpam))]; this.parrySpam = Math.min(3, this.parrySpam + 1); this.lastParry = now; this.#set('parry'); this.actor.parry(D.parry * k, 0.035); this.anim.stopUpper(0.05); this.anim.play('parry', { fade: 0.05, force: true, speed: 1.05 }); this.g.ctx.audio.play('sword_whoosh', { pos: this.pos, vol: 0.45, rate: 1.4 }); if (this.lock) this.motor.yaw = this.#yawTo(this.lock.pos); return true; } if (inp.down('parry') && this.state !== 'parry' && this.state !== 'block') { this.#block(); return true; } return false; }
  #block() { this.#set('block'); this.actor.blocking = true; }
  #drink(inp) { if (!inp.consume('heal', 150)) return false; if (this.flasks <= 0) { this.g.ctx.audio.play('error', { vol: 0.5 }); this.g.ctx.ui.toast('The flask is dry'); return false; } if (this.actor.hp >= this.actor.maxHp) return false; this.#set('drink'); this.anim.play('drink', { layer: 'upper', fade: 0.1, hold: false, force: true, speed: 1.05 }); this.g.ctx.audio.play('cloth', { pos: this.pos }); return true; }
  #evade(inp, wish, stick) {
    if (!inp.buffered('dodge', 180)) return false; const a = this.actor, back = stick < 0.2; if (!a.spend(back ? P.cost.backstep : P.cost.roll)) { inp.consume('dodge'); this.g.hud?.lowStamina(); return false; } inp.consume('dodge');
    const kind = back ? 'backstep' : 'roll'; this.#stopBlade(); this.#set(kind); this.perfect = false; this.am = this.meta[kind]; this.rate = 1.06; this.anim.stopUpper(0.06); this.anim.play(kind, { fade: 0.05, force: true, speed: this.rate }); if (!back) { this.rollYaw = Math.atan2(wish.x, wish.z); this.motor.yaw = this.rollYaw; } a.iframes(back ? 0.2 : this.g.diff.iframes, 0.03); this.g.ctx.audio.play('roll', { pos: this.pos, vol: back ? 0.5 : 0.85 }); if (!back) this.g.ctx.fx.particles('dust', this.pos, { count: 5 }); return true;
  }
  /** Nearest sensible target when not locked: whatever you are facing or pushing towards. */
  #aim(wish, stick) { if (this.lock) return this.#yawTo(this.lock.pos); const base = stick > 0.2 ? Math.atan2(wish.x, wish.z) : this.motor.yaw; let best = null, bs = 1e9; for (const e of this.g.foes) { if (e.dead || !e.active || e.down) continue; const d = Math.hypot(e.pos.x - this.pos.x, e.pos.z - this.pos.z); if (d > 3.4 * this.aimAssist || Math.abs(e.pos.y - this.pos.y) > 1.2) continue; const off = Math.abs(wrapAngle(this.#yawTo(e.pos) - base)); if (off > 1.0 * this.aimAssist) continue; const s = d + off * 2; if (s < bs) { bs = s; best = e; } } return best ? this.#yawTo(best.pos) : base; }
  #attackInput(inp, wish) {
    const a = this.actor, stick = this.stick;
    if (inp.buffered('item', 180)) { inp.consume('item'); if (!this.hasArt) return false; if (a.stamina < 20) { this.g.hud?.lowStamina(); return false; } a.spend(P.cost.art); this.#swing('art', { dmg: P.dmg.art, poise: P.poise.art, art: true }, wish, stick); this.g.ctx.audio.play('heavy_whoosh', { pos: this.pos, delay: 0.35 }); return true; }
    if (inp.buffered('heavy', 180)) { inp.consume('heavy'); if (!a.spend(12)) { this.g.hud?.lowStamina(); return false; } this.#set('charge'); this.aimYaw = this.#aim(wish, stick); this.anim.stopUpper(0.06); this.anim.play('heavy_charge', { fade: 0.1, force: true, speed: 1.15 }); return true; }
    if (!inp.buffered('attack', 200)) return false; inp.consume('attack'); if (this.#tryCritical()) return true;
    const dash = this.sprinting && this.state === 'move'; const chain = this.state === 'attack' && this.combo && !this.am.art; this.combo = dash ? 2 : chain ? (this.combo % 3) + 1 : 1; const id = 'attack' + this.combo; if (!a.spend(P.cost[id])) { this.g.hud?.lowStamina(); return false; }
    this.#swing(id, { dmg: dash ? P.dmg.dash : P.dmg[id], poise: dash ? P.poise.dash : P.poise[id], dash }, wish, stick); return true;
  }
  #swing(clip, o, wish, stick) { this.#stopBlade(); this.#set('attack'); this.am = { ...this.meta[clip], recover: this.meta[clip].recover ?? this.meta[clip].cancel, next: this.meta[clip].next ?? this.meta[clip].cancel, clip, ...o }; this.rate = clip === 'attack3' ? 1.04 : clip === 'art' ? 1.08 : 1.1; this.aimYaw = this.#aim(wish, stick); this.anim.stopUpper(0.06); this.anim.play(clip, { fade: 0.07, force: true, speed: this.rate }); this.prevClip = 0; this.g.ctx.audio.play(clip === 'attack3' || clip === 'heavy_release' ? 'heavy_whoosh' : 'sword_whoosh', { pos: this.pos, delay: Math.max(0, this.am.hit[0] / this.rate - 0.07) }); }
  #charge(inp) { const m = this.meta.heavy_charge, r = 1.15, held = inp.down('heavy'), t = this.t * r; if (this.#once('ready', m.full / r)) { this.g.ctx.fx.particles('glint', this.tip()); this.g.ctx.audio.play('ui_select', { vol: 0.5, rate: 0.7 }); } if ((!held && t >= m.ready) || this.t > 1.5) { const k = clamp((t - m.ready) / (m.full - m.ready)); this.actor.spend(P.cost.heavy - 12); const w = moveToWorld(inp.move, this.g.cam.yaw, V()); this.#swing('heavy_release', { dmg: lerp(P.dmg.heavyMin, P.dmg.heavyMax, k), poise: lerp(P.poise.heavyMin, P.poise.heavyMax, k), charged: k }, w, w.length()); if (k > 0.95) this.g.ctx.fx.light(this.tip(), 0xffb060, 14, 200); } }
  tip(out = V()) { return this.hand.localToWorld(out.set(0, 0.95, 0)); }
  #rootMotion(dt, wish) {
    const st = this.state; if (st === 'attack' || st === 'roll' || st === 'backstep') { const m = this.am, t1 = Math.min(this.t * this.rate, m.duration), t0 = Math.max(0, t1 - dt * this.rate); let d = travelBetween(m, t0, t1) * (st === 'roll' ? 1.16 : st === 'backstep' ? 1.25 : m.dash ? 2.1 : 1.15); if (st === 'attack') { const e = this.lock || null, gap = e ? Math.hypot(e.pos.x - this.pos.x, e.pos.z - this.pos.z) - e.actor.radius : 9; if (gap < 0.95) d *= 0.15; else if (e && gap < 2.8 && !m.art) d *= 1.35; } const y = st === 'roll' ? this.rollYaw : this.motor.yaw; wish.set(Math.sin(y), 0, Math.cos(y)).multiplyScalar(dt > 0 ? d / dt : 0); if (dt > 0) { this.body.velocity.x = wish.x; this.body.velocity.z = wish.z; } }
    else if (st === 'hurt' && this.big) { const d = travelBetween(this.meta.stagger, this.t - dt, this.t); wish.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)).multiplyScalar(d / Math.max(dt, 1e-4)); }
  }
  // ---- blows
  #blade() {
    if (this.state !== 'attack') return; const m = this.am, h0 = m.hit[0] / this.rate, h1 = m.hit[1] / this.rate, b = this.blade; if (this.t >= h0 && this.t < h1 && !b.active && !this.fired.swung) { this.fired.swung = true; b.begin({ damage: m.dmg * this.power, poise: m.poise, knock: m.clip === 'attack3' || m.clip === 'heavy_release' ? 4.2 : 2.1, stamina: m.dmg * (m.clip === 'heavy_release' ? 1.3 : 0.7), hitstop: m.clip === 'heavy_release' ? 135 : m.clip === 'attack3' ? 115 : 74, kind: m.clip, light: m.clip.startsWith('attack') }); this.trail.start(); if (m.art) this.g.artBurst?.(); }
    if (b.active) { for (const h of b.update(this.g.targets)) this.g.onBlow(h, m); if (b.onWall && !this.fired.wall && this.t > h0 + 0.02) { this.fired.wall = true; if (b.onWall.point) this.g.ctx.fx.impact('stone', b.onWall.point, V().copy(b.onWall.normal).negate()); } if (this.t >= h1) this.#stopBlade(); }
  }
  #tryCritical() {
    let best = null, bd = 1e9; for (const e of this.g.foes) { if (e.dead || !e.active || e.down || Math.abs(e.pos.y - this.pos.y) > 0.8) continue; const d = this.actor.distanceTo(e.actor), off = Math.abs(this.actor.angleTo(e.pos)), open = e.critOpen; const behind = !e.aware && Math.abs(e.actor.angleTo(this.pos)) > 1.9; if (!(open || behind) || d > (open ? 2.5 : 1.7) + e.actor.radius || off > (this.lock === e ? 3 : 1.5)) continue; if (d < bd) { bd = d; best = e; best.critKind = open || 'ambush'; } }
    if (!best) return false; this.#stopBlade(); this.#set('crit'); this.victim = best; this.anim.stopUpper(0.05); this.anim.play('critical', { fade: 0.08, force: true, speed: 1.15 }); this.actor.iframes(1.75); best.grab(1.75); this.g.stats.crits++; this.g.critCam?.(best); return true;
  }
  #critTick() {
    const m = this.meta.critical, e = this.victim, r = 1.15, base = e.critKind === 'parry' ? P.dmg.crit : e.critKind === 'ambush' ? P.dmg.ambush : P.dmg.broken; const want = 0.92 + e.actor.radius, d = this.actor.distanceTo(e.actor) || 1; if (this.t < 0.4) { const k = Math.min(1, 0.22) * (want - d); _d.set(this.pos.x - e.pos.x, 0, this.pos.z - e.pos.z).divideScalar(d); this.body.position.addScaledVector(_d, k * 0.5); }
    const stab = (f, k) => { const p = V().lerpVectors(this.pos, e.pos, 0.6).setY(this.pos.y + 1.25), dir = V().subVectors(e.pos, this.pos).setY(0).normalize(); this.g.ctx.fx.impact('flesh', p, dir, k); this.g.ctx.audio.play('critical', { pos: p, vol: 0.6 + k * 0.2 }); this.g.camKick(-4 * k); e.actor.staggered = Math.max(e.actor.staggered, 0.01); e.critHit(base * this.power * f, this.actor, p); };
    if (this.#once('a', m.hit[0] / r)) stab(0.35, 0.9); if (this.#once('b', m.hit2[0] / r)) { stab(0.65, 1.6); this.g.ctx.time.slowmo(0.25, 320); this.g.ctx.fx.shake(0.45); } if (this.t >= m.cancel / r) this.#toMove();
  }
}
