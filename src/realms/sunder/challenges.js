// The four relays: turned light, carried wind, held ground, drowned flame. Each owns its state and talks to the game through g.
import * as THREE from 'three';
import { CombatActor } from '../../engine/combat.js';
import { clamp, smoothstep as ss, wrapAngle, TAU } from '../../engine/util.js';
import * as L from './layout.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** Ruins. Mirrors throw whatever reaches them where they face; line them up from the lens to the relay. */
export class Mirrors {
  id = 'ruins'; path = []; done = false; solved = 0;
  constructor(g) { this.g = g; this.m = L.MIRRORS.map((m) => ({ ...m, pos: V(m.x, m.y, m.z), yaw: m.aim * Math.PI / 4, lit: false })); const r = L.relay('ruins'); this.rcv = { id: 'relay', pos: V(r.x, r.y + 2.4, r.z) }; this.from = V(L.EMITTER.x, L.EMITTER.y, L.EMITTER.z); this.trace(true); }
  /** One hop: what does light leaving `from` toward compass `dir` meet? */
  hop(from, dir, skip) { const [cx, cz] = L.COMPASS[dir], a0 = Math.atan2(cz, cx); let best = null, bd = 1e9; for (const n of [...this.m, this.rcv]) { if (n === skip) continue; const dx = n.pos.x - from.x, dz = n.pos.z - from.z, d = Math.hypot(dx, dz); if (d < 1 || d > 60 || Math.abs(wrapAngle(Math.atan2(dz, dx) - a0)) > 0.036) continue; if (d < bd) { bd = d; best = n; } }
    if (best) { const dv = best.pos.clone().sub(from), len = dv.length(); dv.normalize(); const h = this.g.world.raycast(from.clone().addScaledVector(dv, 0.7), dv, len - 1.3 - (best === this.rcv ? 1.4 : 0)); if (!h) return { to: best.pos.clone(), node: best }; return { to: h.point, node: null }; }
    const dv = V(cx, 0, cz), h = this.g.world.raycast(from.clone().addScaledVector(dv, 0.7), dv, 45); return { to: h ? h.point : from.clone().addScaledVector(dv, 45), node: null }; }
  trace(quiet) {
    const was = this.path.length; this.path = []; for (const m of this.m) m.lit = false; let from = this.from, dir = L.EMITTER.dir, skip = null; const seen = new Set();
    for (let i = 0; i < 9; i++) { const h = this.hop(from, dir, skip); this.path.push([from.clone(), h.to]); if (!h.node) break; if (h.node === this.rcv) { this.finish(quiet); break; } if (seen.has(h.node)) break; seen.add(h.node); h.node.lit = true; from = h.node.pos; dir = h.node.aim; skip = h.node; }
    if (!quiet && this.path.length > was) { this.g.ctx.audio.play('shrine', { vol: 0.5, rate: 1 + this.path.length * 0.08 }); }
  }
  finish(quiet) { if (this.done) return; this.done = true; if (!quiet) this.g.light('ruins'); }
  turn(m) { m.aim = (m.aim + 1) % 8; this.g.ctx.audio.play('lever', { pos: m.pos, vol: 0.7 }); this.g.ctx.fx.particles('dust', m.pos, { count: 4 }); this.trace(); }
  update(dt) { for (const m of this.m) m.yaw += wrapAngle(m.aim * Math.PI / 4 - m.yaw) * (1 - Math.exp(-12 * dt)); }
  interact(p) { if (this.done) return null; for (const m of this.m) if (Math.hypot(p.x - m.x, p.z - m.z) < 2.1 && Math.abs(p.y - m.y + 1.7) < 1.6) return { d: 0, label: 'Turn the mirror', fn: () => this.turn(m) }; return null; }
  state() { return { aims: this.m.map((m) => m.aim).join(''), hops: this.path.length }; }
}

