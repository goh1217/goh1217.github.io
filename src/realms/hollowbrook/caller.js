// The Caller: a stalker you can learn. Sense -> decide -> move. Everything it does has a sound or a pose before it has a consequence.
//   patrol       walks the house. A director keeps it near enough to matter and sends it away before it wears out its welcome
//   calling      stands still, hand to its receiver, for as long as a FALSE call lasts (it cannot walk and talk)
//   investigate  goes to a noise. summon: it knows where you were (you trusted it, or broke a seal badly)
//   hunt         sees you, or did a moment ago -> search -> gives up and leaves the area
//   stunned, retreat (after a catch), grab, chase (finale), dormant/glimpse (opening)
import * as THREE from 'three';
import { PathFollower } from '../../engine/nav.js';
import { clamp, damp, dampAngle, wrapAngle } from '../../engine/util.js';
import { HIDES, PATROL, roomAt } from './layout.js';

export const TUNE = {
  story: { walk: 1.25, seek: 1.9, summon: 2.5, hunt: 3.35, chase: 3.9, sight: 0.75, hear: 0.75, notice: 0.7, memory: 1.0, search: 2, searchTime: 1.9, checkHide: 0.15, stun: 5, lonely: 70, grace: 26, door: [1.1, 0.9] },
  standard: { walk: 1.5, seek: 2.4, summon: 3.3, hunt: 4.1, chase: 4.4, sight: 1.12, hear: 1.2, notice: 1.25, memory: 2.3, search: 4, searchTime: 2.1, checkHide: 0.42, stun: 3.1, lonely: 26, grace: 14, door: [0.95, 0.65] },
  nightmare: { walk: 1.6, seek: 2.6, summon: 3.5, hunt: 4.3, chase: 4.45, sight: 1.15, hear: 1.2, notice: 1.35, memory: 2.2, search: 4, searchTime: 2.2, checkHide: 0.48, stun: 2.7, lonely: 30, grace: 15, door: [0.8, 0.45] },
};
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), _a = V(), _b = V(), _p = V();
const EYE = 1.95;

export class Caller {
  constructor(sim) {
    this.sim = sim; this.body = sim.world.createBody({ radius: 0.3, height: 1.95, solid: false }); this.pos = this.body.position; this.follow = new PathFollower(sim.nav, { repath: 0.35, stop: 0.45, reach: 0.3 }); this.follow.t = 0; // no Math.random in a run: a seed replays exactly
    this.stops = PATROL.map((p, i) => ({ i, p: V(p.x, p.y, p.z), room: roomAt(p.x, p.y + 1, p.z), seen: -60 - i })); this.set('dormant'); this.yaw = 0; this.head = 0; this.speed = 0; this.detect = 0; this.menace = 0; this.lonely = 0; this.relief = 0; this.goal = V(); this.lastSeen = V(); this.lastVel = V(); this.lostT = 99; this.sees = false; this.senseT = 0; this.stuckT = 0; this.stunResist = 0; this.deaf = 0; this.anger = 0; this.rooms = new Set(); this.visited = {}; this.pose = 'idle'; this.close = 0; this.watch = V(); this.watchT = 0;
  }
  get tune() { return TUNE[this.sim.difficulty] || TUNE.standard; }
  get dist() { return this.pos.distanceTo(this.sim.player.pos); }
  /** 0 at the start of the night .. 1 with every seal open: it walks nearer, rests less, looks harder */
  get bold() { return this.sim.difficulty === 'story' ? this.anger * 0.12 : Math.min(1, this.anger / 3); }
  get active() { return this.state !== 'dormant'; }
  get hostile() { return this.state === 'hunt' || this.state === 'chase' || this.state === 'summon'; }
  /** 0 calm .. 1 hunting: what music, static and the line in the HUD show. */
  get threat() {
    const d = this.dist, near = clamp(1 - (d - 3) / 13), same = Math.abs(this.pos.y - this.sim.player.pos.y) < 2.2 ? 1 : 0.5; if (!this.active) return 0;
    return clamp({ hunt: 1, chase: 1, grab: 1, summon: 0.72 + near * 0.2, search: 0.55 + near * 0.25, check: 0.7, investigate: 0.32 + near * 0.4 * same, stunned: 0.6, retreat: near * 0.2, glimpse: 0.3 }[this.state] ?? near * 0.45 * same + this.detect * 0.4);
  }
  place(p, yaw = 0) { this.body.teleport(p.x, p.y + 0.02, p.z); this.yaw = yaw; this.follow.clear(); this.stuckT = 0; this.watch.copy(this.pos); this.watchT = 0; }
  set(state, o = {}) {
    const from = this.state; if (state === from && !o.force) return; this.state = state; this.t = 0; this.wait = 0; this.door = null; if (this.follow) this.follow.clear(); if (state !== 'hunt') this.reach = null;
    if (state === 'hunt') { this.sim.stats.hunts++; this.lostT = 0; this.why = o.why || this.why || 'sight'; this.menace += 0.15; } this.sim.emit('caller', { state, from, why: o.why });
  }

