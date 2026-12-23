// Hollowbrook rules, headless: no DOM, no renderer, no audio. index.js feeds it input and listens to its events; bots and node tests do the same.
import * as THREE from 'three';
import { CollisionWorld, CharacterMotor } from '../../engine/collision.js';
import { NavGrid } from '../../engine/nav.js';
import { Emitter, clamp, damp, rng, wrapAngle } from '../../engine/util.js';
import * as L from './layout.js';
import { makeRun, script, CALLS, CALL_BY_ID, clueText, lineTime, NOTES, BELL_NAMES, PEOPLE, HOURS, MASK_RATE } from './calls.js';
import { Caller } from './caller.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), _a = V(), _b = V();
export const RULES = {
  story: { ring: 60, gap: [16, 28], idleGap: [55, 80], drain: 0.17, flare: 18, stamina: 8, breath: 9, resist: 0 },
  standard: { ring: 44, gap: [13, 24], idleGap: [38, 60], drain: 0.27, flare: 24, stamina: 6, breath: 7, resist: 1 },
  nightmare: { ring: 34, gap: [9, 18], idleGap: [26, 44], drain: 0.36, flare: 30, stamina: 5, breath: 5.5, resist: 1 },
};
/** Lamps that go out for good with each seal. Rooms with a fire keep it. */
const DARK = [['hall', 'landing'], ['foyer', 'study', 'nursery'], ['library', 'bedroom', 'service', 'vault']];
const SPEED = { walk: 2.45, sprint: 4.4, crouch: 1.3 };
export const CAUSES = {
  sight: ['It saw you.', 'Break its line of sight. Corners and closed doors are your friends.'], light: ['It saw your lantern.', '{light} shutters the lantern. In the dark it sees half as far.'], sound: ['It heard you.', 'Running carries through walls. {crouch} moves quietly.'],
  sawhide: ['It watched you hide.', 'Get out of its sight before you climb in.'], breath: ['It heard you breathe.', 'Hold {sprint} while it is listening at the door.'], fooled: ['You told it where you were.', 'It hurries you, knows too much, or asks for something foolish. Any one is proof.'],
  seal: ['The house cried out.', 'Do not guess at a seal. Wait for a voice you can trust.'], ring: ['It came for the telephone.', 'Answer quickly, or be elsewhere when it arrives.'], chase: ['It caught the light it was carrying you for.', 'Do not stop. The embers know the way out.'],
};

export class HollowSim {
  constructor({ seed = (Math.random() * 2 ** 31) | 0, difficulty = 'standard', avoid = [], state = null, nav = null } = {}) {
    this.events = new Emitter(); this.seed = seed; this.difficulty = difficulty; this.run = makeRun(seed, difficulty, avoid); this.rng = rng(seed ^ 0x5bd1e995); this.time = 0;
    this.extra = []; for (const [k, spots] of Object.entries(L.SEAL_SPOTS)) for (const s of spots) { const used = this.run.seals[k].spot === s.id, type = used ? { clock: 'clock', bells: 'bellboard', dolls: 'dolltable' }[k] : s.alt; if (type) this.extra.push({ type, room: s.room, x: s.x, z: s.z, rot: s.rot, y: L.ROOMS[s.room].y, seal: used ? k : null }); }
    this.world = new CollisionWorld(); L.buildCollision(this.world, THREE, this.extra); this.world.build(); this.nav = nav || NavGrid.fromWorld(this.world, { bounds: L.BOUNDS, cell: 0.3, radius: 0.3, height: 1.6, maxStep: 0.36 });
    this.#makeDoors(); this.blocks = []; this.exits = 0;
    const body = this.world.createBody({ radius: 0.3, height: 1.7 }); this.player = { body, motor: new CharacterMotor(body, { accel: 26, decel: 34 }), pos: body.position, yaw: L.SPAWN.yaw, pitch: 0, light: true, oil: 100, stamina: 1, tired: false, crouch: false, hide: null, hold: false, breath: 1, exposure: 6, stepD: 0, speed: 0, room: 'foyer', lastRoom: 'the foyer', frozen: 0 };
    this.phones = L.PHONES.map((p) => { const [fx, fz] = L.frontOf(p.rot), y = L.ROOMS[p.room].y; return { ...p, y, at: V(p.x, y + p.top, p.z), use: V(p.x + fx * 0.78, y, p.z + fz * 0.78), state: 'idle', t: 0 }; });
    this.seals = this.run.seals; for (const k in this.seals) { const s = this.seals[k], spot = L.SEAL_SPOTS[k].find((q) => q.id === s.spot), [fx, fz] = L.frontOf(spot.rot), y = L.ROOMS[spot.room].y, out = k === 'bells' ? 0.95 : 0.85; Object.assign(s, { kind: k, x: spot.x, y, z: spot.z, rot: spot.rot, front: [fx, fz], at: V(spot.x, y + (k === 'bells' ? 1.9 : k === 'clock' ? 1.7 : 0.9), spot.z), use: V(spot.x + fx * out, y, spot.z + fz * out) }); }
    this.seals.clock.now = this.seals.clock.start; this.seals.bells.seq = []; this.seals.dolls.cut = [];
    this.items = [...this.run.oils.map((o) => ({ ...o, kind: 'oil' })), ...this.run.notes.map((o) => ({ ...o, kind: 'note' }))].map((o) => ({ ...o, at: V(o.x, o.y, o.z), taken: false }));
    this.candles = L.CANDLES.map((c) => ({ ...c, at: V(c.x, L.ROOMS[c.room].y + 1.15, c.z), lit: false }));
    this.marks = this.run.marks; this.grace = 0; this.phase = 'prologue'; this.clues = {}; this.tells = {}; this.habits = {}; this.log = []; this.deck = [...this.run.deck]; this.spare = [...this.run.spare]; this.nextRing = 5; this.ringing = null; this.call = null; this.focus = null; this.finale = null; this.jacks = this.run.jacks.map((j) => ({ ...j, dead: false })); this.jarOpen = false; this.checkpoint = null; this.callN = 0; this.seenRooms = { foyer: true }; this.over = false; this.heardIds = new Set(); this.dark = new Set();
    this.stats = { calls: 0, rejected: 0, fooled: 0, doubted: 0, missed: 0, caught: 0, deaths: 0, flares: 0, wrongSeals: 0, notes: 0, hides: 0, hunts: 0, steps: 0 };
    this.caller = new Caller(this); this.caller.place(V(9.6, L.U, -0.5), Math.PI / 2); body.teleport(L.SPAWN.x, L.SPAWN.y + 0.05, L.SPAWN.z); if (state) this.load(state); else this.save('start');
  }
  get rules() { return RULES[this.difficulty] || RULES.standard; }
  emit(type, data = {}) { this.events.emit(type, data); this.events.emit('*', { type, data }); }
  on(type, fn) { return this.events.on(type, fn); }
  setDifficulty(d) { this.difficulty = d; this.marks = Math.min(this.marks, { story: 4, standard: 2, nightmare: 1 }[d]); }