/** Cliffs. Seven rings of wind, then the sea stack. */
export class Rings {
  id = 'cliffs'; i = 0; left = 0; on = false; charged = false; fails = 0; prev = V();
  constructor(g) { this.g = g; this.rings = L.RINGS.map((r) => ({ ...r, pos: V(r.x, r.y, r.z), pop: 0 })); this.rings.forEach((r, i) => { const a = i ? this.rings[i - 1].pos : V(L.LAUNCH.x, L.LAUNCH.y, L.LAUNCH.z), b = this.rings[i + 1]?.pos || V(L.STACK.x, L.STACK.y + 3, L.STACK.z); r.dir = b.clone().sub(a).setY(0).normalize(); }); }
  get done() { return this.g.lit('cliffs'); }
  update(dt) {
    const { g } = this, p = g.player.pos.clone().setY(g.player.pos.y + 1); for (const r of this.rings) r.pop = Math.max(0, r.pop - dt * 1.4); if (this.done) return;
    if (!this.charged) { const r = this.rings[this.i]; if (crossed(this.prev, p, r)) { r.pop = 1; this.i++; this.on = true; this.left = g.diff.ring; g.ctx.audio.play('pickup', { rate: 0.8 + this.i * 0.09 }); g.ctx.fx.particles('ring', r.pos, { scale: 3 }); g.player.cam.kick(5); if (g.player.mode === 'glide') g.player.air = Math.min(19, g.player.air + 2.4); g.player.actor.stamina = Math.min(g.player.actor.maxStamina, g.player.actor.stamina + 22);
        if (this.i >= this.rings.length) { this.charged = true; this.on = false; g.player.actor.stamina = g.player.actor.maxStamina; g.ctx.audio.play('shrine'); g.ctx.ui.toast('The wind is yours. Light the relay'); } }
      else if (this.on) { this.left -= dt; const b = g.player.body; if (this.left <= 0 || b.grounded || g.player.mode === 'swim') this.fail(); } }
    this.prev.copy(p);
  }
  fail() { this.on = false; this.i = 0; this.fails++; this.g.ctx.audio.play('ui_back'); this.g.ctx.ui.toast('The wind drops'); this.retry = this.g.now + 14; }
  back() { this.retry = 0; const l = L.LAUNCH, y = this.rings[0]; this.g.player.place(l.x - 4, L.heightAt(l.x - 4, l.z - 1) + 0.1, l.z - 1, Math.atan2(y.x - l.x, y.z - l.z)); this.g.player.actor.stamina = this.g.player.actor.maxStamina; this.g.ctx.audio.play('glider', { vol: 0.4 }); this.g.ctx.fx.flash(0xffffff, 200, 0.4); this.prev.copy(this.g.player.pos); }
  interact(p) { if (this.done) return null; if (this.retry > this.g.now && !this.on && Math.hypot(p.x - L.LAUNCH.x, p.z - L.LAUNCH.z) > 16) return { d: 3, label: 'Back to the launch', fn: () => this.back() }; const r = L.relay('cliffs'); if (Math.hypot(p.x - r.x, p.z - r.z) < 4.4 && Math.abs(p.y - r.y) < 3) return this.charged ? { d: 0, label: 'Give it the wind', fn: () => this.g.light('cliffs') } : { d: 1, label: 'Asleep. It wants the seven winds', fn: null }; return null; }
  state() { return { ring: this.i, on: this.on, charged: this.charged }; }
}
/** Did the segment a-b pass through a ring (or simply come very near its middle)? */
export function crossed(a, b, r) { const c = r.pos || r; if (Math.hypot(b.x - c.x, b.y - c.y, b.z - c.z) < r.r * 0.75) return true; if (!r.dir) return Math.hypot(b.x - c.x, b.y - c.y, b.z - c.z) < r.r; const da = (a.x - c.x) * r.dir.x + (a.z - c.z) * r.dir.z, db = (b.x - c.x) * r.dir.x + (b.z - c.z) * r.dir.z; if (da * db > 0 || Math.abs(da - db) > 6 || da === db) return false; const k = da / (da - db); return Math.hypot(a.x + (b.x - a.x) * k - c.x, a.y + (b.y - a.y) * k - c.y, a.z + (b.z - a.z) * k - c.z) < r.r; }

