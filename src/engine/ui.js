// ctx.ui: realm HUD root plus toasts, subtitles, prompts, choices; and the shell screens (load, pause, death, results).
import './engine.css';
import { keyName, ACTIONS } from './input.js';
import { WORK } from '../data/links.js';
const h = (tag, cls = '', html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const ACTION_NAMES = { attack: 'Attack', heavy: 'Heavy attack', dodge: 'Dodge', jump: 'Jump', sprint: 'Sprint', interact: 'Interact', lock: 'Lock on', heal: 'Heal', parry: 'Block / parry', crouch: 'Crouch', light: 'Light', map: 'Map', pause: 'Pause', item: 'Item' };

export class UI {
  #sub = 0; #title; #choice = null;
  constructor(container, host) {
    this.host = host; this.el = container; container.classList.add('pq'); const L = (c) => { const e = h('div', `pq-layer ${c}`); container.append(e); return e; };
    this.hud = L('pq-hud'); this.shell = L('pq-shell'); this.touchLayer = L('pq-touch'); this.fadeEl = h('div', 'pq-fade'); container.append(this.fadeEl); this.screens = L('pq-screens');
    this.obj = h('div', 'pq-objective'); this.pr = h('div', 'pq-prompt'); this.toasts = h('div', 'pq-toasts'); this.subEl = h('div', 'pq-sub'); this.subEl.setAttribute('aria-live', 'polite'); this.titleEl = h('div', 'pq-title'); this.shell.append(this.obj, this.pr, this.toasts, this.subEl, this.titleEl);
    this.pr.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); host.input.press('interact', 'prompt'); setTimeout(() => host.input.release('interact', 'prompt'), 60); }); this.newRoot();
  }
  newRoot() { this.root?.remove(); this.root = h('div', 'pq-layer'); this.hud.append(this.root); return this.root; }
  get audio() { return this.host.audio; }
  /** '{interact} Open' -> key caps for the current device */
  glyphs(t) { return esc(t).replace(/\{(\w+)\}/g, (_, a) => (ACTIONS.includes(a) ? `<span class="pq-key">${esc(this.host.input.label(a))}</span>` : _)); }
  toast(text, sound = null) { const e = h('div', 'pq-toast', this.glyphs(text)); while (this.toasts.children.length > 2) this.toasts.firstChild.remove(); this.toasts.append(e); e.addEventListener('animationend', () => e.remove()); if (sound) this.audio.play(sound); }
  /** Shows for ms (default from length). Later lines replace earlier ones. Returns seconds shown. */
  subtitle(speaker, text, ms) { const d = (ms ?? 1200 + text.length * 55) / 1000; this.subEl.innerHTML = `<span>${speaker ? `<b>${esc(speaker)}</b>` : ''}${esc(text)}</span>`; this.subEl.classList.add('on'); this.#sub = d; return d; }
  /** Interaction hint, e.g. prompt('{interact} Answer'); prompt(null) hides. Tapping it presses interact. */
  prompt(text) { if (text === this.lastPrompt && this.host.input.device === this.lastDev) return; this.lastPrompt = text; this.lastDev = this.host.input.device; this.pr.classList.toggle('on', !!text); if (text) this.pr.innerHTML = this.glyphs(text); this.host.touch?.hot('interact', !!text); }
  objective(text) { if (text === this.lastObj) return; this.lastObj = text; this.obj.classList.toggle('on', !!text); if (!text) return; this.obj.innerHTML = this.glyphs(text); this.obj.classList.remove('new'); void this.obj.offsetWidth; this.obj.classList.add('new'); this.audio.play('objective', { vol: 0.6 }); }
  /** Quiet side card tying this moment to the real project. bars: [label, 0..100, 'odd'|'next'?]. Never takes input. */
  workCard({ title, text = '', bars = null, foot = '', ms = 9000 }) {
    const w = WORK[this.host.realm?.project]; this.hideWork(); const e = (this.work = h('aside', `pq-work${bars ? ' chart' : ''}`, `<small>${esc(w?.name || '')}</small><h3>${esc(title)}</h3>${text ? `<p>${esc(text)}</p>` : ''}${bars ? `<div class="pq-bars">${bars.map(([n, v, k]) => `<span class="${k || ''}"><i style="height:calc((100% - 20px) * ${v / 100})"></i><b>${esc(n)}</b></span>`).join('')}</div>` : ''}${foot ? `<footer>${esc(foot)}</footer>` : ''}`)); this.shell.append(e); this.workOff = setTimeout(() => this.hideWork(), ms); return e;
  }
  hideWork() { clearTimeout(this.workOff); this.work?.remove(); this.work = null; }
  /** Big centred area name. */
  title(text, sub = '') { this.titleEl.innerHTML = `<h2>${esc(text)}</h2><i></i>${sub ? `<p>${esc(sub)}</p>` : ''}`; this.titleEl.classList.remove('on'); void this.titleEl.offsetWidth; this.titleEl.classList.add('on'); }
  /**
   * Live choice that works with mouse lock: number keys, up/down + interact, pad, tap. Game keeps running.
   * choice({ text, options:['Hang up','Stay on the line'], ms }) -> Promise<index>, or -1 on timeout or cancelChoice()
   */
  choice({ text = '', options, ms = 0 }) {
    this.cancelChoice(); return new Promise((res) => { const e = h('div', 'pq-choice', text ? `<p>${esc(text)}</p>` : ''), c = (this.#choice = { sel: 0, left: ms / 1000, ms: ms / 1000, el: e, n: options.length, done: (i) => { if (this.#choice !== c) return; this.#choice = null; e.remove(); this.shell.classList.remove('pq-choosing'); if (i >= 0) this.audio.play('ui_select'); res(i); } });
      options.forEach((o, i) => { const b = h('button', '', `<span class="pq-key">${i + 1}</span>${esc(o)}`); b.addEventListener('click', () => c.done(i)); b.addEventListener('pointerenter', () => { c.sel = i; }); e.append(b); }); if (ms) { c.bar = h('div', 'time'); e.append(c.bar); } this.shell.append(e); c.btns = [...e.querySelectorAll('button')]; this.shell.style.setProperty('--choice-h', `${e.offsetHeight}px`); this.shell.classList.add('pq-choosing'); });
  }
  cancelChoice() { this.#choice?.done(-1); }
  get choosing() { return !!this.#choice; }
  onKey(code) { const c = this.#choice; if (!c) return false; const d = code.match(/^(?:Digit|Numpad)([1-9])$/); if (d && +d[1] <= c.n) { c.done(d[1] - 1); return true; } if (code === 'ArrowUp' || code === 'ArrowDown') { c.sel = (c.sel + (code === 'ArrowDown' ? 1 : c.n - 1)) % c.n; this.audio.play('ui_move'); return true; } if (code === 'Enter' || code === 'KeyE') { c.done(c.sel); return true; } return false; }
  /** Cut to or from black. await ui.fade(1, 300); swap; ui.fade(0, 500) */
  fade(to, ms = 400, color = '#000') { const f = this.fadeEl; f.style.background = color; f.style.transitionDuration = ms + 'ms'; void f.offsetWidth; f.style.opacity = to; return new Promise((r) => setTimeout(r, this.host.botting ? 0 : ms)); }
  /** Bar with a trailing damage chip: const m = ui.meter(root, {fill:'#a83a32', width:260}); m.set(0..1) */
  meter(parent, { fill = '#a83a32', width = 240, height = 10, cls = '' } = {}) { const e = h('div', 'pq-meter ' + cls, '<b></b><i></i>'); e.style.cssText = `width:${width}px;height:${height}px;--fill:${fill}`; parent.append(e); const [b, i] = e.children; let v = 1, chip = 1, hold = 0; const m = { el: e, set: (x) => { x = Math.max(0, Math.min(1, x)); if (Math.abs(x - v) < 1e-4) return; if (x < v - 0.012) hold = 0.45; v = x; i.style.transform = `scaleX(${v})`; }, tick: (dt) => { if (hold > 0) hold -= dt; else if (chip > v) { chip = Math.max(v, chip - dt * 0.9); b.style.transform = `scaleX(${chip})`; } if (chip < v) { chip = v; b.style.transform = `scaleX(${chip})`; } } }; this.meters.add(m); return m; }
  meters = new Set();
  tick(dt) { for (const m of this.meters) m.el.isConnected ? m.tick(dt) : this.meters.delete(m); if (this.#sub > 0 && (this.#sub -= dt) <= 0) this.subEl.classList.remove('on'); const c = this.#choice; if (c) { c.btns.forEach((b, i) => b.classList.toggle('sel', i === c.sel)); if (c.ms) { c.left -= dt; c.bar.style.transform = `scaleX(${Math.max(0, c.left / c.ms)})`; if (c.left <= 0) c.done(-1); } } }
  reset() { this.cancelChoice(); this.newRoot(); this.meters.clear(); this.prompt(null); this.lastObj = undefined; this.objective(null); this.toasts.replaceChildren(); this.subEl.classList.remove('on'); this.titleEl.classList.remove('on'); this.closeScreen(); }
  // ---- screens
  screen(cls, html) { this.closeScreen(); const s = (this.cur = h('div', `pq-screen ${cls}`, html)); s.setAttribute('role', 'dialog'); this.screens.append(s); s.addEventListener('pointerover', (e) => { if (e.target.closest('button') && e.pointerType === 'mouse' && e.target.closest('button') !== this.hov) { this.hov = e.target.closest('button'); this.audio.play('ui_move'); } }); return s; }
  closeScreen() { this.cur?.remove(); this.cur = null; }
  focusables() { return [...(this.cur?.querySelectorAll('button:not([hidden]), input, select') || [])].filter((e) => e.offsetParent); }
  /** Arrow keys and gamepad inside menus. */
  nav(dir) { const f = this.focusables(); if (!f.length) return; const i = f.indexOf(document.activeElement); f[i < 0 ? 0 : (i + dir + f.length) % f.length].focus(); this.audio.play('ui_move'); }
  buttons(s, defs) { const w = h('div', 'pq-btns'); for (const [label, fn, main] of defs.filter(Boolean)) { const b = h('button', main ? 'main' : '', esc(label)); b.addEventListener('click', () => { this.audio.play('ui_select'); fn(); }); w.append(b); } s.append(w); return w; }
  /** Title card with difficulty buttons over a progress bar. Resolves with the chosen id. */
  intro(realm, records) {
    const s = this.screen('solid', `<div class="pq-col"><div class="pq-kicker">${esc(realm.genre || '')}</div><h1>${esc(realm.title)}</h1>${realm.blurb ? `<p class="pq-lede">${esc(realm.blurb)}</p>` : ''}<div class="pq-diffs"></div><div class="pq-load"><div class="pq-bar"><i></i></div><p><span></span><span></span></p></div></div>`), col = s.firstChild, d = s.querySelector('.pq-diffs'); this.load = { bar: s.querySelector('.pq-bar i'), t: s.querySelectorAll('.pq-load span'), box: s.querySelector('.pq-load') };
    const pick = new Promise((res) => { if (!(realm.difficulties?.length > 1)) { d.remove(); return res(null); } for (const x of realm.difficulties) { const r = records[x.id], b = h('button', '', `<strong>${esc(x.label)}</strong><span>${esc(x.blurb || '')}</span>${r ? `<small>Best: rank ${esc(r.rank)}, ${fmtTime(r.time)}</small>` : ''}`); b.addEventListener('click', () => { this.audio.unlock().then(() => this.audio.play('ui_select')); d.style.display = 'none'; res(x.id); }); d.append(b); if (x.id === 'standard') setTimeout(() => b.focus({ focusVisible: false }), 0); } });
    if (this.host.onExit) { const b = h('div', 'pq-btns'); b.innerHTML = '<button>Back</button>'; b.firstChild.addEventListener('click', () => this.host.leave()); col.append(b); } return pick;
  }
  progress(p, label) { if (!this.load) return; this.load.bar.style.transform = `scaleX(${p})`; this.load.t[0].textContent = label; this.load.t[1].textContent = Math.round(p * 100) + '%'; }
  error(msg, retry) { const s = this.screen('solid', `<div class="pq-col"><h1>Something broke</h1><p class="pq-lede">${esc(msg)}</p></div>`); this.buttons(s.firstChild, [['Try again', retry, true], this.host.onExit && ['Leave', () => this.host.leave()], ['Portfolio', () => this.host.portfolio()]]); }
  pause() {
    const { host } = this, s = this.screen('', '<div class="pq-menu"><h2>Paused</h2><nav></nav><div class="pq-set"></div></div>'), nav = s.querySelector('nav'), pane = s.querySelector('.pq-set'); const add = (label, fn, tab) => { const b = h('button', '', esc(label)); b.addEventListener('click', () => { this.audio.play('ui_select'); if (tab) { nav.querySelectorAll('button').forEach((x) => x.removeAttribute('aria-current')); b.setAttribute('aria-current', 'true'); } fn(); }); nav.append(b); return b; };
    add('Resume', () => host.resume()).focus({ focusVisible: false }); if (host.canCheckpoint) add('Restart from checkpoint', () => host.restartCheckpoint()); const st = add('Settings', () => this.#settings(pane), true); add('Controls', () => this.#controls(pane), true); if (host.realm.difficulties?.length > 1) add('Difficulty', () => this.#difficulty(pane), true); add('Portfolio', () => host.portfolio()); if (host.onExit) add('Exit to the Archive', () => host.leave()); st.setAttribute('aria-current', 'true'); this.#settings(pane);
  }
  #settings(p) {
    const { host } = this, S = host.settings; p.replaceChildren(); const row = (label, el, out) => { const l = h('label', '', `<span>${label}</span>`); l.append(el); if (out) l.append(out); p.append(l); };
    const range = (label, k, min, max, step, f = (v) => Math.round(v * 100)) => { const i = h('input'), o = h('output'); Object.assign(i, { type: 'range', min, max, step, value: S[k] }); o.textContent = f(S[k]); i.addEventListener('input', () => { o.textContent = f(+i.value); host.setSetting(k, +i.value); }); row(label, i, o); }; const check = (label, k) => { const i = h('input'); i.type = 'checkbox'; i.checked = S[k]; i.addEventListener('change', () => host.setSetting(k, i.checked)); row(label, i); }; const sel = (label, k, opts) => { const i = h('select'); for (const [v, t] of opts) i.append(new Option(t, v, false, S[k] === v)); i.addEventListener('change', () => host.setSetting(k, i.value)); row(label, i); };
    range('Volume', 'master', 0, 1, 0.05); range('Music', 'music', 0, 1, 0.05); range('Effects', 'sfx', 0, 1, 0.05); range('Look sensitivity', 'sensitivity', 0.2, 3, 0.05, (v) => (+v).toFixed(2)); range('Field of view', 'fov', -10, 20, 1, (v) => (v > 0 ? '+' : '') + v); range('Camera shake', 'shake', 0, 1, 0.1); check('Invert vertical look', 'invertY'); check('Reduced motion', 'reducedMotion'); sel('Subtitles', 'subtitles', [['normal', 'Normal'], ['large', 'Large'], ['off', 'Off']]); sel('Graphics', 'quality', [['auto', `Automatic (now ${host.quality.tier})`], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']]);
  }
  #controls(p) { const I = this.host.input, L = this.host.realm.controls?.labels || {}; const used = this.host.realm.controls?.actions || Object.keys({ ...ACTION_NAMES, ...L }); p.innerHTML = '<div class="pq-keys"></div>'; const g = p.firstChild; const row = (n, k) => g.append(h('div', '', `<span>${esc(n)}</span><span>${k.map((x) => `<span class="pq-key">${esc(x)}</span>`).join('')}</span>`)); if (I.device !== 'pad') row('Move', ['W', 'A', 'S', 'D']); for (const a of used) row(L[a] || ACTION_NAMES[a], I.device === 'pad' ? [I.label(a)] : [...new Set((I.bindings[a] || []).map(keyName))].slice(0, 2)); }
  #difficulty(p) { const { host } = this; p.replaceChildren(h('p', '', 'Changing difficulty restarts from the last checkpoint.')); for (const d of host.realm.difficulties) { const b = h('div', 'pq-btns'); b.style.marginTop = 0; b.innerHTML = `<button class="${d.id === host.difficulty ? 'main' : ''}">${esc(d.label)}</button>`; b.firstChild.addEventListener('click', () => host.changeDifficulty(d.id)); p.append(b); } }
  death({ title = 'You fell', cause = '', hint = '' }) { this.screen('pq-death', `<div><h1>${esc(title)}</h1>${cause ? `<p>${esc(cause)}</p>` : ''}${hint ? `<p>${this.glyphs(hint)}</p>` : ''}</div>`); return this.cur; }
  results({ title, rank, time, stats = {}, best, isBest, project, first }, on) {
    this.hideWork(); const w = WORK[project];
    const s = this.screen('solid', `<div class="pq-col"><div class="pq-res"><div class="pq-rank">${esc(rank)}</div><div><div class="pq-kicker">${first ? 'An ember comes home' : 'Realm complete'}</div><h1 style="font-size:clamp(32px,5vw,58px)">${esc(title)}</h1></div><dl><dt>Time</dt><dd>${fmtTime(time)}</dd>${Object.entries(stats).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}<dt>Best</dt><dd class="${isBest ? 'pq-best' : ''}">${isBest ? 'New best' : `${esc(best.rank)}, ${fmtTime(best.time)}`}</dd></dl></div>${w ? `<div class="pq-did"><h2>${esc(w.did)}</h2><p>${esc(w.why)}</p></div>` : ''}</div>`); this.buttons(s.firstChild, [project && [w ? `See ${w.name}: demo and code` : 'See the project behind this realm', on.project, true], on.leave && ['Return to the Archive', on.leave, !project], ['Play again', on.again]]); setTimeout(() => s.querySelector('.main')?.focus({ focusVisible: false }), 600);
  }
}
