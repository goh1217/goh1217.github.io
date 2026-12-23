// What lies between the relays: storm nests to break, singing stones to wake, wrecks that remember. All optional, all useful.
import * as THREE from 'three';
import { CombatActor } from '../../engine/combat.js';
import { damp } from '../../engine/util.js';
import * as L from './layout.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** A knot of black glass that hatches stormlings until it is broken. Each one broken weakens the Storm Heart. */
export class Nests {
  constructor(g) {
    this.g = g; this.list = L.NESTS.map((n) => { const o = { ...n, pos: V(n.x, n.y, n.z), awake: 0, hatch: 0, flash: 0, broken: g.run.nests.includes(n.id), brood: [], out: 0 }; const a = (o.actor = new CombatActor({ team: 'enemy', hp: 110 * (g.diff.foe * 0.5 + 0.5), poise: 1e9, radius: 1.05, height: 2.4, ctx: g.ctx, name: 'nest' })); a.pos.copy(o.pos);
      a.events.on('hit', (i) => { o.flash = 1; g.ctx.fx.impact('stone', i.point, i.dir, 1); g.ctx.fx.particles('storm', i.point, { count: 10 }); if (!o.awake) this.wake(o); }); a.events.on('death', () => this.shatter(o)); return o; });
  }
  get broken() { return this.g.run.nests.length; }
  wake(o) { o.awake = 1; o.hatch = 0.5; this.g.ctx.audio.play('stalker_scream', { pos: o.pos, vol: 0.45, rate: 1.5 }); this.g.hint('nest', 'A storm nest. {attack} Break it and they stop coming'); }
  shatter(o) { const { g } = this, { ctx } = g, p = o.pos.clone().setY(o.y + 1.2); o.broken = true; for (const f of o.brood) if (!f.actor.dead) f.actor.receive({ damage: 999, poise: 99, knock: 6, from: p, parryable: false }, g.player.actor); g.run.nests.push(o.id); g.player.actor.heal(35); ctx.audio.play('critical', { pos: p }); ctx.audio.play('explosion', { pos: p, vol: 0.6, rate: 1.3 }); ctx.fx.particles('chips', p, { count: 30, power: 1.6 }); ctx.fx.particles('storm', p, { count: 50, power: 1.8 }); ctx.fx.particles('shock', p.clone().setY(o.y + 0.2), { scale: 1.6 }); ctx.fx.light(p, 0xbcd6ff, 70, 500, 22); ctx.fx.shake(0.45); ctx.time.slowmo(0.4, 350); ctx.ui.title('Nest broken', `The Heart weakens. ${this.broken} of ${this.list.length}`); g.save(); }
  update(dt) {
    const { g } = this, P = g.player, p = P.pos, story = g.diffId === 'story';
    for (const o of this.list) {
      o.flash = damp(o.flash, 0, 7, dt); if (o.broken) continue; o.actor.now += dt; const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), dy = Math.abs(p.y - o.y); if (d > 70) { if (o.awake) this.sleep(o); continue; }
      if (d < 1.4 && dy < 2.4 && d > 0.01) { p.x = o.x + dx / d * 1.4; p.z = o.z + dz / d * 1.4; } // solid until it breaks
      if (!o.awake && d < 15 && dy < 7 && !P.actor.dead) this.wake(o); if (o.awake && (d > 38 || P.actor.dead)) this.sleep(o);
      if (o.awake) { o.brood = o.brood.filter((f) => !f.actor.dead && !f.gone); o.hatch -= dt; const max = story ? 2 : 3; if (o.hatch <= 0 && o.brood.length < max && o.out < 6) { const a = Math.atan2(dz, dx) + g.rng.range(-1, 1), kind = o.big && o.out === 0 ? 'brute' : o.out % 3 === 2 ? 'spitter' : 'stormling'; const f = g.spawn(kind, o.x + Math.cos(a) * 2.6, o.z + Math.sin(a) * 2.6, {}); f.nest = o; f.go('back'); f.rest = 1.2 + g.rng(); o.brood.push(f); o.out++; o.hatch = kind === 'brute' ? 6 : 2.6; g.bolt(f.body.position.x, f.body.position.y, f.body.position.z, true); } }
    }
  }
  sleep(o) { o.awake = 0; o.out = 0; o.actor.hp = o.actor.maxHp; for (const f of o.brood) f.gone = true; o.brood = []; }
  targets() { return this.list.filter((o) => !o.broken).map((o) => o.actor); }
}