  // ---- senses
  #sense(dt) {
    const { sim } = this, P = sim.player, T = this.tune, d = this.dist; this.senseT -= dt; const blind = this.state === 'retreat' || this.state === 'stunned' || this.state === 'grab' || this.state === 'glimpse' || sim.grace > 0 || sim.debugGhost;
    if (this.senseT <= 0) { this.senseT = 0.1; this.clear = !blind && d < 22 && this.#los(); }
    let rate = 0; const hunting = this.state === 'hunt'; this.sees = false;
    if (!blind && this.clear && !P.hide) {
      const to = Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z), off = Math.abs(wrapAngle(to - this.yaw - this.head * 0.6)), cone = hunting ? 1.75 : this.state === 'search' ? 1.15 : 0.95;
      const range = (hunting ? 17 : P.exposure) * (hunting ? 1 : T.sight), touch = d < (P.crouch ? 1.0 : 1.7);
      if ((off < cone && d < range) || touch) { this.sees = true; const k = clamp(1 - d / range); rate = (0.5 + 3.4 * k * k + (touch ? 2.5 : 0)) * T.notice * (1 + 0.25 * this.bold) * (off > 0.6 && !hunting ? 0.55 : 1); }
    }
    this.detect = clamp(this.detect + (rate > 0 ? rate : -0.4) * dt);
    if (this.sees && (hunting || this.detect > 0.3)) { this.lastSeen.copy(P.pos); this.lastVel.copy(P.body.velocity).setY(0); this.lostT = 0; } else this.lostT += dt;
  }
  #los() { // chest and head; a crouched player shows less
    const P = this.sim.player, w = this.sim.world; _a.copy(this.pos).setY(this.pos.y + EYE); const h = P.crouch ? 0.9 : 1.6; _b.copy(P.pos).setY(P.pos.y + h); if (w.lineOfSight(_a, _b)) return true; _b.y = P.pos.y + (P.crouch ? 0.5 : 1.0); return w.lineOfSight(_a, _b);
  }
  /** A sound at p. Returns true when it reacts. loud: it always comes. */
  hear(p, radius, kind, loud = false) {
    if (!this.active || this.deaf > 0 || ['stunned', 'retreat', 'grab', 'chase', 'glimpse', 'check'].includes(this.state) || this.sim.debugGhost) return false; if (this.sim.grace > 0 && kind !== 'ring') return false;
    const dy = Math.abs(p.y - this.pos.y), d = Math.hypot(p.x - this.pos.x, p.z - this.pos.z) + dy * 1.6; if (!loud && d > radius * this.tune.hear) return false;
    if (this.state === 'calling' && !loud) return false; // busy talking
    if (this.state === 'hunt') { if (this.lostT > 0.4 && kind !== 'ring') { this.lastSeen.copy(p); this.lostT = Math.min(this.lostT, 0.6); this.heardT = this.sim.time; } return true; }
    if (this.state === 'summon' && !loud) return false; if (this.state === 'search') { if (kind === 'ring') return false; this.points = [{ p: this.#fuzz(p, d * 0.12) }, ...(this.points || [])].slice(0, 4); this.why = 'sound'; return true; }
    this.why = 'sound'; this.goal.copy(this.#fuzz(p, d * 0.15)); this.set(loud ? 'summon' : 'investigate', { force: true, why: kind }); return true;
  }
  #fuzz(p, r) { const { rng, nav } = this.sim; if (r < 0.6) return p.clone(); return nav.randomNear(p, 0, r, rng) || p.clone(); }

  // ---- orders from the game
  summon(p, why) { if (this.state === 'dormant' || this.state === 'glimpse') this.wake(); this.goal.copy(p); this.why = why; this.sim.grace = 0; this.deaf = 0; this.set('summon', { force: true, why }); }
  wake() { if (this.state === 'dormant' || this.state === 'glimpse') { this.set('patrol'); this.stop = null; } }
  startCall() { if (['patrol', 'investigate', 'dormant', 'retreat'].includes(this.state)) this.set('calling'); }
  endCall() { if (this.state === 'calling') { this.set('patrol'); this.stop = null; } }
  lure(p) { if (['hunt', 'grab', 'chase', 'stunned'].includes(this.state)) return; this.goal.copy(p); this.why = 'lure'; this.set('investigate', { force: true, why: 'lure' }); this.relief = 22; this.menace = Math.max(0, this.menace - 0.4); this.detect = 0; }
  stun() { const T = this.tune, s = T.stun * (this.stunResist > 0 ? 0.55 : 1); this.stunResist = 26; this.stunFor = s; this.detect = 0; this.set('stunned', { force: true }); return s; }
  retreat() { const far = this.#far(); this.goal.copy(far.p); this.set('retreat', { force: true }); this.detect = 0; this.menace = 0; this.relief = 25; }
  #far() { const P = this.sim.player.pos; return this.stops.reduce((a, b) => (this.#walk(b.p, P) > this.#walk(a.p, P) ? b : a)); }
  #walk(a, b) { return Math.hypot(a.x - b.x, a.z - b.z) + Math.abs(a.y - b.y) * 3.2; }

  /** Picked up a phone that nobody answered. Then it goes somewhere else. */
  answered(ph) { this.set('investigate', { force: true, why: 'ring' }); this.wait = 3.6; this.pose = 'call'; this.relief = 14; this.sim.emit('callerIdle', { pose: 'call' }); this.goal.copy(ph.use); }

  // ---- movement
  #go(dt, goal, speed, turn = 7) {
    const { sim } = this, D = this.follow.update(dt, this.pos, goal);
    if (this.door) { this.door.t -= dt; this.speed = damp(this.speed, 0, 14, dt); if (this.door.t <= 0) { sim.openDoor(this.door.d, this.pos, this.hostile ? 'burst' : 'creak'); this.door = null; } this.#drive(dt, 0, 0); return false; }
    if (this.follow.failed) { this.failT = (this.failT || 0) + dt; this.#drive(dt, 0, 0); return this.failT > 0.4 ? ((this.failT = 0), true) : false; } this.failT = 0; // no way there: treat as done
    if (this.follow.arrived) { this.speed = damp(this.speed, 0, 10, dt); this.#drive(dt, 0, 0); return true; }
    const d = sim.doorAhead(this.pos, D, 0.85); if (d) { this.door = { d, t: this.tune.door[this.hostile ? 1 : 0] * (this.state === 'chase' ? 0.5 : 1) }; sim.emit('doorTry', { door: d, hunt: this.hostile }); return false; }
    this.yaw = dampAngle(this.yaw, Math.atan2(D.x, D.z), turn, dt); const facing = clamp(Math.cos(wrapAngle(Math.atan2(D.x, D.z) - this.yaw)) * 0.75 + 0.25, 0.15, 1); this.speed = damp(this.speed, speed * facing, 6, dt); this.#drive(dt, D.x * this.speed, D.z * this.speed);
    if (this.watch.distanceTo(this.pos) > 0.5) { this.watch.copy(this.pos); this.watchT = 0; } else if ((this.watchT += dt) > 2.4) { this.watchT = 0; this.stuckCount = (this.stuckCount || 0) + 1; this.sim.emit('stuck', { state: this.state, x: this.pos.x, y: this.pos.y, z: this.pos.z, gx: goal.x, gy: goal.y, gz: goal.z, dx: D.x, dz: D.z }); this.follow.clear(); const n = sim.nav.nearest(this.pos); if (n >= 0) { sim.nav.point(n, _p); this.body.teleport(_p.x, _p.y + 0.02, _p.z); } return this.state === 'patrol' || this.state === 'investigate' || this.state === 'search'; }
    return false;
  }
  #drive(dt, x, z) { const v = this.body.velocity; v.x = x; v.z = z; this.body.move(dt); this.vel = this.speed; }
  #face(p, dt, rate = 6) { this.yaw = dampAngle(this.yaw, Math.atan2(p.x - this.pos.x, p.z - this.pos.z), rate, dt); }
  #still(dt) { this.speed = damp(this.speed, 0, 9, dt); this.#drive(dt, 0, 0); }

  // ---- decisions
  #pickStop() {
    const { sim } = this, P = sim.player.pos, now = sim.time, near = this.lonely > this.tune.lonely * (1 - 0.45 * this.bold) && this.relief <= 0, last = this.stop?.room; let best = null, bs = -1e9;
    for (const s of this.stops) { if (s === this.stop) continue; const toP = this.#walk(s.p, P), me = this.#walk(s.p, this.pos); let q = Math.min(3, (now - s.seen) / 60) - me / 26 + sim.rng() * 0.9; if (s.room === last) q -= 0.3; if (this.relief > 0) q += toP > 13 ? 1.2 : -4; else if (near) q += toP < 12 && toP > 3 ? 3 : -toP / 12; if (sim.player.hide && toP < 5) q -= 3; if (q > bs) { bs = q; best = s; } }
    if (near) this.lonely = 0; this.stop = best; this.goal.copy(best.p);
  }
  #startSearch() {
    const { sim } = this, T = this.tune, L = this.lastSeen, pts = [], ahead = sim.nav.nearest(_p.copy(L).addScaledVector(this.lastVel, 1.1)); if (ahead >= 0) pts.push({ p: sim.nav.point(ahead) });
    const hides = HIDES.map((h) => ({ h, d: this.#walk(_p.set(h.enter[0], h.y, h.enter[1]), L) })).filter((q) => q.d < 8.5).sort((a, b) => a.d - b.d); for (const { h } of hides) if (sim.rng() < T.checkHide + 0.12 * this.bold) pts.push({ hide: h, p: V(h.enter[0], h.y, h.enter[1]) });
    for (let i = 0; i < T.search; i++) { const p = sim.nav.randomNear(L, 2.5, 7.5, sim.rng); if (p) pts.push({ p }); } this.points = pts.slice(0, T.search + 1); this.center = L.clone(); this.set('search');
  }
  #leave() { this.relief = 16; this.menace = Math.max(0, this.menace - 0.5); this.detect = 0; this.stop = null; this.set('patrol'); }

  update(dt) {
    const { sim } = this, P = sim.player, T = this.tune; this.t += dt; this.stunResist -= dt; this.relief -= dt * (1 + 0.7 * this.bold); this.deaf -= dt; if (this.state === 'dormant') return; this.#sense(dt); const d = this.dist, rm = roomAt(this.pos.x, this.pos.y + 1, this.pos.z); if (rm) { this.rooms.add(rm); this.visited[rm] = (this.visited[rm] || 0) + dt; }
    // director
    const close = d < 9 && Math.abs(this.pos.y - P.pos.y) < 2.5; this.menace = clamp(this.menace + (this.state === 'hunt' ? 0.05 : close ? 0.035 : -0.018) * dt, 0, 1.2); this.lonely = close ? 0 : this.lonely + dt; if (this.menace > 1 + 0.15 * this.bold && ['patrol', 'investigate'].includes(this.state)) { this.menace = 0.15; this.relief = 26; this.stop = null; }
    this.close = close && this.state !== 'hunt' ? this.close + dt : 0; if (this.close > 30 && ['patrol', 'investigate', 'search'].includes(this.state) && this.detect < 0.2) { this.close = 0; this.#leave(); } // never camps
    if (this.sees && this.detect >= 1 && !['hunt', 'chase', 'grab', 'stunned', 'retreat'].includes(this.state)) this.set('hunt', { why: P.light ? 'light' : 'sight' });
    const look = this.detect > 0.25 && this.sees ? wrapAngle(Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z) - this.yaw) : 0; this.head = damp(this.head, clamp(look, -1.3, 1.3), 5, dt);
    this[this.state + '_']?.(dt, d, T, P);
  }
  /** The first sighting, once per run and harmless: far down the hall in one lightning flash, much nearer in the next, gone in the third. */
  glimpse_(dt, d, T, P) {
    const { sim } = this; this.speed = 0; this.act ||= 0; this.head = 0;
    if (this.act === 0) { if (this.t > 55) return this.#glimpseOver(false); if ((this.wait -= dt) > 0 || P.hide || sim.call) return; this.wait = 0.12; for (const p of this.#stages(P)) if (sim.canSee(p, 1.7)) { this.line = p.clone().sub(P.pos).setY(0); this.place(p, Math.atan2(P.pos.x - p.x, P.pos.z - p.z)); this.act = 1; this.t = 0; sim.emit('apparition', { n: 1 }); return; } return; }
    this.yaw = Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z);
    if (this.act === 1 && this.t > 2.1) { this.act = 2; this.t = 0; sim.emit('blackout', { t: 0.75 }); return; }
    if (this.act === 2 && this.t > 0.6) { this.act = 3; this.t = 0; const dir = V(this.pos.x - P.pos.x, 0, this.pos.z - P.pos.z).normalize(), n = this.pos.distanceTo(P.pos) > 6.5 && Math.abs(this.pos.y - P.pos.y) < 1 ? sim.nav.nearest(_p.copy(P.pos).addScaledVector(dir, 4.2)) : -1; if (n >= 0) this.place(sim.nav.point(n, _p).clone(), this.yaw); sim.emit('apparition', { n: 2 }); return; }
    if (this.act === 3 && this.t > 1.7) { this.act = 4; this.t = 0; sim.emit('blackout', { t: 1.1 }); return; } if (this.act === 4 && this.t > 0.5) this.#glimpseOver(true);
  }
  #stages(P) { const y = P.pos.y, out = []; if (P.room === 'hall' || P.room === 'landing') for (const s of [-1, 1]) { const x = clamp(P.pos.x + s * 11, -10, 10); if (Math.abs(x - P.pos.x) > 7) out.push(V(x, y, -0.5)); } if (P.room === 'foyer') out.push(V(-0.6, 3.8, 2.1)); return out; }
  #glimpseOver(seen) { this.act = 0; const far = this.#far(); this.place(far.p, 0); this.sim.emit('glimpsed', { seen }); this.set('patrol'); this.relief = seen ? 24 : 10; this.stop = null; }
  calling_(dt) { this.#still(dt); }
  patrol_(dt) {
    if (this.detect > 0.42 && this.sees && !this.wait) { this.goal.copy(this.lastSeen); this.why = 'sight'; this.set('investigate', { why: 'sight' }); return; }
    if (this.wait > 0) { this.#still(dt); this.wait -= dt; if (this.wait <= 0) { this.wait = 0; this.stop = null; } return; } if (!this.stop) this.#pickStop();
    if (this.#go(dt, this.goal, this.tune.walk + this.bold * 0.3)) { this.stop.seen = this.sim.time; this.wait = 1.6 + this.sim.rng() * 2.4; this.pose = this.sim.rng() < 0.5 ? 'listen' : 'idle'; this.sim.emit('callerIdle', { pose: this.pose }); }
  }
  investigate_(dt) {
    if (this.wait > 0) { this.#still(dt); if (this.detect > 0.25 && this.sees) this.#face(this.lastSeen, dt); this.wait -= dt; if (this.wait <= 0) this.#leaveSoft(); return; }
    const slow = this.why === 'sight' && this.t < 0.7; if (slow) { this.#still(dt); this.#face(this.goal, dt, 8); return; } if (this.t > 40 || this.#go(dt, this.goal, this.why === 'lure' ? this.tune.seek * 1.15 : this.tune.seek)) { this.wait = this.why === 'lure' ? 5 : 3; this.pose = 'search'; this.sim.emit('callerIdle', { pose: 'search' }); }
  }
  #leaveSoft() { this.stop = null; this.set('patrol'); }
  hunt_(dt, d, T, P) {
    if (this.reach) return this.#reaching(dt, d, P);
    if (P.hide) { const h = P.hide; if (h.seen) { _p.set(h.def.enter[0], h.def.y, h.def.enter[1]); if (this.#go(dt, _p, T.hunt) || this.pos.distanceTo(_p) < 0.8) { this.#still(dt); this.#face(P.pos, dt, 10); this.wait += dt; if (this.wait > 0.7) this.sim.catchPlayer('sawhide'); } return; } }
    const fresh = this.lostT < T.memory && !P.hide; const goal = fresh ? P.pos : this.lastSeen; if (fresh) this.lastSeen.copy(P.pos);
    if (fresh && d < 1.75 && this.clear && Math.abs(P.pos.y - this.pos.y) < 1.2 && !(this.cool > 0)) { this.reach = { t: 0, hit: false }; this.sim.emit('reach', {}); return; } this.cool = Math.max(0, (this.cool || 0) - dt);
    const arrived = this.#go(dt, goal, (T.hunt + this.anger * 0.05) * (this.cool > 0 ? 0.45 : 1), 10); if (!fresh && (arrived || this.lostT > 7)) this.#startSearch();
  }
  #reaching(dt, d, P) { // lurk_reach: 0.26 s of warning, hand closes at 0.34-0.54, then it has to gather itself
    const r = this.reach; r.t += dt; if (r.t < 0.3) this.#face(P.pos, dt, 9); const sp = r.t > 0.24 && r.t < 0.56 ? 3.4 : 0; this.#drive(dt, Math.sin(this.yaw) * sp, Math.cos(this.yaw) * sp); const fwd = Math.cos(wrapAngle(Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z) - this.yaw));
    if (r.t > 0.34 && r.t < 0.56 && this.dist < 1.12 && fwd > 0.35 && !P.hide && this.#los()) { this.reach = null; return this.sim.catchPlayer(this.why); } if (r.t > 1.05) { this.reach = null; this.cool = 0.9; this.speed = 1; }
  }
  search_(dt, d) {
    if (this.wait > 0) { this.#still(dt); this.yaw += Math.sin(this.t * 1.7) * 0.7 * dt; this.wait -= dt; if (this.wait <= 0) { this.wait = 0; this.cur = null; } return; }
    this.cur ||= this.points.shift(); if (!this.cur || this.t > 26) { this.cur = null; return this.#leave(); }
    if (this.#go(dt, this.cur.p, this.tune.seek)) { if (this.cur.hide) { this.checking = this.cur.hide; this.cur = null; this.back = this.points; const pts = this.points, t = this.t; this.set('check'); this.points = pts; this.searchT = t; } else { this.wait = this.tune.searchTime * (0.8 + this.sim.rng() * 0.4); this.pose = 'search'; this.sim.emit('callerIdle', { pose: 'search' }); } }
  }
  check_(dt, d, T, P) { // stands at a hiding place and listens. Hold your breath.
    const h = this.checking; this.#still(dt); _p.set(h.eye[0], this.pos.y, h.eye[2]); this.#face(_p, dt, 8); const inside = P.hide?.def.id === h.id; if (this.t < 0.6) return; if (inside && !P.hold) { this.heard = (this.heard || 0) + dt; if (this.heard > 0.75) { this.heard = 0; return this.sim.catchPlayer('breath'); } }
    if (this.t > 3.4) { this.heard = 0; this.sim.emit('checked', { inside }); const pts = this.points; this.set('search'); this.points = pts; this.t = this.searchT + 3.4; if (inside) this.points = this.points.slice(0, 1); }
  }
  stunned_(dt, d, T, P) { this.#still(dt); if (this.t > this.stunFor) { if (this.sim.difficulty === 'story') { this.retreat(); this.deaf = 6; } else if (!P.hide && d < 14 && this.#los()) { this.lastSeen.copy(P.pos); this.set('hunt', { why: 'light' }); } else { this.lastSeen.copy(P.pos); this.lastVel.set(0, 0, 0); this.#startSearch(); } } }
  retreat_(dt) { if (this.#go(dt, this.goal, this.tune.seek * 1.35) || this.t > 24) { this.stop = null; this.set('patrol'); } }
  summon_(dt) { if (this.wait > 0) { this.#still(dt); this.wait -= dt; if (this.wait <= 0) { this.lastSeen.copy(this.goal); this.lastVel.set(0, 0, 0); this.#startSearch(); } return; } if (this.t < 1.2) return this.#still(dt); if (this.#go(dt, this.goal, this.tune.summon) || this.t > 45) this.wait = 0.8; }
  chase_(dt, d, T, P) {
    if (this.reach) return this.#reaching(dt, d, P); this.lostT = 0; this.cool = Math.max(0, (this.cool || 0) - dt); const gap = this.sim.finaleGap(), sp = T.chase + clamp((gap - 9) * 0.22, 0, 2.2) - clamp((4 - gap) * 0.25, 0, 0.7); // hangs back a little when close, never lets you stroll
    if (d < 1.7 && this.clear !== false && Math.abs(P.pos.y - this.pos.y) < 1.2 && !(this.cool > 0) && this.#los()) { this.reach = { t: 0 }; this.sim.emit('reach', {}); return; } this.#go(dt, P.pos, sp * (this.cool > 0 ? 0.5 : 1), 12);
  }
  grab_(dt) { this.#still(dt); }
}