  // ---- doors
  #makeDoors() {
    this.doors = L.DOORS.map((o) => { const vert = o.axis === 'x', c = V(vert ? o.line : o.at, o.y, vert ? o.at : o.line); const mover = this.world.addMover({ size: vert ? [0.09, o.h, o.w] : [o.w, o.h, 0.09], offset: [0, o.h / 2, 0] }, { position: c, surface: 'wood', data: o.id }); const d = { id: o.id, o, c, vert, mover, open: false, a: 0, dir: 1, locked: !!o.locked, jam: false }; if (this.run.open.includes(o.id)) { d.open = true; d.a = 1; mover.enabled = false; } if (o.locked) this.#navDoor(d, true); return d; });
    this.doorById = Object.fromEntries(this.doors.map((d) => [d.id, d])); this.world.update();
  }
  #navDoor(d, on) { const o = d.o, k = 0.32, hx = d.vert ? k : o.w / 2, hz = d.vert ? o.w / 2 : k; this.nav.setBlocked(new THREE.Box3(V(d.c.x - hx, d.c.y - 0.1, d.c.z - hz), V(d.c.x + hx, d.c.y + 1, d.c.z + hz)), on); }
  openDoor(d, from, how = 'open') { if (d.open || d.locked || d.jam) return false; const s = d.vert ? from.x - d.c.x : from.z - d.c.z; d.dir = s > 0 ? 1 : -1; d.open = true; d.fast = how === 'burst'; this.emit('door', { door: d, open: true, how }); if (how !== 'creak' && how !== 'burst') this.noise(d.c, how === 'quiet' ? 1.8 : 5.5, 'door'); return true; }
  closeDoor(d, how = 'close') { if (!d.open || d.jam) return false; d.open = false; d.fast = false; this.emit('door', { door: d, open: false, how }); this.noise(d.c, how === 'quiet' ? 1.8 : 5, 'door'); return true; }
  /** A closed door directly in the way of someone at p heading along dir */
  doorAhead(p, dir, reach) { for (const d of this.doors) { if (d.a > 0.5 || (d.open && d.a > 0.3) || Math.abs(d.c.y - p.y) > 1.2) continue; const n = d.vert ? d.c.x - p.x : d.c.z - p.z, s = d.vert ? d.c.z - p.z : d.c.x - p.x; if (Math.abs(n) < reach && Math.abs(s) < d.o.w / 2 + 0.15 && (d.vert ? dir.x : dir.z) * Math.sign(n) > 0.25) return d; } return null; }
  #tickDoors(dt) {
    for (const d of this.doors) { const want = d.open ? 1 : 0; if (d.a !== want) { const clear = d.open || !this.#inDoor(d); if (clear) d.a = d.a < want ? Math.min(want, d.a + dt * (d.fast ? 5 : 2.4)) : Math.max(want, d.a - dt * 2.8); if (d.a === 0 && !d.open) this.emit('doorShut', { door: d }); } d.mover.enabled = d.a < 0.35; if (d.mover.enabled && !this.wasOn?.[d.id]) d.mover.sync?.(); }
  }
  #inDoor(d) { const near = (p) => Math.abs(p.y - d.c.y) < 1.5 && Math.abs(d.vert ? p.x - d.c.x : p.z - d.c.z) < 0.42 && Math.abs(d.vert ? p.z - d.c.z : p.x - d.c.x) < d.o.w / 2 + 0.3; return near(this.player.pos) || (this.caller?.active && near(this.caller.pos)); }

  // ---- sound the Caller can hear
  noise(p, radius, kind, loud = false) { if (this.phase !== 'finale') this.caller?.hear(p, radius, kind, loud); this.emit('noise', { p, radius, kind }); }
  canSee(p, h = 1) { const P = this.player; _a.copy(P.pos).setY(P.pos.y + (P.crouch ? 0.95 : 1.62)); _b.copy(p).setY(p.y + h); const yaw = Math.atan2(-(p.x - P.pos.x), -(p.z - P.pos.z)); return Math.abs(wrapAngle(yaw - P.yaw)) < 0.7 && _a.distanceTo(_b) < 24 && this.world.lineOfSight(_a, _b); }

  // ---- main step. cmd: {x, z: wish direction in world space (len <= 1), yaw, pitch, sprint, crouch, use, item, light, flare, hold}
  step(dt, cmd) {
    if (this.over) return; this.time += dt; this.grace = Math.max(0, this.grace - dt); const P = this.player; P.yaw = cmd.yaw; P.pitch = cmd.pitch || 0; this.#tickDoors(dt); this.world.update();
    this.#player(dt, cmd); this.#calls(dt, cmd); this.caller.update(dt); this.#exposure(); if (this.finale) this.#finale(dt, cmd);
    const m = this.target(); this.hot = m; if (P.frozen <= 0 && !this.call && !this.caught) this.#act(cmd, m, dt);
    if (this.caught) { this.caught.t += dt; if (this.caught.t > 3.1) this.#release(); }
  }
  #player(dt, cmd) {
    const P = this.player, R = this.rules, held = P.frozen > 0 || this.call || this.focus || P.hide || this.caught; P.frozen = Math.max(0, P.frozen - dt); P.crouch = !!cmd.crouch && !P.hide; if (P.hide) P.hide.t += dt;
    let len = held ? 0 : Math.min(1, Math.hypot(cmd.x, cmd.z)); const free = this.phase === 'finale'; const run = cmd.sprint && len > 0.4 && !P.crouch && !P.tired && !P.hide; P.sprinting = !!run && P.speed > 2;
    if (P.sprinting && !free) { P.stamina -= dt / R.stamina; if (P.stamina <= 0) { P.stamina = 0; P.tired = true; this.emit('tired'); } } else { P.stamina = Math.min(1, P.stamina + dt / 7.5); if (P.tired && P.stamina > 0.35) P.tired = false; }
    const sp = (P.crouch ? SPEED.crouch : run ? SPEED.sprint * (free ? 1.06 : 1) : SPEED.walk * (P.tired ? 0.88 : 1)) * len, l = Math.hypot(cmd.x, cmd.z) || 1; _a.set((cmd.x / l) * sp, 0, (cmd.z / l) * sp); P.motor.update(dt, _a, { face: P.yaw + Math.PI }); P.speed = P.motor.speed;
    if (P.pos.y < -8) P.body.teleport(L.SPAWN.x, 0.1, L.SPAWN.z);
    if (P.body.grounded && P.speed > 0.4) { P.stepD += P.speed * dt; const stride = P.crouch ? 0.62 : run ? 1.05 : 0.78; if (P.stepD > stride) { P.stepD = 0; this.stats.steps++; const soft = { carpet: 0.65, dirt: 0.8, stone: 0.95, wood: 1.12, metal: 1.3 }[P.body.surface] ?? 1; this.noise(P.pos, (P.crouch ? 1.0 : run ? 9.5 : 3.4) * soft, run ? 'run' : 'step'); this.emit('step', { run, crouch: P.crouch, surface: P.body.surface }); } }
    const rm = L.roomAt(P.pos.x, P.pos.y + 1, P.pos.z); if (rm && rm !== P.room) { P.lastRoom = L.ROOMS[P.room].name; P.room = rm; if (!this.seenRooms[rm]) { this.seenRooms[rm] = true; this.emit('newRoom', { room: rm }); } this.emit('room', { room: rm }); }
    // lantern
    if (cmd.light && !P.hide && !this.finale) { P.light = !P.light; this.emit('light', { on: P.light }); if (!P.light && this.call && !this.call.s.truth && this.call.s.lines.some((x) => /lantern|light|lamp/i.test(x.text) && x.tell === 'unsafe')) this.#fooled(); }
    if (P.light && !P.hide && !free && this.phase !== 'prologue') { P.oil = Math.max(0, P.oil - R.drain * dt); if (P.oil <= 0 && !this.dry) { this.dry = true; this.emit('dry'); } } if (P.oil > 0) this.dry = false;
    this.flareT = Math.max(0, (this.flareT || 0) - dt); if (cmd.flare && !held && this.flareT <= 0) this.#flare();
    // breath
    const C = this.caller, near = P.hide && C.active && C.dist < 5.5; P.needBreath = !!near; P.hold = !!(P.hide && cmd.hold && P.breath > 0 && !P.gasp); if (P.hold) { P.breath -= dt / R.breath; if (P.breath <= 0) { P.breath = 0; P.gasp = 1.6; P.hold = false; this.emit('gasp'); if (near) this.noise(P.pos, 4.5, 'gasp'); } } else { P.breath = Math.min(1, P.breath + dt / 4); if (P.gasp) P.gasp = Math.max(0, P.gasp - dt); }
  }
  #flare() {
    const P = this.player, R = this.rules, free = this.phase === 'finale'; if (free ? this.finale.flares <= 0 : P.oil < R.flare * 0.6 || !P.light) { this.emit('noflare'); this.flareT = 0.4; return; }
    if (free) this.finale.flares--; else P.oil = Math.max(0, P.oil - R.flare); this.flareT = 1.2; this.stats.flares++; const C = this.caller, yaw = Math.atan2(-(C.pos.x - P.pos.x), -(C.pos.z - P.pos.z)), hit = C.active && !['grab', 'dormant', 'stunned'].includes(C.state) && C.dist < 7.5 && Math.abs(wrapAngle(yaw - P.yaw)) < 0.85 && this.canSee(C.pos, 1.4);
    this.emit('flare', { hit }); if (hit) { const s = C.stun(); this.emit('stun', { s }); } else this.noise(P.pos, 9, 'flare');
  }
  #exposure() { // how far away it can see you, in metres
    const P = this.player; if (P.hide) { P.exposure = 0; return; } let lit = 0; for (const q of L.LIGHTS) if (q.kind !== 'moon' && !this.dark.has(q.room)) { const dx = q.x - P.pos.x, dy = q.y - P.pos.y - 1, dz = q.z - P.pos.z, d2 = dx * dx + dy * dy + dz * dz; if (d2 < 12) lit = Math.max(lit, 1 - d2 / 12); }
    P.lit = lit; const base = P.light && P.oil > 0 ? 13.5 : 5 + lit * 4; P.exposure = damp(P.exposure || base, base * (P.crouch ? 0.7 : 1), 6, 1 / 60);
  }

  // ---- what the player is looking at
  target() {
    const P = this.player; if (this.call) return { kind: 'call' }; if (P.hide) return { kind: 'unhide', text: '{interact} Climb out' }; if (this.focus) return { kind: 'focus' }; if (P.frozen > 0) return null;
    const ex = P.pos.x, ez = P.pos.z, fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw), eye = P.pos.y + (P.crouch ? 0.95 : 1.62); let best = null, bs = 1e9;
    const test = (p, reach, o, bias = 0) => { const dx = p.x - ex, dz = p.z - ez, d = Math.hypot(dx, dz), dy = p.y - eye; if (d > reach || Math.abs(p.y - (P.pos.y + 1)) > 1.6) return; const dot = d < 0.25 ? 1 : (dx * fx + dz * fz) / d; if (dot < 0.55) return; const pitchErr = Math.abs(Math.atan2(dy, Math.max(d, 0.3)) - P.pitch), s = d * 0.6 + (1 - dot) * 4 + pitchErr * 0.7 + bias; if (s < bs) { bs = s; best = o(); } };
    if (this.ringing) { const p = this.ringing.phone; test(p.at, 1.75, () => ({ kind: 'phone', phone: p, text: '{interact} Answer' }), -2); }
    for (const i of this.items) if (!i.taken) test(i.at, 1.7, () => ({ kind: i.kind, item: i, text: i.kind === 'oil' ? '{interact} Take the oil' : '{interact} Read' }), -0.7);
    for (const k in this.seals) { const s = this.seals[k]; if (!s.solved) test(s.at, 1.75, () => ({ kind: 'seal', seal: s, text: `{interact} ${{ clock: 'Open the clock face', bells: 'Study the bells', dolls: 'Sit with the dolls' }[k]}` }), -0.4); }
    for (const c of this.candles) test(c.at, 1.6, () => ({ kind: 'candle', candle: c, text: c.lit ? '{interact} Rest by the candle' : '{interact} Light the candle' }), -0.2);
    for (const h of L.HIDES) test(_b.set(h.eye[0], h.y + 1.1, h.eye[2]), 1.55, () => ({ kind: 'hide', hide: h, text: `{interact} Hide in ${h.name}` }), 0.25);
    if (this.phase === 'exchange') { const e = L.FINALE.ember; test(_b.set(e.x, e.y, e.z), 1.9, () => (this.jarOpen ? { kind: 'ember', text: '{interact} Take the Ember' } : { kind: 'board', text: '{interact} Listen at the board' }), -1); }
    for (const d of this.doors) { if (d.o.style === 'front') { test(_b.set(d.c.x, d.c.y + 1.2, d.c.z), 1.8, () => (this.finale ? { kind: 'exit', text: 'Hold {interact} Lift the bar' } : { kind: 'locked', door: d, text: 'Barred. Something is leaning on it.' }), 0.2); continue; } if (d.jam) continue; const side = d.open ? 0.35 : 0; _b.set(d.c.x + (d.vert ? 0 : side), d.c.y + 1.15, d.c.z + (d.vert ? side : 0)); test(_b, 1.65, () => (d.locked ? { kind: 'locked', door: d, text: `Tied shut with telephone cord. ${this.left()} seal${this.left() === 1 ? '' : 's'} left.` } : { kind: 'door', door: d, text: d.open ? '{interact} Close' : '{interact} Open' }), d.open ? 1.1 : 0.4); }
    return best;
  }
  left() { return Object.values(this.seals).filter((s) => !s.solved).length; }
  /** 0..n-1: which bell, doll or jack the view ray is over while focused */
  aim(n, span) { const P = this.player, f = this.focus, dx = f.at.x - P.pos.x, dz = f.at.z - P.pos.z, d = Math.max(0.4, Math.abs(dx * f.front[0] + dz * f.front[1])), base = Math.atan2(f.front[0], f.front[1]), off = wrapAngle(P.yaw - base), u = Math.tan(clamp(off, -1.2, 1.2)) * -d; const lat = (P.pos.x - f.at.x) * f.front[1] - (P.pos.z - f.at.z) * f.front[0]; return clamp(Math.round(((u + lat) / span + 0.5) * n - 0.5), 0, n - 1); }