/** Forest. The relay takes time to wake and everything nearby objects. */
export class Defence {
  id = 'forest'; wave = -1; on = false; rest = 0; foes = []; tries = 0; from = 0; told = 1; bites = 0;
  constructor(g) { this.g = g; const r = L.relay('forest'); this.core = new CombatActor({ team: 'relay', hp: g.diff.core, poise: 1e9, radius: 1.8, height: 3.5, name: 'relay' }); this.core.pos.set(r.x, r.y + 0.9, r.z); this.core.events.on('hit', () => { this.hurt = 1; this.bites++; const k = this.core.hp / this.core.maxHp; if (k < 0.6 && this.told > 0.6 || k < 0.3 && this.told > 0.3) { this.told = k < 0.3 ? 0.3 : 0.6; g.ctx.ui.toast(k < 0.3 ? 'The relay is failing' : 'The relay cracks. Get between'); g.ctx.audio.play('warning', { vol: 0.8 }); } g.ctx.audio.play('hit_stone', { pos: this.core.pos }); g.ctx.fx.particles('sparks', this.core.pos.clone().setY(this.core.pos.y + 2), { count: 14 }); }); this.core.events.on('death', () => this.fail('The relay went dark', `${this.atCore} stormling${this.atCore === 1 ? ' was' : 's were'} biting it. The red marks go for the stone`)); }
  get done() { return this.g.lit('forest'); }
  start() { const { g } = this; this.on = true; this.tries++; if (g.diffId === 'nightmare') this.from = 0; this.wave = this.from - 1; this.told = 1; this.bites = 0; this.rest = 1.6; g.player.actor.heal(999); this.core.maxHp = g.diff.core; this.core.revive(); g.clearCamp('forest', this.core.pos, 40); g.setWay('forest', true); g.ctx.audio.play('warning'); g.ctx.ui.title('Hold', this.from ? `From wave ${this.from + 1}` : 'Red marks go for the relay. Stand between'); }
  spawn() { const { g } = this, W = g.diff.waves[this.wave], c = this.core.pos, kinds = [['stormling', W[0] || 0], ['spitter', W[1] || 0], ['brute', W[2] || 0]]; let n = 0; const base = g.rng() * TAU; for (const [k, c0] of kinds) for (let i = 0; i < c0; i++) { const a = base + (n++ / (W[0] + (W[1] || 0) + (W[2] || 0))) * TAU, rr = 14.5; const f = g.spawn(k, c.x + Math.cos(a) * rr, c.z + Math.sin(a) * rr, { goal: n % 2 ? this.core : null }); f.go('back'); f.rest = 1 + g.rng() * 1.5; this.foes.push(f); g.bolt(f.body.position.x, f.body.position.y, f.body.position.z, true); } g.ctx.ui.toast(`Wave ${this.wave + 1} of ${g.diff.waves.length}`); g.ctx.audio.play('thunder', { vol: 0.8 }); }
  update(dt) {
    const { g } = this; this.core.now += dt; this.hurt = Math.max(0, (this.hurt || 0) - dt * 2); if (!this.on) return; this.foes = this.foes.filter((f) => !f.actor.dead && !f.gone);
    if (Math.hypot(g.player.pos.x - this.core.pos.x, g.player.pos.z - this.core.pos.z) > 48) return this.fail('You left it alone');
    for (const f of this.foes) { const q = f.body.position, d = Math.hypot(q.x - this.core.pos.x, q.z - this.core.pos.z); if (d > 23 || Math.abs(q.y - this.core.pos.y) > 7) { const a = g.rng() * TAU, x = this.core.pos.x + Math.cos(a) * 13, z = this.core.pos.z + Math.sin(a) * 13; f.body.teleport(x, g.world.heightAt(x, z) + 0.1, z); f.home.y = f.body.position.y; f.rise = 0; g.bolt(x, f.home.y, z, true); } } // nobody hides
    if (!this.foes.length) { this.rest -= dt; const h = g.player.actor; if (this.wave >= 0) h.hp = Math.min(h.maxHp, h.hp + 22 * dt); // breath between waves
      if (this.rest <= 0) { this.wave++; this.rest = 2.2; if (this.wave >= g.diff.waves.length) { this.on = false; g.light('forest'); } else this.spawn(); } }
  }
  /** Foes that have picked the stone over you. */
  get raiders() { return this.foes.filter((f) => f.goal && !f.angry && !f.actor.dead); }
  get atCore() { return Math.max(1, this.raiders.filter((f) => f.actor.distanceTo(this.core) < 6).length); }
  brief() { const n = this.raiders.length; return this.wave < this.from || !this.foes.length ? 'Breathe. More are coming' : `Wave ${this.wave + 1} of ${this.g.diff.waves.length}: ${this.foes.length} left${n ? `, ${n} at the relay` : ''}`; }
  fail(why, how) { if (!this.on) return; this.on = false; this.from = Math.max(0, this.wave); if (how) { this.g.ctx.ui.title(why, how); why = this.from && this.g.diffId !== 'nightmare' ? `Wake it again to face wave ${this.from + 1}` : 'Wake it again when you are ready'; } for (const f of this.foes) f.gone = true; this.foes = []; if (why) { this.g.ctx.ui.toast(why); this.g.ctx.audio.play('guard_break'); } }
  interact(p) { if (this.done || this.on) return null; const c = this.core.pos; return Math.hypot(p.x - c.x, p.z - c.z) < 5 && Math.abs(p.y - c.y) < 3 ? { d: 0, label: this.tries ? 'Wake the relay again' : 'Wake the relay', fn: () => this.start() } : null; }
  state() { return { wave: this.wave, on: this.on, core: this.core.hp, left: this.foes.length }; }
}

