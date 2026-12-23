// A sensible, fallible player for balance tests. It only uses what a person could know: what rings, what was said, what it can see or hear.
// Runs in node (tools/verify/hollowbrook.mjs) and in the browser (?debug=1 -> __pq.realm.debug.bot(true)).
import * as THREE from 'three';
import { PathFollower } from '../../engine/nav.js';
import { clamp, rng, wrapAngle, approachAngle } from '../../engine/util.js';
import { HIDES, PATROL, ROOMS, roomAt, FINALE, U } from './layout.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), _a = V();
export class Bot {
  /** skill 0..1: how often it notices a tell, reacts to danger in time and holds its breath */
  constructor(sim, { skill = 0.75, seed = 7, doubt = 0.05, explore = true } = {}) { Object.assign(this, { sim, skill, doubt, explore }); this.r = rng(seed * 7919 + 13); this.f = new PathFollower(sim.nav, { repath: 0.4, stop: 0.3, reach: 0.28 }); this.f.t = 0; this.yaw = 0; this.pitch = 0; this.cool = 0; this.mode = ''; this.learn = {}; this.think = 0; this.fear = 0; this.goal = null; this.seenAt = -99; this.offs = [sim.on('line', (l) => this.#line(l)), sim.on('answer', () => { this.verdict = null; this.askAt = this.r() < 0.45; this.lineN = 0; }), sim.on('restored', () => { this.goal = null; this.f.clear(); this.fear = 0; this.flee = null; })]; this.stopT = 0; }
  dispose() { this.offs.forEach((f) => f()); }
  #line(l) {
    const s = l.s, tells = []; if (l.tell) tells.push(l.tell); if (s.hum && this.lineN === 0) tells.push('hum'); this.lineN++; const k = this.skill;
    for (const t of tells) { const p = clamp((t === 'hum' ? 0.35 : s.hard ? 0.34 : 0.52) * (0.6 + k * 0.6) + (this.learn[t] || 0) * 0.14 + (l.answer ? 0.15 : 0), 0, 0.96); if (this.r() < p) this.verdict ??= { t: 0.5 + this.r() * 1.1 }; } if (s.truth && s.clue !== 'tutorial' && this.r() < this.doubt * (1.4 - k)) this.verdict ??= { t: 0.8 };
    if (!s.truth && l.tell) this.learn[l.tell] = (this.learn[l.tell] || 0) + 1;
  }
  cmd(dt) {
    const { sim } = this, P = sim.player, C = sim.caller, c = { x: 0, z: 0, yaw: this.yaw, pitch: this.pitch, sprint: false, crouch: false, use: false, item: false, light: false, flare: false, hold: false, useHeld: false }; this.cool -= dt; this.think -= dt;
    if (sim.caught || sim.over) return c; const T = this.#danger(dt);
    if (sim.finale) return this.#escape(dt, c); if (sim.call) return this.#talk(dt, c, T); if (P.hide) return this.#hidden(dt, c); if (this.flee || T) { const q = this.#run(dt, c, T); if (q) return q; }
    if (sim.focus && !['bells', 'clock', 'dolls', 'jacks'].includes(this.doing)) { c.x = 1; return c; } if (!P.light && this.cool < 0) { c.light = true; this.cool = 0.4; }
    if (sim.ringing) { const r = sim.ringing, due = ['clock', 'bells', 'dolls'].some((k) => !sim.seals[k].solved && sim.known(k)); if (this.ringSeen !== r) { this.ringSeen = r; this.skip = sim.callN > 2 && r.phone.room !== P.room && (sim.phase === 'exchange' || sim.allKnown ? this.r() < 0.9 : due && this.r() < 0.6); } }
    if (sim.ringing && !this.skip) { this.doing = 'ring'; const p = sim.ringing.phone; return this.#use(dt, c, p.use, p.at, 'phone', sim.phase === 'prologue' ? 0 : 1); }
    const it = sim.items.find((i) => !i.taken && i.room === P.room && (i.kind === 'note' || P.oil < 72)); if (it && !(it.skip > sim.time)) { this.itemT = (this.itemT || 0) + dt; if (this.itemOf !== it) { this.itemOf = it; this.itemT = 0; } if (this.itemT > 9) { it.skip = sim.time + 60; this.itemT = 0; } this.doing = 'item'; return this.#use(dt, c, it.at, it.at, it.kind); }
    const cd = sim.candles.find((q) => q.room === P.room); if (cd && sim.time - (this.saved ?? -200) > 100 && !['hunt', 'summon', 'search'].includes(C.state)) { this.doing = 'candle'; const before = cd.last; const q = this.#use(dt, c, cd.at, cd.at, 'candle'); if (sim.hot?.kind === 'candle' && q.use) this.saved = sim.time; void before; return q; }
    if (sim.phase === 'exchange') return this.#exchange(dt, c);
    for (const k of ['clock', 'bells', 'dolls']) { const s = sim.seals[k]; if (!s.solved && sim.known(k)) return this.#solve(dt, c, s); }
    this.doing = 'wander'; if (!this.goal || this.stopT > 0) { this.stopT -= dt; if (this.stopT > 0) { c.yaw = this.yaw += Math.sin(sim.time) * dt * 0.6; return c; } const opts = PATROL.map((p) => ({ p, d: Math.hypot(p.x - P.pos.x, p.z - P.pos.z) + Math.abs(p.y - P.pos.y) * 3, s: sim.seenRooms[p.room] ? 1 : 0 })).filter((o) => o.d > 3).sort((a, b) => a.s * 14 + a.d + this.r() * 8 - (b.s * 14 + b.d + this.r() * 8)); this.goal = V(opts[0].p.x, opts[0].p.y, opts[0].p.z); this.goalT = 0; }
    this.goalT += dt; if (this.#walk(dt, c, this.goal) || this.goalT > 30) { this.goal = null; this.stopT = 1 + this.r() * 3; } return c;
  }
  #danger() { // what the bot believes about the Caller right now
    const { sim } = this, C = sim.caller, P = sim.player; if (!C.active || C.state === 'grab' || sim.grace > 6) return null; const d = C.dist, los = d < 16 && (this.losT = (this.losT || 0) - 1 / 60) <= 0 ? ((this.losT = 0.15), (this.los = sim.world.lineOfSight(_a.copy(P.pos).setY(P.pos.y + 1.6), C.pos.clone().setY(C.pos.y + 1.6)))) : this.los && d < 16; const heard = d < 8 * (0.7 + this.skill * 0.5) && Math.abs(C.pos.y - P.pos.y) < 2.2;
    if (los && d < 14) this.seenAt = sim.time; const hunted = C.state === 'hunt' || (C.state === 'summon' && sim.time - this.seenAt < 4) || (C.state === 'summon' && this.scared > 0); if (hunted) return { hunted: true, d, los }; if (los && d < 9) return { hunted: false, d, los }; if (heard && !los && d < 6) return { hunted: false, d, los: false }; return null;
  }
  #run(dt, c, T) {
    const { sim } = this, P = sim.player, C = sim.caller; if (T) this.fearT = 0; else this.fearT = (this.fearT || 0) + dt; if (this.fearT > (C.state === 'search' ? 7 : 3)) { this.flee = null; return null; }
    if (T?.hunted && T.d < 4.6 && T.los && P.light && P.oil >= 30 && this.r() < this.skill * 0.05) this.aimFlare = 0.7; // decides to flare
    if (this.aimFlare > 0) { this.aimFlare -= dt; const y = Math.atan2(-(C.pos.x - P.pos.x), -(C.pos.z - P.pos.z)); this.yaw = c.yaw = approachAngle(this.yaw, y, 9 * dt); if (Math.abs(wrapAngle(y - this.yaw)) < 0.3 && C.dist < 6.5) { c.flare = true; this.aimFlare = 0; this.flee = null; } return c; }
    if (!this.flee || (this.think < 0 && T?.hunted)) { this.think = 1.6; const me = P.pos; let best = null, bs = -1e9; const cands = [...HIDES.map((h) => ({ h, p: V(h.enter[0], h.y, h.enter[1]) })), ...PATROL.map((p) => ({ p: V(p.x, p.y, p.z) }))]; const path = (a, b) => { const q = sim.nav.path(a, b); if (!q) return null; let l = 0; for (let i = 1; i < q.length; i++) l += q[i].distanceTo(q[i - 1]); return { l, q }; };
      for (const k of cands.sort(() => this.r() - 0.5).slice(0, 14)) { const a = path(me, k.p); if (!a || a.l < 2) continue; const cd = k.p.distanceTo(C.pos); let q = cd * 0.5 - a.l * 0.35 + (k.h ? 3 : 0) + this.r() * 2; const n = a.q[1], away = n ? Math.hypot(n.x - C.pos.x, n.z - C.pos.z) - Math.hypot(me.x - C.pos.x, me.z - C.pos.z) : 0; q += clamp(away, -3, 3) * 1.6; if (cd < a.l * 0.7) q -= 5; if (q > bs) { bs = q; best = k; } } this.flee = best; }
    if (!this.flee) return null; c.sprint = !!T?.hunted || C.state === 'summon'; if (!T?.hunted && T) { c.crouch = T.d < 6; if (P.light && T.d < 8 && this.cool < 0 && this.r() < 0.5) { c.light = true; this.cool = 0.6; } }
    const h = this.flee.h; if (h && P.pos.distanceTo(this.flee.p) < 0.8) { const seen = T?.los && T.hunted; if (seen && this.r() < 0.9) { this.flee = null; return c; } this.#look(dt, V(h.eye[0], h.y + 1.1, h.eye[2]), c); if (sim.hot?.kind === 'hide' && this.cool < 0) { c.use = true; this.cool = 0.5; } this.#press(c); return c; }
    if (this.#walk(dt, c, this.flee.p, true)) this.flee = null; return c;
  }
  #press() {}
  #hidden(dt, c) {
    const { sim } = this, P = sim.player, C = sim.caller; this.flee = null; const h = P.hide; h.need ??= 5 + this.r() * 5; const near = C.dist < 9 && Math.abs(C.pos.y - P.pos.y) < 2.5; if (C.state === 'check' || (C.dist < 2.4 && near)) { h.react ??= this.r() < 0.45 + this.skill * 0.5 ? 0.35 : 1.4; h.react -= dt; c.hold = h.react < 0 && !P.gasp; } else h.react = undefined;
    if (P.hide.seen && C.state === 'hunt' && C.dist > 4 && h.t > 0.6) { c.use = true; return c; } if (h.t > h.need && !near && this.cool < 0) { c.use = true; this.cool = 1; } if (h.t > 40) c.use = this.cool < 0; return c;
  }
  #talk(dt, c, T) { const { sim } = this, k = sim.call; if (T?.hunted && T.d < 9 && k.i >= 0) { c.use = true; return c; } if (this.verdict) { this.verdict.t -= dt; if (this.verdict.t < 0) { c.use = true; this.verdict = null; } return c; } if (this.askAt && k.i >= 1 && !k.asked) { c.item = true; this.askAt = false; } return c; }
  #look(dt, p, c, rate = 6) { const P = this.sim.player, y = Math.atan2(-(p.x - P.pos.x), -(p.z - P.pos.z)), d = Math.hypot(p.x - P.pos.x, p.z - P.pos.z); this.yaw = c.yaw = approachAngle(this.yaw, y, rate * dt); this.pitch = c.pitch = clamp(Math.atan2(p.y - (P.pos.y + 1.62), Math.max(d, 0.3)), -1.2, 1); return Math.abs(wrapAngle(y - this.yaw)); }
  #walk(dt, c, goal, fast = false) {
    const { sim } = this, P = sim.player, D = this.f.update(dt, P.pos, goal); if (this.f.failed) return true; if (this.f.arrived) return true; const d = sim.doorAhead(P.pos, D, 1.0); if (d) { this.#look(dt, V(d.c.x, d.c.y + 1.15, d.c.z), c, 10); if (d.locked || d.jam) return true; if (sim.hot?.door === d && !d.open && this.cool < 0) { c.use = true; this.cool = 0.35; } if (d.open) return false; const n = Math.abs(d.vert ? d.c.x - P.pos.x : d.c.z - P.pos.z); if (n > 0.75) { c.x = D.x * 0.6; c.z = D.z * 0.6; } return false; }
    this.yaw = c.yaw = approachAngle(this.yaw, Math.atan2(-D.x, -D.z), 7 * dt); this.pitch = c.pitch = 0; c.x = D.x; c.z = D.z; if (fast) c.sprint = c.sprint || false; return false;
  }
  #use(dt, c, at, look, kind, hurry = 0) {
    const { sim } = this, P = sim.player, near = Math.hypot(at.x - P.pos.x, at.z - P.pos.z) < 1.35 && Math.abs(at.y - P.pos.y) < 2; if (hurry && P.stamina > 0.5 && sim.caller.dist > 12 && sim.ringing?.t > 18) c.sprint = true;
    if (near && this.sim.world.lineOfSight(_a.copy(P.pos).setY(P.pos.y + 1.5), V(look.x, look.y + 0.12, look.z)) || Math.hypot(at.x - P.pos.x, at.z - P.pos.z) < 0.5) { const off = this.#look(dt, look, c); if (sim.hot?.kind === kind && off < 0.5 && this.cool < 0) { c.use = true; this.cool = 0.45; } else if (off < 0.3 && sim.hot?.kind !== kind) { c.x = (look.x - P.pos.x) * 0.5; c.z = (look.z - P.pos.z) * 0.5; } return c; }
    this.#walk(dt, c, this.#stand(at)); return c;
  }
  /** Floor within arm's reach of a thing, on its own side of the wall */
  #stand(at) {
    if (this.standAt === at) return this.standP; const { nav } = this.sim, room = roomAt(at.x, at.y + 0.1, at.z); let best = at, bd = 1e9;
    for (const r of [0, 0.5, 0.8, 1.1]) for (let k = 0; k < 8; k++) { const n = nav.nearest(_a.set(at.x + Math.sin(k * 0.785) * r, at.y - 0.6, at.z + Math.cos(k * 0.785) * r), 1); if (n < 0) continue; const p = nav.point(n, V()), d = Math.hypot(p.x - at.x, p.z - at.z) + Math.abs(p.y + 0.7 - at.y); if (roomAt(p.x, p.y + 0.5, p.z) === room && d < bd) { bd = d; best = p; } }
    this.standAt = at; return (this.standP = best);
  }
  #aimAt(dt, c, s, i, n, span) { const lat = ((i + 0.5) / n - 0.5) * span, p = V(s.at.x + s.front[1] * lat, s.at.y, s.at.z - s.front[0] * lat); return this.#look(dt, p, c, 5); }
  #solve(dt, c, s) {
    const { sim } = this; this.doing = s.kind; if (sim.focus !== s) return this.#use(dt, c, s.use, s.at, 'seal'); c.yaw = this.yaw; if (this.cool > 0) { if (s.kind !== 'clock') this.#aimAt(dt, c, s, this.want ?? 2, 5, 1.7); return c; }
    if (s.kind === 'clock') { this.cool = 0.3; if (s.now === s.hour) c.item = true; else c.use = true; return c; } this.want = s.kind === 'bells' ? s.order[s.seq.length] : s.target; this.#aimAt(dt, c, s, this.want, 5, 1.7); if (s.aim === this.want) { c.use = true; this.cool = 0.7; } return c;
  }
  #exchange(dt, c) {
    const { sim } = this, e = FINALE.ember, at = V(e.use[0], U, e.use[1]), look = V(e.x, e.y, e.z); this.doing = 'jacks'; if (sim.jarOpen) return this.#use(dt, c, at, look, 'ember'); if (sim.focus?.kind !== 'jacks') { this.jackPick = undefined; return this.#use(dt, c, at, look, 'board'); }
    if (this.jackPick === undefined) { const good = sim.jacks.findIndex((j) => j.truth), alive = sim.jacks.map((j, i) => i).filter((i) => !sim.jacks[i].dead); this.jackPick = this.r() < 0.6 + this.skill * 0.35 ? good : alive[Math.floor(this.r() * alive.length)]; this.cool = 7; this.scan = 0; }
    if (this.cool > 0) { this.scan += dt; this.#aimAt(dt, c, sim.focus, Math.min(2, Math.floor(this.scan / 2.3)), 3, 1.5); return c; } this.#aimAt(dt, c, sim.focus, this.jackPick, 3, 1.5); if (sim.focus.aim === this.jackPick) { c.use = true; this.cool = 0.5; } return c;
  }
  #escape(dt, c) {
    const { sim } = this, P = sim.player, C = sim.caller, goal = V(0, 0, 8.1), end = P.room === 'foyer' && P.pos.z > 5.5;
    if (sim.finale.flares > 0 && C.state === 'chase' && C.dist < (end ? 5.5 : 2.4) && !(this.aimT < -1) && this.r() < 0.02 + this.skill * 0.12) this.aimT = 0.9; this.aimT = (this.aimT || 0) - dt; if (this.aimT > 0) { const y = Math.atan2(-(C.pos.x - P.pos.x), -(C.pos.z - P.pos.z)); this.yaw = c.yaw = approachAngle(this.yaw, y, 9 * dt); if (Math.abs(wrapAngle(y - this.yaw)) < 0.35) { c.flare = true; this.aimT = 0; } return c; } if (this.aimT < -2) this.aimT = 0;
    if (sim.hot?.kind === 'exit') { c.yaw = this.yaw; c.useHeld = true; return c; } if (Math.hypot(P.pos.x, P.pos.z - 9) < 1.5 && Math.abs(P.pos.y) < 1) { this.#look(dt, V(0, 1.2, 9), c, 8); return c; } this.#walk(dt, c, goal); c.sprint = this.r() < 0.6 + this.skill * 0.39; return c; }
}
/** Play one run to the end. Returns the balance numbers. */
export function playRun(sim, { bot = {}, dt = 1 / 60, limit = 2700, watch = null } = {}) {
  const b = new Bot(sim, bot), log = { won: false, time: 0, deaths: 0 }; let t = 0; sim.on('death', () => { log.deaths++; });
  while (t < limit && !sim.won) { if (sim.over && !sim.won) { t += 4; if (log.deaths >= 25) break; sim.respawn(); } sim.step(dt, b.cmd(dt)); t += dt; watch?.(sim, t, b); }
  b.dispose(); return { ...log, won: !!sim.won, time: t, stats: sim.stats, rank: sim.result().rank, score: sim.result().score, callerRooms: [...sim.caller.rooms], stuck: sim.caller.stuckCount || 0 };
}
void ROOMS;
