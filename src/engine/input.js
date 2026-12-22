// Unified input: keyboard + mouse, gamepad, touch and bots all drive the same named actions.
import { clamp } from './util.js';
export const ACTIONS = ['attack', 'heavy', 'dodge', 'jump', 'sprint', 'interact', 'lock', 'heal', 'parry', 'crouch', 'light', 'map', 'pause', 'item'];
export const DEFAULT_BINDINGS = {
  attack: ['Mouse0', 'KeyJ'], heavy: ['KeyR', 'KeyK'], parry: ['Mouse2', 'KeyL'], dodge: ['KeyX', 'Mouse3'], jump: ['Space'], sprint: ['ShiftLeft', 'ShiftRight'],
  interact: ['KeyE', 'Enter'], lock: ['KeyQ', 'Mouse1', 'Tab'], heal: ['Digit1', 'KeyH'], item: ['Digit2', 'KeyG'], crouch: ['KeyC'], light: ['KeyF'], map: ['KeyM'], pause: ['Escape', 'KeyP'],
};
export const DEFAULT_PAD = { jump: [0], dodge: [1], interact: [2], heal: [3], light: [4], attack: [5], parry: [6], heavy: [7], map: [8], pause: [9], sprint: [10], lock: [11], item: [12], crouch: [13] };
const PAD_NAMES = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'L3', 'R3', 'Up', 'Down', 'Left', 'Right'];
const KEY_NAMES = { Mouse0: 'LMB', Mouse1: 'MMB', Mouse2: 'RMB', Mouse3: 'M4', ShiftLeft: 'Shift', ShiftRight: 'Shift', Escape: 'Esc', Space: 'Space', ArrowUp: 'Up', ArrowDown: 'Down' };
export const keyName = (c) => KEY_NAMES[c] || c.replace(/^(Key|Digit)/, '');
const MOVE_KEYS = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const isField = (e) => e.target?.closest?.('input, select, textarea, [contenteditable]');