/** Three stones, one breath. Strike them all before the first falls silent. */
export class Chimes {
  constructor(g) { this.g = g; this.list = L.CHIMES.map((c) => ({ ...c, done: g.run.chimes.includes(c.id), left: 0, stones: c.stones.map((s) => ({ ...s, on: 0, ring: 0 })) })); }
  poke(p) { for (const c of this.list) { if (c.done) continue; for (const [i, s] of c.stones.entries()) if (Math.hypot(s.x - p.x, s.z - p.z) < 1.7 && Math.abs(s.y + 1 - p.y) < 2.6) { this.strike(c, s, i); return true; } } return false; }
  strike(c, s, i) { const { ctx } = this.g, q = V(s.x, s.y + 1.4, s.z); s.ring = 1; const n = c.stones.filter((o) => o.on).length + (s.on ? 0 : 1); ctx.audio.play('shrine', { pos: q, vol: 0.8, rate: 0.8 + n * 0.22 }); ctx.fx.particles('ring', q, { scale: 1.2 }); if (s.on) return; if (!c.left) { c.left = this.g.diff.chime; ctx.ui.toast('It sings. Wake the other two'); } s.on = 1;
    if (n === c.stones.length) { c.done = true; c.left = 0; this.g.run.chimes.push(c.id); this.g.applyGifts(); this.g.player.actor.stamina = this.g.player.actor.maxStamina; ctx.audio.play('level_up'); ctx.ui.title('The stones remember', 'Stamina grows'); for (const o of c.stones) ctx.fx.particles('pickup', V(o.x, o.y + 1.5, o.z), { count: 24 }); this.g.save(); } }
  update(dt) { for (const c of this.list) { for (const s of c.stones) s.ring = Math.max(0, s.ring - dt * 0.8); if (c.left > 0 && (c.left -= dt) <= 0) { c.left = 0; for (const s of c.stones) s.on = 0; this.g.ctx.audio.play('ui_back'); this.g.ctx.ui.toast('The stones fall silent'); } } }
  get active() { return this.list.find((c) => c.left > 0); }
}

/** Fallen gliders. One line each, and what they saw is marked on your chart. */
export class Wrecks {
  constructor(g) { this.g = g; }
  interact(p) { for (const w of L.WRECKS) if (!this.g.run.wrecks.includes(w.id) && Math.hypot(w.x - p.x, w.z - p.z) < 2.8 && Math.abs(w.y - p.y) < 2.5) return { d: 0.2, label: 'Read the flight log', fn: () => this.read(w) }; return null; }
  read(w) { const { g } = this, { ctx } = g; g.run.wrecks.push(w.id); const near = [...L.SHARDS.map((s) => ['s' + s.id, s, g.run.shards.includes(s.id)]), ...L.CHESTS.map((c) => ['c' + c.id, c, g.run.chests.includes(c.id)])].filter((q) => !q[2] && !g.run.seen.includes(q[0])).sort((a, b) => Math.hypot(a[1].x - w.x, a[1].z - w.z) - Math.hypot(b[1].x - w.x, b[1].z - w.z)).slice(0, 5); g.run.seen.push(...near.map((q) => q[0])); ctx.audio.play('paper'); ctx.ui.subtitle?.(w.who, w.line, 5200); g.player.actor.heal(20); ctx.ui.toast(near.length ? `${near.length} finds marked on the chart` : 'Nothing left to mark'); g.save(); }
}