  #act(cmd, m, dt) {
    if (this.focus) return this.#focused(cmd, dt); const P = this.player; if (!cmd.use || !m) return;
    switch (m.kind) {
      case 'phone': return this.#answer(m.phone);
      case 'door': return void (m.door.open ? this.closeDoor(m.door, P.crouch ? 'quiet' : 'close') : this.openDoor(m.door, P.pos, P.crouch ? 'quiet' : 'open'));
      case 'locked': return void (this.emit('locked', { door: m.door }), this.noise(P.pos, 2.5, 'door'));
      case 'hide': return this.#hide(m.hide);
      case 'unhide': return this.#unhide();
      case 'oil': m.item.taken = true; P.oil = Math.min(100, P.oil + 34); return void this.emit('oil', { item: m.item });
      case 'note': { m.item.taken = true; this.habits[m.item.id] = true; this.stats.notes++; const n = NOTES.find((q) => q.id === m.item.id); return void this.emit('note', { item: m.item, note: n }); }
      case 'candle': return this.#candle(m.candle);
      case 'seal': case 'board': { const s = m.seal || { kind: 'jacks', at: V(L.FINALE.ember.x, L.U + 1.2, -9.35), front: [0, 1] }; this.focus = s; P.frozen = 0.15; this.emit('focus', { seal: s }); return; }
      case 'ember': return this.#takeEmber();
      default:
    }
  }
  #focused(cmd) {
    const s = this.focus, P = this.player; if (Math.hypot(cmd.x, cmd.z) > 0.5 || this.caller.state === 'grab') { this.focus = null; this.emit('unfocus', { seal: s }); if (s.kind === 'bells') s.seq = []; return; }
    if (s.kind === 'clock') { if (cmd.use) { s.now = (s.now + 1) % 12; this.emit('clockTurn', { hour: s.now }); this.noise(s.at, 2, 'tick'); } if (cmd.item) (s.now === s.hour ? this.#solve(s) : this.#wrong(s, `The clock strikes thirteen. ${cap(HOURS[s.now])} was a lie.`)); return; }
    if (s.kind === 'bells') { const i = (s.aim = this.aim(5, 1.7)); if (cmd.use) { s.seq.push(i); this.emit('bell', { i, name: BELL_NAMES[i], n: s.seq.length }); this.noise(s.at, 5, 'bell'); if (s.seq.length === 3) { const ok = s.seq.join() === s.order.join(); s.seq = []; ok ? this.#solve(s) : this.#wrong(s, 'Every bell in the house answers at once.'); } } return; }
    if (s.kind === 'dolls') { const i = (s.aim = this.aim(5, 1.7)); if (cmd.use && !s.cut.includes(i)) { s.cut.push(i); this.emit('cut', { i, ok: i === s.target }); i === s.target ? this.#solve(s) : this.#wrong(s, 'The doll laughs. The others look at you.'); } return; }
    const i = (s.aim = this.aim(3, 1.5)); if (i !== s.last) { s.last = i; s.at_ = this.time; const j = this.jacks[i]; if (!j.dead) this.emit('jackVoice', { i, jack: j }); }
    if (cmd.use && !this.jacks[i].dead) { const j = this.jacks[i]; j.dead = true; this.emit('jack', { i, ok: j.truth }); if (j.truth) { this.jarOpen = true; this.focus = null; this.caller.stop = null; this.save('exchange'); this.emit('jar'); } else { this.stats.fooled++; this.tells[j.tell] = true; this.focus = null; this.emit('unfocus', { seal: s }); this.caller.summon(P.pos.clone(), 'fooled'); } }
  }
  #solve(s) { s.solved = true; this.focus = null; const left = this.left(); this.caller.anger++; this.#darken(); this.emit('seal', { seal: s, left }); for (const k of Object.keys(this.clues)) if ({ ribbon: 'dolls', eyes: 'dolls' }[k] === s.kind || k === s.kind) this.clues[k].done = true; if (!left) { this.phase = 'exchange'; const d = this.doorById.exchange_landing; d.locked = false; this.#navDoor(d, false); this.emit('exchangeOpen'); } if (this.difficulty === 'story') this.save('seal'); }
  /** 0..3 seals open, 4 once the Ember is out of its jar: how far gone the house is */
  get stage() { return this.finale ? 4 : 3 - this.left(); }
  #darken() { this.dark = new Set(DARK.slice(0, Math.min(3, this.stage)).flat()); }
  #wrong(s, text) { this.stats.wrongSeals++; this.focus = null; this.emit('wrong', { seal: s, text }); this.emit('unfocus', { seal: s }); this.caller.summon(this.player.pos.clone(), 'seal'); }
  #hide(h) { const P = this.player, C = this.caller; const seen = C.state === 'hunt' && (C.sees || C.lostT < 0.9) && C.dist < 14; P.hide = { def: h, t: 0, seen }; P.frozen = 0.55; P.wasLight = P.light; P.crouch = false; P.body.solid = false; if (h.id !== this.lastHide) this.stats.hides++; this.lastHide = h.id; P.body.teleport(h.enter[0], h.y + 0.02, h.enter[1]); this.emit('hide', { hide: h, seen }); this.noise(P.pos, 2.4, 'hide'); }
  #unhide() { const P = this.player; if (!P.hide || P.hide.t < 0.5) return; const h = P.hide.def; P.hide = null; P.frozen = 0.4; P.body.solid = true; this.emit('unhide', { hide: h }); this.noise(P.pos, 2.4, 'hide'); }
  #candle(c) { const C = this.caller; if (['hunt', 'summon', 'chase'].includes(C.state) || (C.state === 'search' && C.dist < 9)) return void this.emit('unsafe', {}); if (this.time - (c.last ?? -99) < 6) return; c.last = this.time; c.lit = true; this.save('candle', c); this.emit('candle', { candle: c }); }

  // ---- telephones
  #range(a) { return a[0] + (a[1] - a[0]) * this.rng(); }
  #pathLen(a, b) { const p = this.nav.path(a, b); if (!p) return 99; let l = 0; for (let i = 1; i < p.length; i++) l += p[i].distanceTo(p[i - 1]); return l; }
  /** Seconds a recorded line lasts. The game sets this; without sound it is 0 and lines keep their reading time. */
  talkTime = () => 0;
  hint() { const s = Object.values(this.seals).find((q) => !q.solved); if (!s) return 'Go up. The exchange is open.'; const p = this.run.places[s.kind], w = { clock: 'The clock', bells: 'The bell board', dolls: 'The dolls\' table' }[s.kind], c = s.kind === 'dolls' ? [this.clues.ribbon, this.clues.eyes].filter(Boolean).map((x) => x.text).join(' ') : this.clues[s.kind]?.text; return c || `${w} is in ${p}.`; }
  known(k) { return k === 'dolls' ? !!(this.clues.ribbon && this.clues.eyes) : !!this.clues[k]; }
  get allKnown() { return ['clock', 'bells', 'dolls'].every((k) => this.seals[k].solved || this.known(k)); }
  /** Nobody rings twice with the same words: a call already heard this run is swapped for another that does the same job. */
  #unheard(e) { const c = CALL_BY_ID[e.id]; if (!this.heardIds.has(e.id) || c.clue === 'tutorial') return e; const alt = CALLS.filter((q) => q.truth === c.truth && q.clue === c.clue && !this.heardIds.has(q.id)); return alt.length ? { ...e, id: alt[Math.floor(this.rng() * alt.length)].id, retry: false } : c.truth ? { ...e, retry: true } : null; }
  #nextEntry() {
    const useful = (e) => { const c = script(this.run, e, { hint: '.' }); return c.truth ? c.clue === 'tutorial' || (!this.clues[c.clue] && !this.seals[c.seal]?.solved) : !c.seal || !this.seals[c.seal].solved; }; while (this.deck.length) { const e = this.deck.shift(); if (!useful(e)) continue; const u = this.#unheard(e); if (u) return u; }
    if (!this.allKnown) for (const k of ['clock', 'bells', 'ribbon', 'eyes']) { const seal = { ribbon: 'dolls', eyes: 'dolls' }[k] || k; if (!this.clues[k] && !this.seals[seal].solved) return this.#unheard({ id: CALLS.find((q) => q.truth && q.clue === k).id, hum: false }); }
    this.lateN = (this.lateN || 0) + 1; if (this.lateN % 3 === 0) { const h = CALLS.filter((q) => q.clue === 'help' && !this.heardIds.has(q.id)); if (h.length) return { id: h[Math.floor(this.rng() * h.length)].id, hum: false }; }
    const i = this.spare.findIndex((e) => useful(e) && !this.heardIds.has(e.id)); return i < 0 ? null : this.spare.splice(i, 1)[0];
  }
  #pickPhone(truth) {
    const P = this.player, C = this.caller, first = this.callN; if (first === 0) return this.phones[0]; let best = null, bs = -1e9;
    for (const p of this.phones) { if (p.room === P.room || p === this.lastPhone) continue; const d = this.#pathLen(P.pos, p.use); if (d > 60) continue; let q = -Math.abs(d - (first === 1 ? 10 : 15)) / 8 + this.rng() * 1.6; if (d < 6) q -= 2; if (first < 4 && L.ROOMS[p.room].y !== L.G) q -= 3; if (first === 1 && !['library', 'dining'].includes(p.id)) q -= 4; if (truth && C.active && C.pos.distanceTo(p.use) < 8) q -= 1.5; if (!this.seenRooms[p.room]) q += 0.5; if (q > bs) { bs = q; best = p; } }
    return best;
  }
  #calls(dt, cmd) {
    if (this.call) return this.#talk(dt, cmd); if (this.finale) return; const C = this.caller;
    if (this.ringing) { const r = this.ringing; r.t += dt; r.noise -= dt; if (r.noise <= 0) { r.noise = 4; if (r.truth && r.t > this.#ringFor(r) * 0.42 && this.callN > 1) this.noise(r.phone.use, 14, 'ring'); this.emit('ringPulse', r); } if (r.truth && this.callN > 1 && r.t > 6 && ['investigate', 'patrol'].includes(C.state) && C.pos.distanceTo(r.phone.use) < 0.9) return this.#stolen(r); if (r.t > this.#ringFor(r)) { const { phone, entry } = r; this.ringing = null; phone.state = 'idle'; this.stats.missed++; C.endCall(); if (r.truth) this.deck.splice(1, 0, { ...entry }); this.nextRing = this.#range(this.rules.gap); this.emit('missed', { phone }); if (this.callN > 2) C.hear(phone.use, 24, 'ring'); } return; }
    this.nextRing -= dt; if (this.nextRing > 0 || this.caught || this.jarOpen) return; if (['hunt', 'summon', 'search', 'check', 'stunned', 'grab'].includes(C.state) || (this.player.hide && C.dist < 8 && C.active)) { this.nextRing = 3; return; }
    if (this.focus) { this.nextRing = 1; return; } const entry = this.#nextEntry(); if (!entry) { this.nextRing = 30; return; } const s = script(this.run, entry, { hint: '.' }), phone = this.#pickPhone(s.truth); phone.state = 'ringing'; this.ringing = { phone, entry, truth: s.truth, t: 0, noise: 0 }; this.lastPhone = phone; if (!s.truth) C.relief = Math.max(C.relief, 24); this.emit('ring', { phone, truth: s.truth, n: this.callN });
  }
  /** It got to a ringing telephone first: it lifts the receiver, listens, and moves on. */
  #stolen(r) { this.ringing = null; r.phone.state = 'idle'; this.stats.missed++; if (r.truth) this.deck.splice(1, 0, { ...r.entry }); this.nextRing = this.#range(this.rules.gap); this.emit('stolen', { phone: r.phone }); this.caller.answered(r.phone); }
  #ringFor(r) { return this.callN < 2 ? 1e9 : this.rules.ring; }
  #answer(phone) {
    const r = this.ringing; this.ringing = null; phone.state = 'active'; const s = script(this.run, r.entry, { here: L.ROOMS[this.player.room].name, last: this.player.lastRoom, hint: this.hint() }); this.call = { phone, entry: r.entry, s, i: -1, t: 0.9, asked: false, mode: 'line', heard: [] }; this.callN++; this.stats.calls++; this.heardIds.add(s.id); this.player.body.teleport(phone.use.x, phone.use.y + 0.02, phone.use.z); if (s.hum) this.tellHeard('hum', true); if (!s.truth) this.caller.startCall(); this.emit('answer', { phone, s });
  }
  tellHeard(k) { if (this.call) (this.call.tells ||= new Set()).add(k); }
  #talk(dt, cmd) {
    const c = this.call, s = c.s; c.t -= dt; const C = this.caller; if (cmd.use && c.i >= 0 && c.mode !== 'mask') return this.#hangup(); if (C.state === 'hunt' && C.dist < 3 && s.clue !== 'tutorial') { /* the player must let go of the receiver themselves: it is one key */ }
    if (cmd.item && !c.asked && c.i >= 0 && c.mode === 'line' && !(!s.truth && c.i >= s.lines.length - 1)) { c.asked = true; c.mode = 'ask'; c.resume = c.t > lineTime(s.lines[c.i].text) * 0.35 ? c.i - 1 : c.i; c.t = Math.max(0.5 + lineTime(s.ask.q) * 0.75, this.talkTime('you', s.ask.q) + 0.25); this.emit('askQ', { q: s.ask.q }); return; }
    if (c.t > 0) return;
    if (c.mode === 'ask') { c.mode = 'answer'; c.t = Math.max(lineTime(s.ask.a), this.talkTime(s.who, s.ask.a)) + 0.35; if (s.ask.tell) this.tellHeard(s.ask.tell); this.emit('line', { s, text: s.ask.a, tell: s.ask.tell, answer: true, dur: c.t }); return; }
    if (c.mode === 'answer') { c.mode = 'line'; c.i = c.resume; }
    if (c.mode === 'mask') return this.#endCall();
    const done = s.lines[c.i]; if (done && s.truth && s.clue !== 'tutorial' && s.clue !== 'help' && !this.clues[s.clue] && this.#carries(s, c.i)) this.#learn(s.clue);
    c.i++; const line = s.lines[c.i]; if (!line) { this.stats.trusted = (this.stats.trusted || 0) + 1; this.#log(s, 'trusted'); this.emit('goodbye', { s }); return this.#endCall(); }
    if (line.tell) this.tellHeard(line.tell); c.t = Math.max(lineTime(line.text), this.talkTime(s.who, line.text, !s.truth && c.i === s.lines.length - 1 ? MASK_RATE : 1)) + 0.35; this.noise(this.player.pos, 3, 'talk'); this.emit('line', { s, text: line.text, tell: line.tell, i: c.i, dur: c.t }); if (!s.truth && c.i === s.lines.length - 1) { c.mode = 'mask'; this.#fooled(); }
  }
  #carries(s, i) { const v = this.run.vars, w = { clock: [v.hour], bells: [v.b1, v.b2, v.b3], ribbon: [v.ribbon], eyes: ['eyes are'] }[s.clue], t = s.lines[i].text.toLowerCase(); return w.every((x) => t.includes(x.toLowerCase())); }
  #learn(k) { this.clues[k] = { text: clueText(this.run, k) }; this.emit('clue', { kind: k, text: this.clues[k].text }); }
  #log(s, verdict) { this.log.push({ who: s.who, truth: s.truth, verdict, id: s.id, tells: [...(this.call?.tells || [])] }); }
  #hangup() {
    const c = this.call, s = c.s, C = this.caller; c.phone.state = 'idle';
    if (!s.truth) { this.stats.rejected++; this.#log(s, 'rejected'); for (const t of c.tells || []) this.tells[t] = true; this.call = null; C.endCall(); const far = this.phones.filter((p) => p !== c.phone).map((p) => [p, this.#pathLen(this.player.pos, p.use)]).filter((q) => q[1] < 90).sort((a, b) => b[1] - a[1])[Math.floor(this.rng() * 2)][0]; this.emit('hangup', { right: true, s, tells: [...(c.tells || [])], far }); if (this.phase === 'prologue') this.#glimpse(); else C.lure(far.use); this.#afterCall(); return; }
    const got = !!this.clues[s.clue] || s.clue === 'help'; this.#log(s, got ? 'trusted' : 'doubted'); this.call = null; if (s.clue === 'tutorial') { this.#afterCall(); this.emit('hangup', { right: false, tutorial: true, s }); return; } if (!got) { this.stats.doubted++; this.deck.splice(Math.min(2, this.deck.length), 0, { ...c.entry, retry: true }); } this.emit('hangup', { right: got, s, got }); this.#afterCall();
  }
  #fooled() { const c = this.call; if (!c || c.s.truth || c.fooled) return; c.fooled = true; this.stats.fooled++; for (const t of c.tells || []) this.tells[t] = true; this.#log(c.s, 'fooled'); this.emit('fooled', { s: c.s, tells: [...(c.tells || [])] }); this.caller.endCall(); this.caller.lonely = 0; if (this.phase === 'prologue') this.phase = 'seals'; this.caller.summon(this.player.pos.clone(), 'fooled'); if (c.mode !== 'mask') { c.mode = 'mask'; c.i = c.s.lines.length - 1; c.t = 2.6; this.emit('line', { s: c.s, text: c.s.lines[c.i].text, dur: 2.6, i: c.i }); } }
  #endCall() { const c = this.call; c.phone.state = 'idle'; this.call = null; this.emit('callEnd', { s: c.s, fooled: !!c.fooled }); this.#afterCall(); }
  #afterCall() { if (this.callN === 1) { this.nextRing = 6; this.save('tutorial'); return; } this.nextRing = this.#range(this.allKnown ? this.rules.idleGap : this.rules.gap); }
  #glimpse() { // the first lie, refused: let the player see what was on the other end
    this.phase = 'seals'; this.caller.set('glimpse', { force: true }); }

  // ---- being caught
  catchPlayer(why) {
    const P = this.player, C = this.caller; if (this.caught || this.debugGod || this.over) { if (this.debugGod) C.retreat(); return; } this.stats.caught++; const cause = this.finale ? 'chase' : C.why === 'fooled' && why !== 'sawhide' && why !== 'breath' ? 'fooled' : CAUSES[why] ? why : 'sight'; if (this.call) { this.call.phone.state = 'idle'; this.call = null; this.emit('callEnd', { s: null }); } this.focus = null; if (P.hide) { P.hide = null; P.body.solid = true; this.emit('unhide', { torn: true }); }
    C.set('grab', { force: true }); this.caught = { t: 0, cause, fatal: this.finale ? true : this.marks <= 0 }; this.emit('caught', { cause, fatal: this.caught.fatal, marks: this.marks, text: CAUSES[cause][0], hint: CAUSES[cause][1] }); if (this.caught.fatal) { this.stats.deaths++; this.over = true; this.emit('death', { cause, text: CAUSES[cause][0], hint: CAUSES[cause][1] }); }
  }
  #release() { this.caught = null; this.marks--; this.grace = this.caller.tune.grace * 0.6; { const C = this.caller, P = this.player.pos, q = C.stops.map((o) => [o.p, Math.abs(o.p.distanceTo(P) - 13) + (Math.abs(o.p.y - P.y) > 1 ? 4 : 0)]).sort((a, b) => a[1] - b[1])[0][0]; C.place(q, C.yaw); C.retreat(); } this.player.frozen = 1.2; /* the screen is black: it has let go and walked off */ this.player.stamina = 1; this.player.tired = false; this.nextRing = Math.max(this.nextRing, 12); this.emit('released', { marks: this.marks }); }

  // ---- checkpoints
  save(why, candle = null) {
    const P = this.player, s = { seed: this.seed, difficulty: this.difficulty, why, phase: this.phase, deck: this.deck, spare: this.spare, clues: this.clues, tells: this.tells, habits: this.habits, seals: Object.fromEntries(Object.entries(this.seals).map(([k, q]) => [k, { solved: q.solved, now: q.now, cut: q.cut }])), items: this.items.filter((i) => i.taken).map((i) => i.id + i.kind), candles: this.candles.filter((c) => c.lit).map((c) => c.id), doors: this.doors.filter((d) => d.open).map((d) => d.id), oil: P.oil, marks: this.marks, light: P.light, pos: P.pos.toArray(), yaw: P.yaw, callN: this.callN, seen: this.seenRooms, jarOpen: this.jarOpen, jacks: this.jacks.map((j) => j.dead), stats: this.stats, time: this.time, nextRing: this.nextRing, lateN: this.lateN || 0, heardIds: [...this.heardIds], anger: this.caller.anger };
    this.checkpoint = JSON.parse(JSON.stringify(s)); this.emit('saved', { why, candle }); return this.checkpoint;
  }
  /** Restore a checkpoint (after a death, or from the save file). Stats and time keep counting. */
  load(s, { keep = false } = {}) {
    s = JSON.parse(JSON.stringify(s)); const P = this.player, keepStats = keep ? this.stats : s.stats; this.checkpoint = JSON.parse(JSON.stringify(s)); this.over = false; this.caught = null; this.call = null; this.ringing = null; this.focus = null; if (this.finale) this.#unfinale(); this.stats = keepStats; if (!keep) this.time = s.time;
    for (const p of this.phones) p.state = 'idle'; Object.assign(this, { phase: s.phase, deck: s.deck, spare: s.spare, clues: { ...s.clues, ...(keep ? this.clues : {}) }, tells: { ...s.tells, ...(keep ? this.tells : {}) }, habits: s.habits, callN: s.callN, seenRooms: s.seen, jarOpen: s.jarOpen, lateN: s.lateN, marks: Math.max(s.marks, 1), nextRing: Math.max(6, Math.min(s.nextRing, 16)), grace: 10 });
    for (const k in s.seals) Object.assign(this.seals[k], s.seals[k]); this.seals.bells.seq = []; this.jacks.forEach((j, i) => { j.dead = s.jacks[i]; }); for (const i of this.items) i.taken = s.items.includes(i.id + i.kind); for (const c of this.candles) c.lit = s.candles.includes(c.id);
    for (const d of this.doors) { d.open = s.doors.includes(d.id); d.a = d.open ? 1 : 0; d.jam = false; } const ex = this.doorById.exchange_landing, un = s.phase === 'exchange'; if (ex.locked === un) { ex.locked = !un; this.#navDoor(ex, !un); }
    if (!keep) this.heardIds = new Set(s.heardIds || []); this.#darken(); P.hide = null; P.body.solid = true; P.oil = Math.max(s.oil, 35); P.light = true; P.stamina = 1; P.tired = false; P.breath = 1; P.frozen = 0.3; P.yaw = s.yaw; P.body.teleport(s.pos[0], s.pos[1] + 0.05, s.pos[2]); P.room = L.roomAt(s.pos[0], s.pos[1] + 1, s.pos[2]) || 'foyer';
    const C = this.caller; C.anger = s.anger; C.menace = 0; C.lonely = 0; C.detect = 0; C.relief = 18; C.reach = null; if (s.phase === 'prologue') { C.place(V(9.6, L.U, -0.5), Math.PI / 2); C.set('dormant', { force: true }); } else { const far = C.stops.map((q) => [q, q.p.distanceTo(P.pos)]).sort((a, b) => b[1] - a[1])[Math.floor(this.rng() * 3)][0]; C.place(far.p, 0); C.stop = null; C.set('patrol', { force: true }); }
    this.#tickDoors(0); this.emit('restored', { why: s.why });
  }
  respawn() { this.load(this.checkpoint, { keep: true }); }

  // ---- the way out
  #takeEmber() {
    this.save('ember'); this.checkpoint.finaleAt = true; this.phase = 'finale'; this.finale = { t: 0, flares: 2, lift: 0, started: false }; const P = this.player; P.light = true; P.stamina = 1; P.tired = false; P.frozen = 1.6; this.marks = Math.max(0, this.marks); this.ringing = null;
    for (const b of L.FINALE.blocks) { const [x, y, z, w, h, d] = b.box; const m = this.world.addMover({ size: [w, h, d] }, { position: [x, y, z], surface: 'wood', data: b.id }); const box = new THREE.Box3(V(x - w / 2 - 0.25, y - h / 2 - 0.6, z - d / 2 - 0.25), V(x + w / 2 + 0.25, y + h / 2 - 0.4, z + d / 2 + 0.25)); this.nav.setBlocked(box, true); this.blocks.push({ m, box }); }
    for (const d of this.doors) { if (['service_hall', 'kitchen_service', 'conservatory_study', 'library_hall'].includes(d.id)) { d.open = false; d.a = 0; d.jam = true; } else if (['exchange_landing', 'service_landing', 'service_vault', 'boiler_coal', 'study_coal', 'study_hall'].includes(d.id)) d.open = true; }
    const s = L.FINALE.spawnCaller, C = this.caller; C.place(V(s.x, s.y, s.z), Math.PI); C.set('dormant', { force: true }); this.emit('finale');
  }
  #unfinale() { for (const b of this.blocks) { this.world.removeMover(b.m); this.nav.setBlocked(b.box, false); } this.blocks = []; this.finale = null; this.phase = 'exchange'; }
  finaleGap() { return this.finale?.gap ?? 10; }
  #finale(dt, cmd) {
    const F = this.finale, P = this.player, C = this.caller; F.t += dt; if (!F.started && (F.t > 11 || (F.t > 1.8 && P.pos.z > -1.75 && P.pos.x < 5.2) || P.room !== 'exchange' && P.room !== 'landing')) { // the bedroom door bursts behind you, never in front
      F.started = true; C.set('chase', { force: true }); this.emit('chase'); } F.gapT = (F.gapT || 0) - dt; if (F.gapT <= 0) { F.gapT = 0.4; F.gap = this.#pathLen(C.pos, P.pos); F.maxLeft = this.#pathLen(P.pos, _a.set(0, 0, 8.2)); }
    const m = this.hot; if (m?.kind === 'exit' && cmd.useHeld) { F.lift = Math.min(1, F.lift + dt / 1.5); if (F.lift >= 1) { this.over = true; this.won = true; this.emit('escaped', { time: this.time, stats: this.stats }); } } else F.lift = Math.max(0, F.lift - dt * 0.7);
  }
  result() {
    const s = this.stats, m = this.time / 60; let q = 100 - s.caught * 6 - s.deaths * 7 - s.fooled * 6 - s.wrongSeals * 5 - s.doubted * 2 - Math.max(0, m - 13) * 2 + Math.min(4, s.notes) * 2; q = clamp(q, 0, 100);
    return { score: Math.round(q), rank: q >= 92 ? 'S' : q >= 78 ? 'A' : q >= 60 ? 'B' : q >= 40 ? 'C' : 'D', stats: { 'Lies refused': `${s.rejected} of ${s.rejected + s.fooled}`, 'Friends doubted': s.doubted, 'Times caught': s.caught, Deaths: s.deaths, 'Letters found': `${s.notes} of ${this.run.notes.length}` } };
  }
}
const cap = (s) => s[0].toUpperCase() + s.slice(1);
export { PEOPLE, BELL_NAMES, HOURS, clueText };
