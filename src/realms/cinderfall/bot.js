// A stand-in player for balance runs. It only sees what a person could see, late: every enemy is read through a delay, timing carries
// error that shrinks with practice, and it sometimes fumbles. Drives ctx.input.bot, so it works in node and through window.__pq alike.
const wrap = (a) => { a = (a + Math.PI) % (2 * Math.PI); return (a < 0 ? a + 2 * Math.PI : a) - Math.PI; };
/** react: seconds from event to understanding. err: timing error (s, 1 sigma) on a move never seen; floor: after practice. fumble: chance to do nothing. parry: share of parryable swings it tries to parry once learned. greed: chance to take one hit too many. */
export const SKILLS = {
  novice: { react: 0.34, err: 0.26, floor: 0.12, learn: 12, fumble: 0.16, parry: 0.04, greed: 0.4 },
  competent: { react: 0.28, err: 0.2, floor: 0.085, learn: 9, fumble: 0.09, parry: 0.22, greed: 0.22 },
  expert: { react: 0.23, err: 0.12, floor: 0.045, learn: 5, fumble: 0.03, parry: 0.5, greed: 0.1 },
};
export class Bot {
  memory = {}; t = 0; plan = null; hist = []; busyUntil = 0; answered = null; side = 1; hurtBy = {};
  constructor(g, skill = 'competent', rand = Math.random) { this.g = g; this.R = rand; this.s = typeof skill === 'string' ? SKILLS[skill] : skill; this.in = g.ctx.input.bot; }
  gauss() { return Math.sqrt(-2 * Math.log(1 - this.R())) * Math.cos(6.283 * this.R()); }
  press(a, ms = 90, d = 0) { this.in.press(a, ms, d); }
  /** Move in a world direction (x, z), length 0..1. */
  go(x, z) { const y = this.g.cam.yaw; this.in.move(x * Math.cos(y) - z * Math.sin(y), -(x * Math.sin(y)) - z * Math.cos(y)); }
  stop() { this.in.move(0, 0); }
  err(id) { const n = this.memory[id] || 0, s = this.s; return s.floor + (s.err - s.floor) * Math.exp(-n / s.learn); }
  /** Walk along the nav grid. Returns true on arrival. */
  walk(goal, dt, { r = 0.8, sprint = true } = {}) {
    const g = this.g, p = g.player.pos, d = Math.hypot(goal[0] - p.x, goal[2] - p.z); if (d < r && Math.abs(goal[1] - p.y) < 1.2) { this.stop(); this.path = null; return true; }
    const key = goal.map(Math.round).join(); if (this.pathKey !== key || !this.path || (this.pathT -= dt) <= 0) { this.pathKey = key; this.pathT = 1.5; const V = p.clone().constructor; this.path = g.nav.path(p, new V(...goal), { maxNodes: 90000 }) || []; }
    while (this.path.length > 1 && Math.hypot(this.path[0].x - p.x, this.path[0].z - p.z) < 0.55) this.path.shift(); const e = this.path[0], q = !e || (this.path.length === 1 && Math.hypot(e.x - p.x, e.z - p.z) < 0.6) || (d < 3.2 && Math.abs(goal[1] - p.y) < 0.5) ? { x: goal[0], z: goal[2] } : e, l = Math.hypot(q.x - p.x, q.z - p.z) || 1; let x = (q.x - p.x) / l, z = (q.z - p.z) / l;
    if (this.last && Math.hypot(p.x - this.last.x, p.z - this.last.z) < 0.01) this.stuck = (this.stuck || 0) + dt; else this.stuck = 0; this.last = { x: p.x, z: p.z }; if (this.stuck > 0.6) { const a = Math.sin(this.t * 3) * 1.4, c = Math.cos(a), s = Math.sin(a); [x, z] = [x * c - z * s, x * s + z * c]; }
    this.go(x, z); if (sprint && !g.player.lock) this.press('sprint', 60); return false;
  }
  foesNear(r = 13) { const p = this.g.player.pos; return this.g.foes.filter((f) => f.aware && !f.dead && f.active && !f.gone && !f.spec.flee && f.near < r && Math.abs(f.pos.y - p.y) < 2.2).sort((a, b) => a.near - b.near); }
  /** Nothing knee-high between us. */
  open(f) { const p = this.g.player.pos, V = p.constructor; return this.g.world.lineOfSight(new V(p.x, p.y + 0.55, p.z), new V(f.pos.x, f.pos.y + 0.55, f.pos.z)); }
  /** One tick of fighting. */
  fight(dt) {
    this.t += dt; const g = this.g, p = g.player, s = this.s, foes = this.foesNear(26); if (!foes.length || p.dead) { this.plan = null; return false; }
    if (!p.lock && this.t > (this.lockT || 0)) { this.lockT = this.t + 0.5; this.press('lock', 60); } else if (p.lock && p.lock !== foes[0] && p.lock.near > foes[0].near + 2.5 && this.t > (this.lockT || 0)) { this.lockT = this.t + 0.7; this.press('lock', 60); this.press('lock', 60, 150); }
    const f = p.lock && !p.lock.dead ? p.lock : foes[0], d = f.near, to = { x: (f.pos.x - p.pos.x) / (d || 1), z: (f.pos.z - p.pos.z) / (d || 1) };
    // --- what the eyes report now happened `react` seconds ago
    this.hist.push({ t: this.t, st: foes.map((e) => ({ e, state: e.state, mv: e.mv, mt: e.t, crit: e.critOpen, d: e.near })), drink: false }); while (this.hist.length > 2 && this.hist[1].t <= this.t - s.react) this.hist.shift(); const seen = this.hist[0], me = seen.st.find((q) => q.e === f) || { state: 'engage', d };
    // --- threats: answer each swing once
    for (const q of seen.st) {
      if (q.state !== 'attack' || !q.mv || q.mv === this.answered || q.mv.botDone) continue; const m = q.mv, reach = m.range[1] + (m.lunge || 0) + 1; if (m.shot ? q.d > 26 : m.cast || m.rain ? false : q.d > reach) continue; m.botDone = true; const id = q.e.kind + ':' + m.id; if (this.R() < s.fumble) { this.memory[id] = (this.memory[id] || 0) + 1; continue; }
      const left = m.windup - q.mt - s.react, e = this.err(id) * this.gauss(), known = this.memory[id] || 0; this.memory[id] = known + 1; let at = left + e; if (m.id === 'arrears' || m.id === 'late') { if (known < 3 && this.R() < 0.55 - known * 0.15) at = Math.min(at, 0.72 - q.mt + 0.1 * this.gauss()); } if (m.shot) at += q.d / 27;
      const parry = m.tell !== 'red' && !m.shot && known >= 2 && this.R() < s.parry && !p.busy; this.plan = { kind: parry ? 'parry' : 'roll', at: this.t + Math.max(0, at - (parry ? 0.12 : 0.16)), from: q.e, m }; 
    }
    // --- ground hazards: walk or roll out of rings, roll through waves
    let hx = 0, hz = 0, danger = false; for (const k of g.hazards.strikes) { if (k.t < s.react) continue; const dx = p.pos.x - k.p.x, dz = p.pos.z - k.p.z, l = Math.hypot(dx, dz); if (l < k.radius + 0.5) { const w = l || 1; hx += l ? dx / w : 1; hz += l ? dz / w : 0; danger = true; if (k.delay - k.t < 0.35 && l < k.radius && !p.busy && this.t > this.busyUntil && !this.plan) { this.go(hx, hz); this.press('dodge', 60); this.busyUntil = this.t + 0.5; } } }
    for (const w of g.hazards.waves) { const gap = Math.hypot(p.pos.x - w.p.x, p.pos.z - w.p.z) - w.r; if (!w.done && !w.bot && gap < 1.7 && gap > 0 && w.r > 2.2) { w.bot = true; if (this.R() > s.fumble) this.plan ||= { kind: 'roll', at: this.t + Math.max(0, (gap - 0.8) / w.speed + 0.5 * this.err('wave') * this.gauss()), from: f, m: { id: 'wave' } }; } }
    for (const c of g.hazards.coins.live) { const l = c.pos.distanceTo(p.pos); if (!c.hit.bot && l < 5.5) { c.hit.bot = true; if (this.R() > s.fumble && !this.plan) this.plan = { kind: 'roll', at: this.t + 0.12 + 0.5 * this.err('coin') * Math.abs(this.gauss()), from: f, m: { id: 'coin' } }; } }
    // --- carry out the plan
    const P = this.plan; if (P) {
      if (this.t >= P.at) { this.plan = null; this.busyUntil = this.t + 0.3; if (P.kind === 'parry') { this.press('parry', 60); } else { const q = P.from, l = q.near || 1, ox = (q.pos.x - p.pos.x) / l, oz = (q.pos.z - p.pos.z) / l; this.side = this.R() < 0.5 ? -1 : 1; const into = q.near < 5 ? 0.55 : 0.1; this.go(ox * into - oz * this.side, oz * into + ox * this.side); this.press('dodge', 60); this.rollT = this.t + 0.12; } return true; }
      // wait for it: no new swings once the blow is close
      if (P.at - this.t < 0.75) { if (P.from.near < 3 && !p.busy) this.go(-to.x * 0.5 + to.z * 0.6 * this.side, -to.z * 0.5 - to.x * 0.6 * this.side); return true; }
    }
    if (this.t < (this.rollT || 0)) return true; if (danger) { const l = Math.hypot(hx, hz) || 1; this.go(hx / l, hz / l); return true; }
    if (p.busy && p.state !== 'attack') { return true; }
    const hpK = p.actor.hp / p.actor.maxHp, st = p.actor.stamina, idle = me.state !== 'attack' || (me.mv && me.mt > me.mv.windup + (me.mv.h1 - me.mv.h0) && !me.mv.follow), others = foes.filter((e) => e !== f && e.near < 5).length;
    // --- drink when there is air
    if (hpK < 0.5 && p.flasks > 0 && !p.busy && !me.crit) { if (idle && (d > 5.5 || (me.state === 'attack' && d > 3) || hpK < 0.25)) { this.press('heal', 60); this.busyUntil = this.t + 1; this.go(-to.x, -to.z); return true; } this.go(-to.x, -to.z); if (this.R() < dt * 1.2 && st > 40) { this.press('sprint', 400); } return true; }
    const range = 1.55 + f.actor.radius; if (me.crit) { if (d < range + 0.6) { this.press('attack', 60); this.busyUntil = this.t + 0.4; this.stop(); } else { this.go(to.x, to.z); this.press('sprint', 60); } return true; }
    // --- offence: punish recovery, poke in neutral, stop with stamina in hand
    const punish = me.state === 'attack' && idle, guard = f.actor.blocking; if (d > range || !this.open(f)) { if (!this.open(f)) { this.walk([f.pos.x, f.pos.y, f.pos.z], dt, { r: 0.5, sprint: false }); return true; } if (st > 45 || d > 6) this.go(to.x, to.z); else this.go(to.z * this.side * 0.6, -to.x * this.side * 0.6); if (d > 7) this.press('sprint', 60); return true; }
    if (this.t > this.busyUntil && idle && st > 38 && others < 2) { if (guard && this.R() < 0.6) { this.press('heavy', 500); this.busyUntil = this.t + 1.2; } else { const n = punish ? 2 : 1 + (this.R() < s.greed); for (let i = 0; i < n; i++) this.press('attack', 60, i * 400); this.busyUntil = this.t + n * 0.42 + 0.12 + (punish ? 0 : 0.35 + this.R() * 0.5); } this.go(to.x * 0.3, to.z * 0.3); return true; }
    if (!p.busy) this.go(to.z * this.side * 0.6 - to.x * 0.35, -to.x * this.side * 0.6 - to.z * 0.35); if (this.R() < dt * 0.5) this.side *= -1; return true;
  }
  died() { this.plan = null; this.hist = []; this.busyUntil = this.rollT = 0; this.lockT = 0; this.path = null; this.in.release(); }
}
const near2 = (p, a, r) => Math.hypot(a[0] - p.x, a[2] - p.z) < r && Math.abs(a[1] - p.y) < 1.4;
/** Plays the whole realm from wherever it stands: fights what notices it, walks on, rests, levels, pulls the lever, beats the king. */
export class Climber extends Bot {
  constructor(g, skill, rand, { L, choose, optional = false }) { super(g, skill, rand); Object.assign(this, { L, choose, optional, marks: [], next: {}, wait: 0 }); }
  mark(n) { if (!this.marks.some((m) => m[0] === n)) this.marks.push([n, +this.g.run.time.toFixed(1), this.g.run.deaths]); }
  /** Stand at `at`, wait for the prompt with this id, press interact. */
  use(id, at, dt, r = 0.7) { const g = this.g; if (g.target?.id === id) { this.stop(); if ((this.wait -= dt) <= 0) { this.press('interact', 60); this.wait = 0.8; } return; } this.walk(at, dt, { r: Math.min(r, 0.45), sprint: !near2(g.player.pos, at, 3) }); }
  tick(dt) {
    const g = this.g, p = g.player, f = g.run.flags, M = this.L.MARKERS; if (g.finished) return; if (p.dead) { if (!this.wasDead) { this.wasDead = true; this.died(); } return; } this.wasDead = false;
    if (g.busyMenu) { this.stop(); if (f.lift) this.next.lift = 1; if (g.menu && (this.wait -= dt) <= 0) { this.wait = 0.3; const can = g.run.cinders >= g.levelCost(); this.choose(can ? [0, 1, 0, 1, 2][(g.run.levels.vigor + g.run.levels.edge + g.run.levels.breath) % 5] : g.menu.length - 1); } return; }
    if (this.fight(dt)) return; if (p.lock) this.press('lock', 60); if (p.busy) return this.stop();
    if (p.actor.hp < p.actor.maxHp * 0.6 && p.flasks > 0 && !g.fight) { this.press('heal', 60); return; } if (p.actor.hp < p.actor.maxHp && p.drinking) return;
    const s = g.run.stain; if (s && !g.fight && near2(p.pos, s.at, 9)) return this.use('stain', s.at, dt);
    if (g.fight) return this.stop();
    if (!f.litGate) return this.use('shrine', M.shrineGate.stand, dt); this.mark('court shrine');
    if (!f.warden) { if (p.pos.x < -17 && p.pos.z > -8 && p.pos.y > 3.5) this.mark('terrace'); else if (p.pos.z < 0) this.mark('square'); this.walk([-23, 4, 8], dt); return; } this.mark('warden down');
    if (!f.lift && !f.litHall) { if (Math.abs(p.pos.x + 23) < 1.2 && Math.abs(p.pos.z - 30) < 1.2) return this.use('ride', [-23, 4, 30], dt); return this.walk([-23, 4, 30], dt, { r: 0.6 }); }
    if (f.lift && !this.next.lift) { this.mark('lift'); if (p.pos.y < 0.4 && g.lift.y < 0.05) return this.use('shrine', M.shrineGate.stand, dt); if (p.pos.y < 0.4) return this.stop(); if (!near2(p.pos, [-23, g.lift.y, 30], 2.2)) this.next.lift = 1; return this.stop(); }
    if (!f.litHall) { // back up: by the lift when it is down here, else by the road
      if (p.pos.y < 3 && p.pos.z > 20) { if (g.lift.to !== 0) return this.use('liftLow', M.leverLiftLow.use, dt); if (g.lift.y > 0.01) return this.stop(); if (near2(p.pos, [-23, 0, 30], 0.8)) return this.use('ride', [-23, 0, 30], dt); return this.walk([-23, 0, 30], dt, { r: 0.5 }); }
      if (near2(p.pos, [-23, g.lift.y, 30], 2) && g.lift.y !== g.lift.to) return this.stop(); if (p.pos.y > 3.5 && p.pos.z > 27 && p.pos.x < -20) return Math.abs(p.pos.x + 23) > 0.5 ? this.go(Math.sign(-23 - p.pos.x), 0) : this.go(0, -1); if (p.pos.y > 7.4) this.mark('rampart'); if (!f.gate && p.pos.z < -25) return this.use('gate', M.leverGate.use, dt); return this.use('shrine2', M.shrineHall.stand, dt); }
    this.mark('hall shrine'); if (!f.gate) return this.use('gate', M.leverGate.use, dt); this.mark('great gate'); if (!f.kingDead) return this.use('veil', M.veil.at, dt);
    this.mark('king down'); if (g.ember.visible) this.use('ember', g.ember.position.toArray().map((v, i) => (i === 1 ? p.pos.y : v)), dt, 1); else this.stop();
  }
}
