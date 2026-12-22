// Combat core: vitals, i-frames, parry/block, poise, capsule hurtboxes and swept weapons.
import * as THREE from 'three';
import { Emitter, clamp, wrapAngle } from './util.js';
import { segSeg } from './collision.js';
const V = () => new THREE.Vector3(); const _a = V(), _b = V(), _c = V(), _d = V(), _c1 = V(), _c2 = V();

/** Events (actor.events.on): hit, blocked, parried, evaded, stagger, guardbreak, death, heal, and on the attacker: dealt, wasBlocked, wasParried. */
export class CombatActor {
  events = new Emitter(); pos = V(); yaw = 0; now = 0; dead = false; blocking = false; staggered = 0; knock = V();
  #iUntil = -1; #parryFrom = 0; #parryTo = -1; #regenAt = 0; #poiseAt = 0;
  /** opts: team, hp, stamina, poise, regen (stamina/s), regenDelay, poiseReset (s), armor (0..1 damage cut), blockCut (0..1), blockArc (radians half), hurt: [{a:[x,y,z], b:[x,y,z], r, bone?:Object3D, part?:string, mult?:number}], ctx (for hitstop/god) */
  constructor({ team = 'enemy', hp = 100, stamina = 100, poise = 30, regen = 42, regenDelay = 0.55, poiseReset = 4, armor = 0, blockCut = 0.85, blockArc = 1.2, staggerTime = 0.7, hurt = null, height = 1.75, radius = 0.35, ctx = null, name = '' } = {}) {
    Object.assign(this, { team, hp, maxHp: hp, stamina, maxStamina: stamina, poise, maxPoise: poise, regen, regenDelay, poiseReset, armor, blockCut, blockArc, staggerTime, height, radius, ctx, name });
    this.hurt = (hurt || [{ a: [0, radius, 0], b: [0, height - radius, 0], r: radius }]).map((h) => ({ mult: 1, part: 'body', ...h, a: V().fromArray(h.a), b: V().fromArray(h.b), wa: V(), wb: V() }));
  }
  // --- vitals
  /** Souls rule: any stamina left lets you act; the bar may go below zero. */
  spend(cost) { if (this.stamina <= 0) return false; this.stamina = Math.max(this.stamina - cost, -20); this.#regenAt = this.now + this.regenDelay; return true; }
  /** Continuous drain (sprint, climb, glide). Returns false once empty. */
  drain(perSecond, dt) { this.stamina = Math.max(0, this.stamina - perSecond * dt); this.#regenAt = this.now + this.regenDelay; return this.stamina > 0; }
  heal(n) { if (this.dead) return; const h = Math.min(n, this.maxHp - this.hp); this.hp += h; this.events.emit('heal', { amount: h }); }
  revive() { this.dead = false; this.hp = this.maxHp; this.stamina = this.maxStamina; this.poise = this.maxPoise; this.staggered = 0; this.knock.set(0, 0, 0); this.#iUntil = this.#parryTo = -1; this.blocking = false; }
  /** Invulnerable for `s` seconds starting after `delay`. */
  iframes(s, delay = 0) { this.iFrom = this.now + delay; this.#iUntil = this.now + delay + s; }
  parry(window = 0.18, delay = 0) { this.#parryFrom = this.now + delay; this.#parryTo = this.now + delay + window; }
  get invulnerable() { return this.now >= (this.iFrom ?? 0) && this.now <= this.#iUntil; }
  get parrying() { return this.now >= this.#parryFrom && this.now <= this.#parryTo; }
  update(dt) {
    this.now += dt; if (this.dead) return;
    if (this.now >= this.#regenAt && this.stamina < this.maxStamina) this.stamina = Math.min(this.maxStamina, this.stamina + this.regen * (this.blocking ? 0.35 : 1) * dt);
    if (this.now >= this.#poiseAt && this.poise < this.maxPoise) this.poise = this.maxPoise;
    this.staggered = Math.max(0, this.staggered - dt); this.knock.multiplyScalar(Math.exp(-7 * dt));
  }
  // --- space
  /** World-space hurt capsules. Bone capsules use the bone's local space. */
  capsules() { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); for (const h of this.hurt) { if (h.bone) { h.wa.copy(h.a).applyMatrix4(h.bone.matrixWorld); h.wb.copy(h.b).applyMatrix4(h.bone.matrixWorld); } else for (const [l, w] of [[h.a, h.wa], [h.b, h.wb]]) w.set(this.pos.x + l.x * c + l.z * s, this.pos.y + l.y, this.pos.z - l.x * s + l.z * c); } return this.hurt; }
  facing(out = V()) { return out.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  /** Signed angle from this actor's facing to a point (0 = dead ahead). */
  angleTo(p) { return wrapAngle(Math.atan2(p.x - this.pos.x, p.z - this.pos.z) - this.yaw); }
  distanceTo(o) { const p = o.pos || o; return Math.hypot(p.x - this.pos.x, p.z - this.pos.z); }
  // --- damage
  /**
   * attack: { damage, poise=20, knock=0, stamina=damage*0.8 (block cost), parryable=true, blockable=true, unblockable alias, hitstop, kind:'slash'|'blunt'|'pierce'|'fire', source }
   * Returns 'ignored'|'evaded'|'parried'|'blocked'|'guardbreak'|'hit'|'stagger'|'kill'
   */
  receive(attack, attacker = null, point = null, hurt = null) {
    if (this.dead || (attacker && attacker.team === this.team && !attack.friendly)) return 'ignored';
    const from = attack.from || attacker?.pos || point || this.pos, dir = V().set(this.pos.x - from.x, 0, this.pos.z - from.z); if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1); dir.normalize();
    const info = { attack, attacker, target: this, point: point?.clone() || V().copy(this.pos).setY(this.pos.y + this.height * 0.6), dir, part: hurt?.part || 'body', damage: 0 };
    const time = this.ctx?.time || attacker?.ctx?.time, stop = (ms) => time?.hitstop(attack.hitstop ?? ms);
    if (this.invulnerable && !attack.ignoreIframes) { this.events.emit('evaded', info); return 'evaded'; }
    const ahead = Math.abs(this.angleTo(from)) <= this.blockArc;
    if (this.parrying && ahead && attack.parryable !== false && attacker) { time?.hitstop(attack.hitstop ?? 110); attacker.poise = 0; attacker.stagger(1.6, 'parry'); this.stamina = Math.min(this.maxStamina, this.stamina + 15); this.events.emit('parried', info); attacker.events.emit('wasParried', info); return 'parried'; }
    let dmg = attack.damage * (hurt?.mult ?? 1) * (1 - this.armor), result = 'hit';
    if (this.blocking && ahead && attack.blockable !== false && !this.staggered) {
      const cost = attack.stamina ?? attack.damage * 0.8; info.damage = dmg *= 1 - this.blockCut; this.stamina -= cost; this.#regenAt = this.now + this.regenDelay * 1.4; this.knock.addScaledVector(dir, (attack.knock || 0) * 0.5);
      if (this.stamina <= 0) { this.stamina = 0; this.blocking = false; this.stagger(1.3, 'guardbreak'); this.events.emit('guardbreak', info); result = 'guardbreak'; stop(90); } else { result = 'blocked'; this.events.emit('blocked', info); attacker?.events.emit('wasBlocked', info); stop(45); }
      if (!this.#god()) this.hp -= dmg; if (this.hp <= 0) return this.#die(info); return result;
    }
    if (this.staggered && this.staggerKind === 'parry' || this.staggerKind === 'guardbreak' && this.staggered) dmg *= attack.critMult ?? 1.25;
    info.damage = dmg; if (!this.#god()) this.hp -= dmg;
    this.knock.addScaledVector(dir, attack.knock || 0); this.poise -= attack.poise ?? 20; this.#poiseAt = this.now + this.poiseReset; this.#regenAt = Math.max(this.#regenAt, this.now + 0.25);
    stop(clamp(35 + attack.damage * 1.1, 40, 120));
    if (this.hp <= 0) { attacker?.events.emit('dealt', { ...info, result: 'kill' }); return this.#die(info); }
    if (this.poise <= 0) { this.poise = this.maxPoise; this.stagger(this.staggerTime, 'poise', info); result = 'stagger'; }
    info.result = result; this.events.emit('hit', info); attacker?.events.emit('dealt', info); return result;
  }
  stagger(seconds, kind = 'poise', info = null) { this.staggered = Math.max(this.staggered, seconds); this.staggerKind = kind; this.blocking = false; this.events.emit('stagger', { kind, seconds, info }); }
  #god() { return this.team === 'player' && this.ctx?.debug?.god; }
  #die(info) { this.hp = 0; this.dead = true; this.blocking = false; info.result = 'kill'; this.events.emit('hit', info); this.events.emit('death', info); return 'kill'; }
}

/** A blade: two points in the space of `node` (a bone or socket). Sweeps between frames, so fast swings never miss. */
export class WeaponSweep {
  active = false; #a0 = V(); #b0 = V(); #hit = new Set(); a = V(); b = V();
  /** node: Object3D, from/to: local [x,y,z] hilt and tip, radius: blade thickness (0.08-0.2 is generous but fair) */
  constructor(owner, { node = null, from = [0, 0, 0], to = [0, 1, 0], radius = 0.12, world = null } = {}) { Object.assign(this, { owner, node, radius, world }); this.from = V().fromArray(from); this.to = V().fromArray(to); }
  begin(attack) { this.attack = attack; this.active = true; this.#hit.clear(); this.#sample(this.#a0, this.#b0); this.onWall = false; }
  end() { this.active = false; }
  #sample(a, b) { if (this.node) { this.node.updateWorldMatrix(true, false); a.copy(this.from).applyMatrix4(this.node.matrixWorld); b.copy(this.to).applyMatrix4(this.node.matrixWorld); } else { const s = Math.sin(this.owner.yaw), c = Math.cos(this.owner.yaw), p = this.owner.pos; for (const [l, w] of [[this.from, a], [this.to, b]]) w.set(p.x + l.x * c + l.z * s, p.y + l.y, p.z - l.x * s + l.z * c); } }
  /** Call every tick after the animation has been applied. Returns [{target, result, point}]. Each target is hit once per begin(). */
  update(targets) {
    if (!this.active) return []; this.#sample(this.a, this.b); const out = [];
    const travel = Math.max(this.#a0.distanceTo(this.a), this.#b0.distanceTo(this.b)), n = Math.min(12, Math.max(1, Math.ceil(travel / (this.radius * 1.6 + 0.1))));
    for (const t of targets) {
      if (t === this.owner || t.dead || t.team === this.owner.team || this.#hit.has(t) || t.pos.distanceToSquared(this.owner.pos) > 100) continue;
      const caps = t.capsules(); let found = null;
      for (let i = 1; i <= n && !found; i++) { const k = i / n; _a.lerpVectors(this.#a0, this.a, k); _b.lerpVectors(this.#b0, this.b, k); for (const h of caps) { const r = h.r + this.radius; if (segSeg(_a, _b, h.wa, h.wb, _c1, _c2) <= r * r) { found = h; break; } } }
      if (!found) continue;
      if (this.world) { _c.copy(this.owner.pos).setY(this.owner.pos.y + 1.1); if (!this.world.lineOfSight(_c, _d.lerpVectors(found.wa, found.wb, 0.5))) continue; } // no hits through walls
      this.#hit.add(t); const point = V().lerpVectors(_c1, _c2, found.r > 0 ? 0.6 : 0.5); const result = t.receive(this.attack, this.owner, point, found); if (result === 'evaded' && this.attack.lingers) this.#hit.delete(t); if (result !== 'ignored') out.push({ target: t, result, point });
    }
    if (this.world && !this.onWall) { _d.subVectors(this.b, this.a); const l = _d.length(); const h = l > 0.01 && this.world.raycast(this.a, _d.divideScalar(l), l); if (h) this.onWall = h; } // read once for sparks
    this.#a0.copy(this.a); this.#b0.copy(this.b); return out;
  }
}
/** Instant cone test for simple attacks, slams and bites. angle = half arc in radians. */
export function arcHit(owner, targets, attack, { range = 2, angle = 0.8, height = 2.2, offsetYaw = 0 } = {}) { const out = []; for (const t of targets) { if (t === owner || t.dead || t.team === owner.team || Math.abs(t.pos.y - owner.pos.y) > height) continue; const d = owner.distanceTo(t); if (d - t.radius > range || (d > t.radius + 0.4 && Math.abs(wrapAngle(owner.angleTo(t.pos) - offsetYaw)) > angle)) continue; out.push({ target: t, result: t.receive(attack, owner), point: V().copy(t.pos).setY(t.pos.y + t.height * 0.6) }); } return out; }

/** Pooled arrows, coins and bolts. mesh: Object3D cloned per shot (optional). */
export class Projectiles {
  live = []; #pool = [];
  constructor({ scene, world, mesh = null, onImpact = null }) { Object.assign(this, { scene, world, mesh, onImpact }); }
  /** {pos, vel, radius, gravity, life, attack, owner, pierce} */
  fire({ pos, vel, radius = 0.1, gravity = 0, life = 4, attack, owner = null, pierce = false, data = null }) { const o = this.#pool.pop() || { mesh: this.mesh?.clone(), pos: V(), vel: V() }; o.pos.copy(pos); o.vel.copy(vel); Object.assign(o, { radius, gravity, life, attack, owner, pierce, data, hit: new Set() }); if (o.mesh) { o.mesh.position.copy(pos); o.mesh.lookAt(_a.copy(pos).add(vel)); this.scene.add(o.mesh); } this.live.push(o); return o; }
  update(dt, targets) {
    this.live = this.live.filter((o) => {
      o.vel.y -= o.gravity * dt; _d.copy(o.vel); const sp = _d.length(), step = sp * dt; _d.divideScalar(sp || 1); let end = (o.life -= dt) <= 0; const wall = this.world?.raycast(o.pos, _d, step + o.radius); const reach = wall ? wall.distance : step; _b.copy(o.pos).addScaledVector(_d, reach);
      for (const t of targets) { if (t === o.owner || t.dead || (o.owner && t.team === o.owner.team) || o.hit.has(t)) continue; const h = t.capsules().find((c) => segSeg(o.pos, _b, c.wa, c.wb, _c1, _c2) <= (c.r + o.radius) ** 2); if (!h) continue; o.hit.add(t); const point = _c1.clone(), result = t.receive({ from: o.pos.clone(), ...o.attack }, o.owner, point, h); if (result === 'evaded' || result === 'ignored') continue; this.onImpact?.({ target: t, result, point, normal: _d.clone().negate(), projectile: o }); if (!o.pierce) { end = true; break; } }
      if (wall && !end) { end = true; this.onImpact?.({ target: null, result: 'wall', point: wall.point, normal: wall.normal, surface: wall.surface, projectile: o }); }
      o.pos.addScaledVector(o.vel, dt); if (o.mesh) { o.mesh.position.copy(o.pos); o.mesh.lookAt(_a.copy(o.pos).add(o.vel)); }
      if (end) { o.mesh?.removeFromParent(); this.#pool.push(o); } return !end;
    });
  }
  clear() { for (const o of this.live) { o.mesh?.removeFromParent(); this.#pool.push(o); } this.live = []; }
}