/** Strand. The flame lies on the floor of the shaft; the sea comes for it on a clock you can hear. */
export class Tide {
  id = 'beach'; t = 0; level = L.TIDE.low; flame = 'rest'; pos = V(L.CAVE.x, 1.2, L.CAVE.z); drops = 0; phase = 'low';
  constructor(g) { this.g = g; }
  get done() { return this.g.lit('beach'); }
  /** seconds: [low, rise, hold, fall] */
  update(dt) {
    const { g } = this, [a, b, c, d] = g.diff.tide, T = a + b + c + d, near = Math.hypot(g.player.pos.x - L.CAVE.x, g.player.pos.z - L.CAVE.z) < 34 && g.player.pos.y < 40, t0 = this.t; this.t = (this.t + dt) % T; const t = this.t, { low, high } = L.TIDE; this.warn = !this.done && t > a - 3 && t < a ? 1 - (a - t) / 3 : 0;
    this.level = this.done ? low : t < a ? low + Math.sin(g.now * 1.3) * 0.06 + this.warn * 0.5 : t < a + b ? low + 0.5 + (high - low - 0.5) * ss(0, 1, (t - a) / b) : t < a + b + c ? high : high + (low - high) * ss(0, 1, (t - a - b - c) / d); this.phase = t < a ? 'low' : t < a + b ? 'rise' : t < a + b + c ? 'high' : 'fall'; this.left = a - t;
    if (near && !this.done) { if (t0 < a - 3 && t >= a - 3) { g.ctx.audio.play('warning', { vol: 0.8 }); if (g.player.pos.y < high) g.ctx.ui.toast('The sea draws breath'); } if (t0 < a && t >= a) { g.ctx.audio.play('explosion', { vol: 0.5, rate: 0.6 }); g.ctx.fx.shake(0.25); } }
    if (this.flame === 'held') { const p = g.player.pos; this.pos.copy(p).setY(p.y + 1.2); if (g.waterAt(p.x, p.z) > p.y + 0.35 || g.player.actor.dead) this.douse(); else if (Math.hypot(p.x - L.CAVE.x, p.z - L.CAVE.z) > 40) this.douse('Too far from the sea it came from'); } else this.pos.set(L.CAVE.x, 1.3, L.CAVE.z); if (this.phase !== 'low' && this.flame === 'rest') this.under = true; else this.under = false;
  }
  douse(why = 'The flame drowns') { this.flame = 'rest'; this.drops++; this.g.ctx.audio.play('drip', { vol: 1 }); this.g.ctx.fx.particles('smoke', this.pos, { count: 8 }); this.g.ctx.ui.toast(why); }
  interact(p) {
    if (this.done) return null; const r = L.relay('beach'); if (this.flame === 'rest' && !this.under && Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < 2.6 && Math.abs(p.y - 0.6) < 2) return { d: 0, label: 'Lift the drowned flame', fn: () => { this.flame = 'held'; this.g.ctx.audio.play('flask'); this.g.ctx.fx.particles('fire', this.pos, { count: 10 }); this.g.ctx.ui.toast('Climb. Keep it dry'); } };
    if (Math.hypot(p.x - r.x, p.z - r.z) < 4.6 && Math.abs(p.y - r.y) < 3) return this.flame === 'held' ? { d: 0, label: 'Set the flame', fn: () => { this.flame = 'set'; this.g.light('beach'); } } : { d: 1, label: 'Unlit. Its flame lies at the bottom', fn: null }; return null;
  }
  state() { return { tide: +this.level.toFixed(1), phase: this.phase, flame: this.flame, drops: this.drops }; }
}