export class Input {
  move = { x: 0, y: 0 };   // x right, y forward, length <= 1
  look = { dx: 0, dy: 0 }; // radians this tick; +dx turns right, +dy looks down; sensitivity and invert already applied
  device = 'kbm';
  enabled = true;          // false: move/look/actions read as idle (menus, cutscenes)
  now = 0;
  #act = {}; #keys = new Set(); #lookAcc = [0, 0]; #touchMove = [0, 0]; #padMove = [0, 0]; #padHeld = new Set(); #bot = { move: null, events: [] };
  #off = []; #drag = null; #wantLock = false; #lockTries = 0;
  constructor({ settings = {}, element = null } = {}) {
    this.settings = settings; this.el = element; this.dragMode = false;
    for (const a of ACTIONS) this.#act[a] = { src: new Set(), p: false, r: false, pressed: false, released: false, down: false, at: -1e9, since: 0 };
    this.setControls({});
    if (element) this.#listen(element);
  }
  /** Per-realm overrides: { bindings:{action:[codes]}, pad:{action:[buttons]}, labels:{action:'Light attack'} } */
  setControls({ bindings = {}, pad = {}, labels = {} } = {}) {
    this.bindings = { ...DEFAULT_BINDINGS, ...bindings }; this.pad = { ...DEFAULT_PAD, ...pad }; this.labels = labels;
    // A key a realm claims is taken away from default actions the realm did not mention.
    const claimed = new Set(Object.values(bindings).flat()), padClaimed = new Set(Object.values(pad).flat());
    for (const a of ACTIONS) {
      if (!bindings[a]) this.bindings[a] = this.bindings[a].filter((c) => !claimed.has(c));
      if (!pad[a]) this.pad[a] = this.pad[a].filter((c) => !padClaimed.has(c));
    }
    this.byKey = {}; for (const [a, codes] of Object.entries(this.bindings)) for (const c of codes) (this.byKey[c] ||= []).push(a);
    this.reset();
  }
  down(a) { return this.enabled && this.#act[a].down; }
  pressed(a) { return this.enabled && this.#act[a].pressed; }
  released(a) { return this.enabled && this.#act[a].released; }
  /** Seconds the action has been held (0 when up). */
  held(a) { const s = this.#act[a]; return this.enabled && s.down ? this.now - s.since : 0; }
  /** True if pressed within the last `ms` and not consumed. Use for forgiving combat and jumps. */
  buffered(a, ms = 180) { return this.enabled && this.now - this.#act[a].at <= ms / 1000 + 1e-6; }
  /** Read and clear the buffer: if (input.consume('attack')) startAttack(); */
  consume(a, ms = 180) { const ok = this.buffered(a, ms); if (ok) { this.#act[a].at = -1e9; this.#act[a].pressed = false; } return ok; }
  /** Text for prompts on the current device. */
  label(a) { return this.device === 'touch' ? 'Tap' : this.device === 'pad' ? PAD_NAMES[this.pad[a]?.[0]] ?? '?' : keyName(this.bindings[a]?.[0] ?? '?'); }
  rumble(strong = 0.5, weak = 0.5, ms = 120) {
    if (this.device === 'pad') this.gamepad?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak }).catch(() => {});
    else if (this.device === 'touch') globalThis.navigator?.vibrate?.(Math.round(ms * strong * 0.5));
  }
  // ---- sources
  press(a, src = 'api') { const s = this.#act[a]; if (!s) return; if (!s.src.size) { s.p = true; s.since = this.now; } s.src.add(src); }
  release(a, src = 'api') { const s = this.#act[a]; if (s?.src.delete(src) && !s.src.size) s.r = true; }
  addLook(dx, dy) { const k = this.settings.sensitivity ?? 1; this.#lookAcc[0] += dx * k; this.#lookAcc[1] += dy * k * (this.settings.invertY ? -1 : 1); }
  setTouchMove(x, y) { this.#touchMove = [x, y]; }
  /** Bots and tests, in simulation time so it works under __pq.step(). */
  bot = {
    press: (a, ms = 80, delay = 0) => { this.#bot.events.push({ a, on: this.now + delay / 1000, off: this.now + (delay + ms) / 1000 }); },
    look: (dx, dy) => { this.#lookAcc[0] += dx; this.#lookAcc[1] += dy; },
    move: (x, y) => { this.#bot.move = x === null ? null : [x, y]; },
    release: () => { this.#bot.move = null; this.#bot.events = []; for (const a of ACTIONS) this.release(a, 'bot'); },
  };
  reset() {
    this.#keys.clear(); this.#padHeld.clear(); this.#touchMove = [0, 0]; this.#padMove = [0, 0]; this.#lookAcc = [0, 0]; this.#drag = null;
    for (const s of Object.values(this.#act)) { s.src.clear(); s.p = s.r = s.pressed = s.released = s.down = false; s.at = -1e9; }
    this.move.x = this.move.y = 0;
  }
  /** Host only: latch raw events into per-tick state. */
  tick(dt) {
    this.now += dt;
    const ev = this.#bot.events;
    for (const e of ev) { if (!e.started && this.now >= e.on) { e.started = true; this.press(e.a, 'bot'); } else if (e.started && this.now >= e.off) { e.done = true; this.release(e.a, 'bot'); } }
    if (ev.length) this.#bot.events = ev.filter((e) => !e.done);
    for (const s of Object.values(this.#act)) {
      s.pressed = s.p; s.released = s.r; s.down = s.src.size > 0 || s.p; if (s.p) s.at = this.now; s.p = s.r = false;
    }
    let x = 0, y = 0;
    for (const k of this.#keys) { const m = MOVE_KEYS[k]; if (m) { x += m[0]; y += m[1]; } }
    x = clamp(x, -1, 1) + this.#padMove[0] + this.#touchMove[0]; y = clamp(y, -1, 1) + this.#padMove[1] + this.#touchMove[1];
    if (this.#bot.move) [x, y] = this.#bot.move;
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    if (!this.enabled) x = y = 0;
    this.move.x = x; this.move.y = y;
    this.look.dx = this.enabled ? this.#lookAcc[0] : 0; this.look.dy = this.enabled ? this.#lookAcc[1] : 0; this.#lookAcc = [0, 0];
  }
  /** Host only: once per real frame. */
  pollPad(dt) {
    const pads = globalThis.navigator?.getGamepads?.() || []; const gp = [...pads].find((p) => p?.connected && p.mapping === 'standard'); this.gamepad = gp;
    if (!gp) { if (this.#padHeld.size) { for (const b of this.#padHeld) this.#padBtn(b, false); this.#padHeld.clear(); } this.#padMove = [0, 0]; return; }
    const stick = (x, y, dz) => { const l = Math.hypot(x, y); if (l < dz) return [0, 0]; const k = Math.min(1, (l - dz) / (0.95 - dz)) / l; return [x * k, y * k]; };
    const [mx, my] = stick(gp.axes[0], gp.axes[1], 0.16), [lx, ly] = stick(gp.axes[2], gp.axes[3], 0.12);
    this.#padMove = [mx, -my];
    if (mx || my || lx || ly) this.device = 'pad';
    if (lx || ly) { const l = Math.hypot(lx, ly), c = l ** 0.8; this.addLook(lx * c * 3.4 * dt, ly * c * 2.3 * dt); } // eased curve: fine aim near centre, fast at the rim
    gp.buttons.forEach((b, i) => { const on = b.pressed || b.value > 0.35, was = this.#padHeld.has(i); if (on !== was) { on ? this.#padHeld.add(i) : this.#padHeld.delete(i); this.device = 'pad'; this.#padBtn(i, on); } });
  }
  onPadButton = null; // host menus
  #padBtn(i, on) { if (on && this.onPadButton?.(i)) return; for (const a of ACTIONS) if (this.pad[a]?.includes(i)) on ? this.press(a, 'pad' + i) : this.release(a, 'pad' + i); }
  // ---- pointer lock with drag fallback
  get locked() { return !!this.el && document.pointerLockElement === this.el; }
  onUnlock = null; // called when the player (not the game) releases the pointer
  lockPointer() {
    if (!this.el?.requestPointerLock || matchMedia('(pointer: coarse)').matches) { this.dragMode = true; return; }
    this.#wantLock = true; this.#lockTries = 0; this.#tryLock();
  }
  #tryLock() {
    if (!this.#wantLock || this.locked) return;
    const fail = () => { if (!this.#wantLock || this.locked) return; if (++this.#lockTries < 7) this.lockTimer = setTimeout(() => this.#tryLock(), 260); else this.dragMode = true; }; // Chrome refuses for ~1 s after Esc
    const plain = () => { try { const p = this.el.requestPointerLock(); p?.catch?.(fail); } catch { fail(); } };
    try { const p = this.el.requestPointerLock({ unadjustedMovement: true }); p?.catch ? p.catch((e) => (e.name === 'NotSupportedError' ? plain() : fail())) : 0; } catch { plain(); }
  }
  unlockPointer() { this.#wantLock = false; clearTimeout(this.lockTimer); if (this.locked) document.exitPointerLock(); }
  #listen(el) {
    const on = (t, type, fn, o) => { t.addEventListener(type, fn, o); this.#off.push(() => t.removeEventListener(type, fn, o)); };
    const key = (c, isDown) => { for (const a of this.byKey[c] || []) isDown ? this.press(a, c) : this.release(a, c); };
    on(window, 'keydown', (e) => {
      if (isField(e) || e.ctrlKey || e.metaKey) return;
      this.device = 'kbm';
      if (this.active && (MOVE_KEYS[e.code] || this.byKey[e.code])) e.preventDefault();
      if (e.repeat || (!this.active && e.code !== 'Escape')) return;
      this.#keys.add(e.code); key(e.code, true);
    });
    on(window, 'keyup', (e) => { this.#keys.delete(e.code); key(e.code, false); });
    on(window, 'blur', () => this.reset());
    on(document, 'pointerlockchange', () => {
      if (this.locked) { this.dragMode = false; return; }
      if (this.#wantLock) { this.#wantLock = false; this.reset(); this.onUnlock?.(); }
    });
    on(el, 'contextmenu', (e) => e.preventDefault());
    on(el, 'mousedown', (e) => {
      if (this.touchActive) return; e.preventDefault(); this.device = 'kbm';
      if (!this.active) return;
      if (this.locked) return key('Mouse' + e.button, true);
      if (!this.dragMode) return this.lockPointer();
      if (e.button === 0) this.#drag = { x: e.clientX, y: e.clientY, d: 0, t: performance.now() }; else key('Mouse' + e.button, true);
    });
    on(window, 'mouseup', (e) => {
      const d = this.#drag;
      if (d && e.button === 0) { this.#drag = null; if (d.d < 7 && performance.now() - d.t < 280) { key('Mouse0', true); key('Mouse0', false); } if (!this.locked) this.#lockTries = 99; }
      else key('Mouse' + e.button, false);
    });
    on(window, 'mousemove', (e) => {
      if (this.touchActive) return;
      if (this.locked) { if (Math.abs(e.movementX) < 500 && Math.abs(e.movementY) < 500) this.addLook(e.movementX * 0.0021, e.movementY * 0.0021); }
      else if (this.#drag) { const d = this.#drag, dx = e.clientX - d.x, dy = e.clientY - d.y; d.d += Math.abs(dx) + Math.abs(dy); d.x = e.clientX; d.y = e.clientY; this.addLook(dx * 0.0045, dy * 0.0045); }
    });
    on(el, 'wheel', (e) => { e.preventDefault(); this.wheel = Math.sign(e.deltaY); }, { passive: false });
  }
  dispose() { this.unlockPointer(); this.#off.forEach((f) => f()); this.#off = []; }
}
