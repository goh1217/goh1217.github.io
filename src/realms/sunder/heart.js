// The Storm Heart. It cannot be cut while the storm holds it up: strike a sun-mirror, bring it down with a relay's beam, and hit it while it lies there.
import * as THREE from 'three';
import { CombatActor } from '../../engine/combat.js';
import { clamp, damp, wrapAngle } from '../../engine/util.js';
import { SPIRE, CONDUITS, relay } from './layout.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Y = SPIRE.arenaY;

export class Heart {
  st = 'sleep'; t = 0; phase = 0; pos = V(0, Y + 5, 0); rest = 2; waves = []; beams = []; gale = V(); galeT = 0; spin = 0; tries = 0; open = 0; flash = 0; beamTo = null;
  constructor(g) {
    this.g = g; this.max = g.diff.heart; this.cond = CONDUITS.map((c) => ({ ...c, pos: V(c.x, c.y + 2, c.z), used: false, cool: 0, spin: 0 }));
    const a = (this.actor = new CombatActor({ team: 'enemy', hp: this.max, poise: 1e9, radius: 1.7, height: 3.4, ctx: g.ctx, name: 'heart' })); a.pos.set(0, Y, 0);
    a.events.on('hit', (i) => { this.flash = 1; g.ctx.fx.impact('armor', i.point, i.dir, 1.2); g.ctx.fx.particles('storm', i.point, { count: 14 }); const floor = this.max * (1 - (this.phase + 1) / 4); if (this.phase < 3 && a.hp <= floor) { a.hp = floor; this.next(); } }); a.events.on('death', () => this.die());
  }
  get active() { return !['sleep', 'dead'].includes(this.st); } get vulnerable() { return this.st === 'down'; }
  begin() { if (this.active || this.st === 'dead') return; const { g } = this; this.tries++; const cut = 1 - 0.035 * g.run.nests.length; this.max = g.diff.heart * cut; this.actor.maxHp = this.max; this.actor.hp = this.max * (1 - this.phase / 4); this.st = 'rise'; this.t = 0; this.rest = 1.4; g.ctx.audio.play('boss_intro'); g.ctx.ui.title('The Storm Heart', 'It cannot be cut while it flies'); g.ctx.fx.shake(0.5); g.ctx.audio.music('storm', { intensity: 1 }); }
  /** After a death: story keeps your progress, standard gives one phase back, nightmare all of it. */
  reset() { if (this.st === 'dead') return; const lose = { story: 0, standard: 1, nightmare: 4 }[this.g.diffId] ?? 1; this.phase = Math.max(0, this.phase - lose); this.actor.revive(); this.actor.hp = this.max * (1 - this.phase / 4); this.st = 'sleep'; this.waves = []; this.beams = []; this.galeT = 0; this.gale.set(0, 0, 0); this.cond.forEach((c, i) => { c.used = i < this.phase; c.cool = 0; }); this.beamTo = null; for (const f of this.g.foes) if (f.boss) f.gone = true; }
  next() { const { g } = this; this.phase++; this.st = 'rise'; this.t = 0; this.rest = 1.6; this.beamTo = null; this.waves.push({ r: 1.5, v: 9, hit: false }); g.ctx.audio.play('boss_roar', { pos: this.pos }); g.ctx.fx.shake(0.6); g.ctx.fx.flash(0xbfd4ff, 180, 0.4); g.ctx.fx.particles('shock', V(0, Y + 0.2, 0), { scale: 2 }); if (this.phase === 2) for (let i = 0; i < (g.diffId === 'story' ? 1 : 2); i++) { const f = g.spawn('stormling', i ? -9 : 9, i ? 5 : -5, { y: Y }); f.boss = true; f.go('back'); } }
  /** The hero's blade reached a mirror. */
  strike(p) { if (!this.active || this.st === 'down') return; const c = this.cond.find((q) => Math.hypot(q.x - p.x, q.z - p.z) < 2.3 && Math.abs(q.y - p.y) < 3.2); if (!c) return; const { g } = this; if (c.used) return void g.ctx.ui.toast('Spent. Find one still burning'); if (c.cool > 0) return;
    c.used = true; c.spin = 1; this.beamTo = c; this.st = 'down'; this.t = 0; this.waves = []; this.beams = []; this.galeT = 0; g.ctx.audio.play('relay_on', { vol: 0.9 }); g.ctx.audio.play('explosion', { pos: this.pos, delay: 0.25 }); g.ctx.fx.flash(relay(c.relay).color, 260, 0.6); g.ctx.fx.shake(0.7); g.ctx.time.slowmo(0.35, 600); g.ctx.fx.light(V(0, Y + 3, 0), relay(c.relay).color, 90, 700, 26); }
  die() { const { g } = this; this.st = 'dead'; this.t = 0; this.waves = []; this.beams = []; this.gale.set(0, 0, 0); this.galeT = 0; for (const f of g.foes) if (!f.actor.dead) f.gone = true; g.onHeartDead(); }
  update(dt) {
    const { g } = this, hero = g.player.actor, p = hero.pos, k = g.diff.tempo; this.t += dt; this.flash = damp(this.flash, 0, 8, dt); this.actor.now += dt; for (const c of this.cond) { c.spin = Math.max(0, c.spin - dt * 0.8); }
    const down = this.st === 'down', up = this.active && !down; this.open = damp(this.open, down ? 1 : 0, 7, dt); this.pos.y = damp(this.pos.y, this.st === 'dead' ? Y + 9 : down ? Y + 1.7 : Y + 5 + Math.sin(g.now * 1.2) * 0.5, down ? 9 : 2.2, dt); this.spin += dt * (down ? 0.3 : 1 + this.phase * 0.5);
    if (!this.active) { this.gale.multiplyScalar(Math.exp(-3 * dt)); return; }
    const on = Math.hypot(p.x, p.z) < SPIRE.arenaR + 0.5 && Math.abs(p.y - Y) < 9;
    if (down) { const dur = g.diffId === 'story' ? 10 : g.diffId === 'nightmare' ? 6.4 : 8; if (this.t > dur) { const c = this.beamTo; if (c) { c.used = false; c.cool = 9; } this.st = 'rise'; this.t = 0; this.rest = 1; this.beamTo = null; this.waves.push({ r: 1.5, v: 9, hit: false }); g.ctx.audio.play('boss_roar', { pos: this.pos, vol: 0.7 }); } return; }
    for (const c of this.cond) c.cool = Math.max(0, c.cool - dt);
    // --- choose
    this.rest -= dt * k; if (this.rest <= 0 && on && !hero.dead) { const opts = ['bolts', 'ring']; if (this.phase >= 1) opts.push('sweep'); if (this.phase >= 2) opts.push('gale'); const pick = opts.filter((o) => o !== this.last)[Math.floor(g.rng() * (opts.length - (this.last ? 1 : 0)))] || 'bolts'; this.last = pick; this.cast(pick); }
    // --- rings run along the floor: be in the air when they pass
    for (const w of this.waves) { w.r += w.v * dt; const d = Math.hypot(p.x, p.z); if (!w.hit && Math.abs(d - w.r) < 0.55 && p.y - Y < 0.75 && p.y > Y - 1) { w.hit = true; hero.receive({ damage: 20 * g.diff.dmg, poise: 50, knock: 9, from: V(0, Y, 0), cause: 'Rings run along the floor. Be off it.' }, this.actor); } } this.waves = this.waves.filter((w) => w.r < 17);
    for (const b of this.beams) { b.t += dt; const live = b.t > b.warn; if (live) { b.a += b.w * dt; if ((b.tick -= dt) <= 0 && p.y - Y < 0.95 && p.y > Y - 1) { const d = Math.hypot(p.x, p.z), off = Math.abs(wrapAngle(Math.atan2(p.z, p.x) - b.a)) * d; if (d < 16.5 && d > 1 && off < 0.75) { const r = hero.receive({ damage: 22 * g.diff.dmg, poise: 45, knock: 7, from: V(0, Y, 0), cause: 'Jump the beam, or roll through it.' }, this.actor); if (r !== 'evaded') b.tick = 0.8; } } } } this.beams = this.beams.filter((b) => b.t < b.warn + b.dur);
    this.galeT = Math.max(0, this.galeT - dt); const gs = this.galeT > 0 ? clamp((this.galeMax - this.galeT) / 1.1) * clamp(this.galeT * 2) : 0; this.gale.set(Math.cos(this.galeA || 0), 0, Math.sin(this.galeA || 0)).multiplyScalar(gs * 9.5);
  }
  cast(a) {
    const { g } = this, p = g.player.pos, w = g.diff.warn; const ctx = g.ctx;
    if (a === 'bolts') { const n = 3 + this.phase; for (let i = 0; i < n; i++) ctx.time.after(i * (0.42 / g.diff.tempo), () => { if (this.st !== 'rise') return; const v = g.player.body.velocity, q = g.player.pos; const far = i % 3 === 2; g.strike(q.x + v.x * 0.5 + (far ? g.rng.range(-4, 4) : 0), Y, q.z + v.z * 0.5 + (far ? g.rng.range(-4, 4) : 0), { warn: w * 0.95, r: 2.6, dmg: 24 }); }); this.rest = 1.6 + n * 0.42; }
    if (a === 'ring') { const n = 1 + Math.floor((this.phase + 1) / 2); this.tell = 0.8 * w; ctx.audio.play('warning', { vol: 0.7 }); for (let i = 0; i < n; i++) ctx.time.after(0.8 * w + i * 0.75, () => { if (this.st !== 'rise') return; this.waves.push({ r: 1, v: 10.5, hit: false }); ctx.audio.play('slam', { vol: 0.8 }); ctx.fx.shake(0.2); }); this.rest = 2.4 + n * 0.7; }
    if (a === 'sweep') { const s = g.rng() < 0.5 ? -1 : 1, a0 = Math.atan2(p.z, p.x) - s * 1.4; ctx.audio.play('warning', { vol: 0.6, rate: 1.3 }); for (let i = 0; i < (this.phase >= 3 ? 2 : 1); i++) this.beams.push({ a: a0 + i * Math.PI, w: s * 1.25 * g.diff.tempo, t: 0, warn: 1 * w, dur: 4.2, tick: 0 }); this.rest = 4.8; }
    if (a === 'gale') { this.galeA = Math.atan2(p.z, p.x) + g.rng.range(-0.5, 0.5); this.galeMax = this.galeT = 4.6; ctx.audio.play('thunder', { vol: 0.6 }); ctx.ui.toast('Lean into it'); this.rest = 2.6; }
  }
  state() { return { heart: this.st, phase: this.phase, hp: Math.round(this.actor.hp), used: this.cond.filter((c) => c.used).length }; }
}