/** Three posts, three medals. */
export class Trials {
  run = null; prev = V();
  constructor(g) { this.g = g; this.list = L.TRIALS.map((t) => { const posts = t.posts.map((p, i) => ({ ...p, pos: V(p.x, p.y, p.z) })); return { ...t, posts }; }); }
  start(t) { this.run = { t, i: 0, time: 0 }; this.g.ctx.audio.play('objective'); this.g.ctx.ui.toast(t.name); this.prev.copy(this.g.player.pos); }
  update(dt) {
    const r = this.run, { g } = this; if (!r) return; r.time += dt; const p = g.player.pos.clone(); p.y += 1; if (crossed(this.prev, p, r.t.posts[r.i])) { g.ctx.audio.play('pickup', { rate: 0.8 + r.i * 0.07 }); g.ctx.fx.particles('pickup', r.t.posts[r.i].pos, { count: 18 }); r.i++; if (r.i >= r.t.posts.length) return this.finish(); } this.prev.copy(p);
    if (r.time > r.t.medals[2] * 1.5 || g.player.actor.dead) { this.run = null; g.ctx.ui.toast('Trial over'); g.ctx.audio.play('ui_back'); }
  }
  finish() { const { t, time } = this.run, { g } = this, m = t.medals.findIndex((s) => time <= s), best = g.run.trials[t.id]; this.run = null; const name = ['Gold', 'Silver', 'Bronze'][m]; g.ctx.ui.title(name || 'No medal', `${time.toFixed(1)} s${name ? '' : `, bronze at ${t.medals[2]}`}`); g.ctx.audio.play(name ? 'level_up' : 'ui_back'); if (!best || time < best.time) { g.run.trials[t.id] = { time: +time.toFixed(2), medal: m < 0 ? 3 : m }; g.save(); } }
  interact(p) { for (const t of this.list) if (Math.hypot(p.x - t.x, p.z - t.z) < 2.4 && Math.abs(p.y - t.y) < 3) return { d: 0.5, label: this.run?.t === t ? 'Start again' : `${t.name}: gold ${t.medals[0]} s`, fn: () => this.start(t) }; return null; }
}
