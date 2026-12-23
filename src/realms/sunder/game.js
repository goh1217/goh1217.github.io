// Sunder Isle rules: weather, checkpoints, pickups, relays, finale, dawn. Runs without a screen, so node can play it end to end.
import * as THREE from 'three';
import { CollisionWorld } from '../../engine/collision.js';
import { clamp, damp, rng, smoothstep as ss } from '../../engine/util.js';
import * as L from './layout.js';
import { DIFF, HERO, rankOf } from './tuning.js';
import { Player } from './player.js';
import { Foe, makeBolts } from './foes.js';
import { Mirrors, Rings, Defence, Tide, Trials } from './challenges.js';
import { Heart } from './heart.js';
import { Nests, Chimes, Wrecks } from './discoveries.js';
import { SUN_STEPS } from '../../data/links.js';
const FRESH = () => ({ relays: {}, shards: [], chests: [], trials: {}, gifts: [], nests: [], chimes: [], wrecks: [], seen: [], way: 'start', ways: ['start'], time: 0, deaths: 0, heart: false, done: false, kills: 0, glides: 0 });
const Y = L.SPIRE.arenaY;

export class Game {
  now = 0; foes = []; strikes = []; tokens = new Map(); frozen = false; view = null; calm = { ruins: 0, cliffs: 0, forest: 0, beach: 0 }; dawn = 0; cause = ''; streak = 0; boltT = 10; near = null; hints = new Set();
  constructor(ctx, seed) {
    this.ctx = ctx; this.rng = rng(seed); this.diffId = ctx.difficulty; this.diff = DIFF[ctx.difficulty] || DIFF.standard; this.world = L.buildCollision(new CollisionWorld()); this.run = { ...FRESH(), ...ctx.save.get('run', {}) };
    this.player = new Player(this); this.bolts = makeBolts(this); this.mirrors = new Mirrors(this); this.rings = new Rings(this); this.defence = new Defence(this); this.tide = new Tide(this); this.trials = new Trials(this); this.challenges = [this.mirrors, this.rings, this.defence, this.tide]; this.heart = new Heart(this); this.finds();
    this.player.actor.events.on('death', () => this.onDeath()); this.restore(); const w = this.way(this.run.way); this.arrive(w, w.id === 'start' ? Math.PI : null);
  }
  restore() { const r = this.run; for (const k in this.calm) this.calm[k] = r.relays[k] ? 1 : 0; if (r.relays.ruins) { this.mirrors.m.forEach((m) => { if (m.want !== null) m.aim = m.want; }); this.mirrors.done = true; this.mirrors.trace(true); } if (r.heart) { this.heart.st = 'dead'; this.dawn = 1; } this.applyGifts(true); this.camps(); }
  finds() { this.nests = new Nests(this); this.chimes = new Chimes(this); this.wrecks = new Wrecks(this); }
  /** 0..1: how close the nearest rising column is, for the ear. */
  liftNear() { const p = this.player.pos; let k = 0; for (const u of L.UPDRAFTS) { if (!this.updraftOn(u)) continue; const d = Math.hypot(p.x - u.x, p.z - u.z) - u.r, h = Math.max(0, u.y0 - 2 - p.y, p.y - u.y1); k = Math.max(k, 1 - Math.max(0, Math.hypot(Math.max(0, d), h)) / 15); } return Math.min(1, k); }
  setDifficulty(id) { this.diffId = id; this.diff = DIFF[id] || DIFF.standard; }
  newStorm() { const best = this.run.trials; this.run = { ...FRESH(), trials: best }; this.dawn = 0; for (const c of ['mirrors', 'rings', 'tide']) { const C = { mirrors: Mirrors, rings: Rings, tide: Tide }[c]; this[c] = new C(this); } this.defence.on = false; this.challenges = [this.mirrors, this.rings, this.defence, this.tide]; this.heart = new Heart(this); this.finds(); this.restore(); this.save(); this.arrive(this.way('start'), Math.PI); }
  save() { this.ctx.save.set('run', this.run); }
  stat(k) { this.run[k] = (this.run[k] || 0) + 1; }
  lit(id) { return !!this.run.relays[id]; } get litCount() { return Object.keys(this.run.relays).length; } get allLit() { return this.litCount === 4; }
  // ---- weather and water
  quarterWeights(x, z) { const a = ss(-18, 18, x), b = ss(-18, 18, z); return { cliffs: a * (1 - b), forest: (1 - a) * (1 - b), ruins: a * b, beach: (1 - a) * b }; }
  /** 0 clear .. 1 full storm */
  stormAt(p) { if (this.dawn > 0) return 1 - this.dawn; const w = this.quarterWeights(p.x, p.z); let s = 0; for (const k in w) s += w[k] * (1 - this.calm[k]); const c = ss(48, 22, Math.hypot(p.x, p.z)); return Math.max(s, c); }
  updraftOn(u) { return u.when !== 'all' || (this.allLit); }
  windAt(p) {
    const o = { x: 0, y: 0, z: 0, h: 0 }; for (const u of L.UPDRAFTS) { if (!this.updraftOn(u) || p.y < u.y0 - 3 || p.y > u.y1) continue; const dx = u.x - p.x, dz = u.z - p.z, d = Math.hypot(dx, dz); if (d > u.r) continue; const k = u.power * ss(u.y1, u.y1 - 5, p.y) * ss(u.r, u.r * 0.6, d); if (k > o.y) { o.y = k; o.x = dx * 0.7; o.z = dz * 0.7; } }
    if (o.y > 0) return o; const s = this.stormAt(p) * clamp((p.y - 8) / 30, 0.15, 1), t = this.now; const gust = 0.5 + 0.5 * Math.sin(t * 0.43) * Math.sin(t * 0.97 + 1); o.x = 1.9 * s * gust; o.z = 0.8 * s * gust; const r = Math.hypot(p.x, p.z);
    if (this.heart.active) { if (r > L.SPIRE.arenaR - 0.3 && r < 27 && p.y > 38 && p.y < Y + 7) { o.y = 13; o.x = -p.x / r * 3.5; o.z = -p.z / r * 3.5; return o; } if (r < 18) { o.x = this.heart.gale.x; o.z = this.heart.gale.z; o.h = Math.hypot(o.x, o.z); return o; } }
    return o;
  }
  waterAt(x, z) { const d = Math.hypot(x - L.CAVE.x, z - L.CAVE.z); return d < L.CAVE_LEDGES.length * 4 + 0.5 ? this.tide.level : L.SEA; }
  currentAt(p) { return { x: 0, z: 0 }; }
  slickAt(p) { if (this.lit('beach')) return false; const d = Math.hypot(p.x - L.CAVE.x, p.z - L.CAVE.z); if (d > 19 || p.y < 15) return false; const a = L.caveAngle(p.x, p.z); return a < 3.7 || a > 5.4; }
  inHazard(p) { return p.y > 40 && Math.hypot(p.x, p.z) < 26 && this.heart.active; }
  // ---- places
  way(id) { return L.WAYSTONES.find((w) => w.id === id) || L.WAYSTONES[0]; }
  arrive(w, yaw = null) { const y = yaw ?? Math.atan2(-w.x, -w.z), x = w.x + Math.sin(y) * 1.5 + Math.cos(y) * 1.9, z = w.z + Math.cos(y) * 1.5 - Math.sin(y) * 1.9, g = this.world.groundAt(x, z, w.y + 2.5); this.player.place(x, (g?.point.y ?? w.y) + 0.05, z, y); }
  setWay(id, quiet) { const r = this.run; if (r.way === id) return; r.way = id; if (!r.ways.includes(id)) { r.ways.push(id); if (!quiet) { const w = this.way(id); this.ctx.ui.title(w.name); this.ctx.audio.play('discover'); } } if (!quiet) { this.player.actor.heal(999); this.ctx.fx.particles('heal', this.player.pos, { count: 20 }); } this.save(); }
  travel(id) { const r = L.relay(id); this.arrive({ x: r.x + 4.4, z: r.z, y: r.y }); this.ctx.fx.flash(0xffe0b0, 500, 0.8); this.ctx.audio.play('relay_on', { vol: 0.5 }); }
  // ---- foes
  camps() { for (const f of this.foes) f.remove(); this.foes = []; this.tokens.clear(); if (this.run.heart) return; for (const c of L.CAMPS) { if (this.lit(c.q)) continue; const n = c.n - (this.diffId === 'story' && c.n > 2 ? 1 : 0); for (let i = 0; i < n; i++) { const a = (i / n) * 6.28; this.spawn(c.spit && i === 0 ? 'spitter' : 'stormling', c.x + Math.cos(a) * 3, c.z + Math.sin(a) * 3, { camp: c }); } } }
  clearCamp(q, p, r) { for (const f of this.foes) if (f.camp?.q === q && Math.hypot(f.body.position.x - p.x, f.body.position.z - p.z) < r) f.gone = true; }
  spawn(kind, x, z, o = {}) { const f = new Foe(this, kind, x, z, o); if (o.y !== undefined) { f.body.teleport(x, o.y + 0.1, z); f.home.y = o.y; f.actor.pos.copy(f.body.position); } this.foes.push(f); return f; }
  claim(f) { for (const [k, t] of this.tokens) if (t < this.now || k.actor.dead) this.tokens.delete(k); if (this.tokens.size >= this.diff.crowd + (f.goal && !f.angry ? 2 : 0)) return false; this.tokens.set(f, this.now + 3); return true; }
  release(f) { this.tokens.delete(f); } holdToken(f, s) { this.tokens.set(f, this.now + s); }
  targets() { const t = this.foes.filter((f) => f.st !== 'dead' && !f.gone).map((f) => f.actor); t.push(...this.nests.targets()); if (this.heart.vulnerable) t.push(this.heart.actor); return t; }
  pickLock() { return this.scan(18, 1.2); } aimTarget(r = 4.6) { return this.scan(r, 1.9, this.player.push > 0.3 ? Math.atan2(this.player.wish.x, this.player.wish.z) : this.player.yaw); }
  scan(range, arc, yaw = this.player.cam.yaw + Math.PI) { let b = null, bs = 1e9; const p = this.player.pos; for (const t of this.targets()) { const d = Math.hypot(t.pos.x - p.x, t.pos.z - p.z) - t.radius; if (d > range || Math.abs(t.pos.y - p.y) > 9) continue; let o = Math.atan2(t.pos.x - p.x, t.pos.z - p.z) - yaw; o = Math.abs(Math.atan2(Math.sin(o), Math.cos(o))); if (o > arc && d > 1.6) continue; const s = d + o * 3; if (s < bs) { bs = s; b = t; } } return b; }
  onKill(f) { this.stat('kills'); this.player.actor.heal(f.kind === 'brute' ? 24 : 9); this.release(f); }
  pokeAt(p) { this.heart.strike(p); this.chimes.poke(p); }
  // ---- lightning
  bolt(x, y, z, soft) { this.strikes.push({ x, y, z, t: 0, warn: 0.01, r: 1.5, dmg: 0, soft }); }
  strike(x, y, z, { warn = 1.1, r = 2.8, dmg = 24 } = {}) { this.strikes.push({ x, y, z, t: 0, warn, r, dmg }); this.ctx.audio.play('warning', { pos: { x, y, z }, vol: 0.4, rate: 1.5 }); }
  updateStrikes(dt) { const { ctx } = this; for (const s of this.strikes) { const b = s.t < s.warn; s.t += dt; if (b && s.t >= s.warn) { const p = new THREE.Vector3(s.x, s.y + 0.2, s.z), h = this.player.actor; ctx.audio.play('thunder', { pos: p, vol: s.soft ? 0.35 : 0.8, rate: 1.3 }); ctx.fx.particles('storm', p, { count: 24, power: 1.4 }); ctx.fx.particles('shock', p, { scale: s.r / 3.5 }); ctx.fx.light(p.clone().setY(s.y + 3), 0xaeccff, 60, 220, 20); this.view?.flash?.(s.soft ? 0.25 : 0.7); const d = Math.hypot(h.pos.x - s.x, h.pos.z - s.z); ctx.fx.shake(0.35 * clamp(1.3 - d / 20)); if (s.dmg && d < s.r + 0.2 && h.pos.y - s.y < 14 && h.pos.y > s.y - 3) h.receive({ damage: s.dmg * this.diff.dmg, poise: 45, knock: 6, from: p, parryable: false, blockable: false, cause: 'The ground glows before the sky falls.' }); } } this.strikes = this.strikes.filter((s) => s.t < s.warn + 0.35); }
  // ---- fail and retry
  onDeath() { this.run.deaths++; this.streak++; this.heldFlame = false; this.trials.run = null; this.save(); this.ctx.die({ cause: this.cause || 'The storm keeps what it catches.', hint: this.streak >= 4 && this.diffId !== 'story' ? 'The pause menu has a gentler storm' : '', delay: 0.6, auto: 1.8 }); }
  respawn() { const p = this.player, d = this.defence; const boss = this.heart.active || this.heart.st === 'dead' && !this.run.done; p.actor.revive(); this.strikes = []; this.bolts.live = []; for (const n of this.nests.list) if (n.awake) this.nests.sleep(n); this.cause = ''; if (d.on) d.fail(); this.foes = this.foes.filter((f) => { if (f.gone || f.goal || f.boss || f.nest) { f.remove(); return false; } return true; }); this.camps(); this.heart.reset(); if (boss) { p.place(0, Y + 0.1, 13.5, Math.PI); } else this.arrive(this.way(this.run.way), this.run.way === 'start' ? Math.PI : null); this.tide.flame = this.tide.flame === 'held' ? 'rest' : this.tide.flame; }
  washAshore(why) { const p = this.player; this.ctx.ui.toast('Washed back'); this.ctx.audio.play('gasp'); p.place(p.lastSafe.x, p.lastSafe.y + 0.1, p.lastSafe.z); p.actor.stamina = 40; this.ctx.fx.flash(0x101820, 500, 0.9); p.hurt(12, why); }
  // ---- progress
  light(id) { if (this.lit(id)) return; const { ctx } = this, r = L.relay(id); this.run.relays[id] = +this.run.time.toFixed(1); this.streak = 0; ctx.audio.play('relay_on'); ctx.audio.play('thunder', { delay: 0.6, vol: 0.5 }); ctx.fx.flash(r.color, 500, 0.6); ctx.fx.shake(0.4); ctx.fx.particles('shock', new THREE.Vector3(r.x, r.y + 0.4, r.z), { scale: 2 }); ctx.time.slowmo(0.4, 700); for (const f of this.foes) if (f.camp?.q === id) f.gone = true; ctx.ui.title(r.name + ' lit', this.allLit ? 'The spire is open' : `${this.litCount} of 4`); this.player.actor.heal(999); this.save(); this.view?.onLit?.(id); const n = this.litCount, step = SUN_STEPS[n - 1]; ctx.time.after(2.6, () => ctx.ui.workCard?.({ title: step[0], text: `The isle has ${n * 25}% of its sun back.`, bars: [1, 2, 3, 4].map((i) => [`${i * 25}%`, i * 25, i > n ? 'next' : '']), foot: step[1], ms: 11000 })); }
  applyGifts(quiet) { const r = this.run, a = this.player.actor; const hp = HERO.hp + HERO.heart * r.gifts.filter((g) => g === 'heart').length, st = HERO.stamina + HERO.shardStamina * Math.floor(r.shards.length / HERO.perShards) + HERO.chime * r.chimes.length; a.maxHp = hp; a.maxStamina = st; if (quiet) { a.hp = hp; a.stamina = st; } this.player.gifts = Object.fromEntries(r.gifts.map((g) => [g, true])); }
  pickups() {
    const p = this.player.pos, r = this.run, { ctx } = this; for (const s of L.SHARDS) { if (r.shards.includes(s.id)) continue; if (Math.hypot(s.x - p.x, s.z - p.z) < 1.9 && Math.abs(s.y - p.y - 1) < 2.1) { r.shards.push(s.id); const up = r.shards.length % HERO.perShards === 0; this.applyGifts(); this.player.actor.stamina = this.player.actor.maxStamina; ctx.audio.play(up ? 'level_up' : 'pickup'); ctx.fx.particles('pickup', new THREE.Vector3(s.x, s.y, s.z), { count: 26 }); ctx.ui.toast(up ? 'Stamina grows' : `Sun shard ${r.shards.length} of ${L.SHARDS.length}`); this.save(); } }
    for (const w of L.WAYSTONES) if (r.way !== w.id && Math.hypot(w.x - p.x, w.z - p.z) < 3.6 && Math.abs(w.y - p.y) < 3 && this.player.body.grounded) this.setWay(w.id);
  }
  openChest(c) { const r = this.run; r.chests.push(c.id); r.gifts.push(c.gift); this.applyGifts(); if (c.gift === 'heart') this.player.actor.heal(999); const [n, t] = L.GIFTS[c.gift]; this.ctx.audio.play('chest'); this.ctx.ui.title(n, t); this.ctx.fx.particles('pickup', new THREE.Vector3(c.x, c.y + 0.8, c.z), { count: 40 }); this.save(); }
  interactable() {
    const p = this.player.pos; let b = null; const take = (o) => { if (o && (!b || o.d < b.d)) b = o; }; if (this.player.mode !== 'ground' || this.player.actor.dead) { return this.rings.interact(p)?.d === 3 && this.player.mode !== 'glide' ? this.rings.interact(p) : null; }
    for (const c of this.challenges) take(c.interact(p)); take(this.trials.interact(p)); take(this.wrecks.interact(p)); for (const c of L.CHESTS) if (!this.run.chests.includes(c.id) && Math.hypot(c.x - p.x, c.z - p.z) < 2.4 && Math.abs(c.y - p.y) < 2) take({ d: 0.1, label: 'Open', fn: () => this.openChest(c) });
    if (this.heart.st === 'dead' && !this.run.done && Math.hypot(p.x, p.z) < 3.4 && p.y > Y - 1) take({ d: 0, label: 'Take the ember of Light', fn: () => this.finish() }); return b;
  }
  onHeartDead() { const { ctx } = this; this.run.heart = true; this.save(); ctx.time.slowmo(0.2, 1600); ctx.fx.flash(0xfff0d0, 1400, 1); ctx.fx.shake(0.9); ctx.audio.play('explosion'); ctx.audio.play('victory', { delay: 0.8 }); ctx.audio.music('dawn', { intensity: 0.7 }); ctx.ui.title('Daybreak', 'The isle remembers the sun'); this.dawning = true; this.view?.onDawn?.(); }
  medals() { return Object.values(this.run.trials).filter((t) => t.medal < 3).length; }
  finish() { const r = this.run; r.done = true; this.save(); const rank = rankOf({ time: r.time, deaths: r.deaths, shards: r.shards.length, chests: r.chests.length, medals: this.medals() }); this.ctx.audio.play('shrine'); this.result = this.ctx.complete({ time: r.time, rank, stats: { Deaths: r.deaths, Shards: `${r.shards.length}/${L.SHARDS.length}`, Chests: `${r.chests.length}/${L.CHESTS.length}`, Medals: `${this.medals()}/3`, Nests: `${r.nests.length}/${L.NESTS.length}` } }); }
  goal() {
    const r = this.run; if (r.done) return 'Free roam. The isle is yours'; if (r.heart) return 'Take the ember at the top of the spire'; if (this.heart.active) return this.heart.vulnerable ? 'It is down. Cut it' : 'Strike a burning sun-mirror'; if (this.trials.run) return `${this.trials.run.t.name}  ${this.trials.run.time.toFixed(0)} s`; if (this.defence.on) return this.defence.brief(); if (this.chimes.active) return `Wake the stones  ${Math.ceil(this.chimes.active.left)}`; if (this.rings.on) return `Ride the wind: ring ${this.rings.i + 1} of 7`; if (this.tide.flame === 'held') return 'Carry the flame to the rim. Keep it dry';
    if (this.allLit) return this.player.pos.y > Y - 3 ? '' : 'Climb the spire'; if (this.run.ways.length < 2) return 'Leap from the headland and open the sail'; const p = this.player.pos; const near = L.RELAYS.filter((q) => !this.lit(q.id)).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0]; return Math.hypot(near.x - p.x, near.z - p.z) < 60 ? near.hint : `Light the four relays (${this.litCount} of 4)`;
  }
  hint(id, text) { if (this.hints.has(id) || this.near) return false; this.hints.add(id); this.tip = { text, left: 6 }; return true; }
  update(dt) {
    const { ctx, player: P } = this; this.now += dt; if (!this.run.done) this.run.time += dt; for (const k in this.calm) this.calm[k] = damp(this.calm[k], this.lit(k) ? 1 : 0, 0.9, dt); if (this.dawning || this.run.heart) this.dawn = Math.min(1, this.dawn + dt / 9);
    this.tide.update(dt); this.near = this.frozen ? null : this.interactable(); if (this.near?.fn && ctx.input.pressed('interact')) { ctx.input.consume('interact'); this.near.fn(); this.near = null; }
    P.update(dt); const p = P.pos;
    if (!this.allLit && Math.hypot(p.x, p.z) < 19) { const r = Math.hypot(p.x, p.z) || 1; p.x *= 19 / r; p.z *= 19 / r; P.body.velocity.x = (p.x / r) * 9; P.body.velocity.z = (p.z / r) * 9; if (!(this.wallT > this.now)) { this.wallT = this.now + 1.2; ctx.audio.play('zap', { vol: 0.6 }); ctx.fx.particles('storm', p.clone().setY(p.y + 1), { count: 16 }); ctx.ui.toast(`The storm holds the spire. ${4 - this.litCount} relays to light`); } }
    for (const f of this.foes) if (f.goal || f.boss || f.st === 'dead' || Math.hypot(f.body.position.x - p.x, f.body.position.z - p.z) < 65) f.update(dt); if (this.foes.some((f) => f.gone)) this.foes = this.foes.filter((f) => { if (f.gone) { f.remove(); this.tokens.delete(f); } return !f.gone; });
    this.bolts.update(dt, [P.actor]); this.updateStrikes(dt); this.mirrors.update(dt); this.rings.update(dt); this.defence.update(dt); this.trials.update(dt); this.pickups(); this.nests.update(dt); this.chimes.update(dt); this.heart.update(dt);
    if (this.allLit && !this.heart.active && this.heart.st !== 'dead' && !P.actor.dead && Math.hypot(p.x, p.z) < 14.5 && Math.abs(p.y - Y) < 1.5 && P.body.grounded) this.heart.begin();
    const st = this.stormAt(p); this.storm = st; this.boltT -= dt * st; const sheltered = L.forestMask(p.x, p.z) > 0.7 || Math.hypot(p.x - L.CAVE.x, p.z - L.CAVE.z) < 20 || this.defence.on || this.rings.on || this.heart.active || this.run.heart; if (this.boltT < 0) { this.boltT = this.diff.bolt * this.rng.range(0.7, 1.4); const g = this.run.ways.length > 1 && !sheltered && !P.actor.dead && this.world.groundAt(p.x + P.body.velocity.x * 0.9, p.z + P.body.velocity.z * 0.9, p.y + 3); if (g && p.y - g.point.y < 4) this.strike(g.point.x, g.point.y, g.point.z, { warn: this.diff.warn * 1.25, dmg: 18 }); }
    this.tips(dt); ctx.ui.objective(this.goal());
  }
  tips(dt) {
    const P = this.player, { ctx } = this; if (P.mode === 'ground' && !P.body.grounded && P.body.airTime > 0.3 && P.above() > 6) this.hint('sail', '{jump} Open the sail'); else if (P.mode === 'glide') this.hint('dive', 'Forward dives, back flares. {dodge} lets go'); else if (P.mode === 'climb') this.hint('climb', '{jump} leaps up the rock. {dodge} lets go'); else if (this.now > 0.5 && this.run.ways.length < 2) { this.hint('sprint', '{sprint} Sprint. {jump} Jump') } if (this.foes.some((f) => f.st === 'back' && f.actor.distanceTo(P.actor) < 12)) this.hint('fight', '{attack} Cut. {dodge} Slip past the leap'); if (this.litCount) this.hint('map', '{map} Map. Lit relays carry you');
    if (this.tip && (this.tip.left -= dt) <= 0) this.tip = null; ctx.ui.prompt(this.near ? (this.near.fn ? `{interact} ${this.near.label}` : this.near.label) : this.tip ? this.tip.text : null);
  }
  state() { return { mode: this.player.mode, lit: Object.keys(this.run.relays), way: this.run.way, shards: this.run.shards.length, chests: this.run.chests.length, foes: this.foes.length, storm: +(this.storm ?? 1).toFixed(2), dawn: +this.dawn.toFixed(2), mirrors: this.mirrors.state(), rings: this.rings.state(), def: this.defence.state(), tide: this.tide.state(), heart: this.heart.state(), done: this.run.done }; }
}
