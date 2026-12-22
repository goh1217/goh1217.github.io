// RealmHost: owns the renderer, audio, input and UI, and runs one realm at a time.
import * as THREE from 'three';
import { Emitter, disposeTree } from './util.js';
import { GameTime } from './time.js';
import { SaveStore, DEFAULT_SETTINGS } from './save.js';
import { Input } from './input.js';
import { TouchControls } from './touch.js';
import { Assets } from './assets.js';
import { RenderPipeline, AdaptiveQuality, TIERS, detectTier } from './render.js';
import { Atmosphere, Sky, FollowSun } from './atmosphere.js';
import { AudioEngine } from './audio/index.js';
import { FX } from './fx.js';
import { UI } from './ui.js';
const FIXED = 1 / 60;

export class RealmHost {
  /**
   * container: element that fills the screen. load(id) -> realm module. onExit(result|null): player left (hub decides what next; omit to hide exit buttons).
   * onPortfolio(panelId|undefined): open the portfolio overlay.
   */
  constructor({ container, load, onExit = null, onPortfolio = () => {} }) {
    Object.assign(this, { container, loadModule: load, onExit, onPortfolio }); this.saves = new SaveStore(); this.store = this.saves.scope('settings'); this.settings = { ...DEFAULT_SETTINGS, ...this.store.all() }; if (this.store.get('reducedMotion') === undefined && matchMedia('(prefers-reduced-motion: reduce)').matches) this.settings.reducedMotion = true;
    this.pipeline = new RenderPipeline(container); this.audio = new AudioEngine(this.settings); this.ui = new UI(container, this); this.input = new Input({ settings: this.settings, element: this.pipeline.renderer.domElement }); this.touch = new TouchControls(this.ui.touchLayer, this.input); container.dataset.subs = this.settings.subtitles;
    this.adaptive = new AdaptiveQuality('medium', (q) => this.#quality(q)); this.input.onUnlock = () => { if (this.playing && !this.debug) this.pause(); }; this.input.onPadButton = (b) => this.#pad(b);
    this.#listen(window, 'keydown', (e) => this.#key(e), true); this.#listen(window, 'pointerdown', () => { this.any = true; this.audio.ctx && this.audio.unlock(); }, true); this.#listen(document, 'visibilitychange', () => { if (document.hidden) { if (this.playing && !this.debug) this.pause(); this.audio.suspend(); } else { this.audio.resume(); this.last = performance.now(); this.adaptive.reset(); } });
    this.#listen(this.pipeline.renderer.domElement, 'webglcontextlost', (e) => { e.preventDefault(); if (this.dead) return; this.lost = true; this.ui.error('The graphics driver reset. Your progress up to the last checkpoint is saved.', () => location.reload()); });
    this.last = performance.now(); const loop = (t) => { if (this.dead) return; this.raf = requestAnimationFrame(loop); this.#frame(t); }; this.raf = requestAnimationFrame(loop);
  }
  #off = []; #listen(t, n, f, o) { t.addEventListener(n, f, o); this.#off.push(() => t.removeEventListener(n, f, o)); }
  get playing() { return !!this.inst && !this.paused && !this.done && !this.loading; }
  get quality() { return this.adaptive.quality; }

  // ---- lifecycle
  /** Load and start a realm. opts: difficulty (skips the select screen), quality (locks a tier), debug */
  async run(id, opts = {}) {
    const token = (this.token = Symbol(id)), stale = () => this.token !== token; this.#teardown(); Object.assign(this, { id, loading: true, paused: false, done: false, dying: null, opts, debug: !!opts.debug, lastResult: null }); this.input.active = false; this.input.enabled = true; this.ui.fade(0, 0);
    try {
      const mod = await this.loadModule(id); if (stale()) return; const realm = (this.realm = mod.default || mod); this.container.style.setProperty('--accent', realm.theme?.accent || ''); this.container.style.setProperty('--tint', realm.theme?.tint || '');
      const tier = opts.quality || (this.settings.quality !== 'auto' ? this.settings.quality : null); this.adaptive.locked = !!tier; this.adaptive.tier = TIERS[tier] ? tier : detectTier(this.pipeline.renderer); this.adaptive.scale = 1; this.adaptive.reset(); this.pipeline.resetLook(); this.pipeline.setQuality(this.quality);
      this.input.setControls(realm.controls); this.touch.setButtons(realm.controls?.touch || ['interact']); if (realm.grade) Object.assign(this.pipeline.grade, realm.grade);
      const assets = (this.assets = new Assets(this.pipeline.renderer)), list = (typeof realm.assets === 'function' ? realm.assets(this.quality) : realm.assets) || [], valid = realm.difficulties?.some((d) => d.id === opts.difficulty);
      const choose = valid || (opts.debug && !opts.intro) ? (this.ui.intro({ ...realm, difficulties: null }, {}), Promise.resolve(opts.difficulty)) : this.ui.intro(realm, this.saves.records(id));
      let label = 'Fetching'; this.ui.progress(0, label); this.audio.init(); const sounds = realm.sounds ? this.audio.preload(realm.sounds, 10) : Promise.resolve(); sounds.then(() => this.audio.preload(undefined, 0)); // the rest of the library warms up in the background
      const loadAll = assets.preload(list, (p) => { if (!stale()) this.ui.progress(p * 0.9, label); }); loadAll.then(() => { if (!stale() && !this.ctx) this.ui.progress(1, 'Ready when you are'); }, () => {}); const [, picked] = await Promise.all([loadAll, choose]); if (stale()) return; if (!this.debug) this.input.lockPointer(); label = 'Building the world'; this.ui.progress(0.92, label);
      this.difficulty = picked || opts.difficulty || (realm.difficulties?.some((d) => d.id === 'standard') ? 'standard' : realm.difficulties?.[0]?.id) || 'standard'; await Promise.race([sounds, new Promise((r) => setTimeout(r, 2500))]); await new Promise((r) => setTimeout(r, 30));
      const ctx = this.#context(realm, assets); const inst = await realm.create(ctx); if (stale()) { inst?.dispose?.(); return; } this.inst = inst || { update() {}, dispose() {} }; this.canCheckpoint = !!(this.inst.restartCheckpoint || this.inst.respawn);
      this.ui.progress(0.97, 'Lighting the lamps'); this.#tick(FIXED); await this.pipeline.warmup(this.scene, this.camera); if (stale()) return; this.ui.progress(1, ''); this.loading = false; this.last = performance.now(); this.adaptive.reset(); this.input.reset(); this.input.active = true; await this.ui.fade(1, this.debug ? 0 : 180); this.ui.closeScreen(); this.ui.fade(0, this.debug ? 0 : 700); if (this.debug) this.#hooks(); this.events.emit('start'); this.inst.start?.();
    } catch (e) { if (stale()) return; console.error('[realm]', e); this.loading = false; this.ui.error(e.message || String(e), () => this.run(id, opts)); }
  }
  #context(realm, assets) {
    const scene = (this.scene = new THREE.Scene()), camera = (this.camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.08, realm.far || 600)), host = this; scene.add(camera); this.time = new GameTime(); this.events = new Emitter(); this.acc = 0; this.disposables = []; this.audio.beginScope();
    const ctx = (this.ctx = {
      scene, camera, renderer: this.pipeline.renderer, difficulty: this.difficulty, save: this.saves.scope(realm.id), saves: this.saves, time: this.time, assets, input: this.input, audio: this.audio, ui: this.ui, settings: this.settings, events: this.events, touch: this.touch, debug: { enabled: this.debug, god: false },
      get quality() { return host.quality; }, get realm() { return host.inst; }, player: null, atmosphere: new Atmosphere(scene),
      /** Dispose x automatically on exit; update(dt) is called too if present. */
      track: (x) => { this.disposables.push(x); return x; },
      /** Sky dome + image-based light. ctx.sky({top,horizon,...}, {visible:true, env:0.6}) */
      sky: (opts = {}, { visible = true, env = 0.6 } = {}) => { const s = new Sky(ctx, opts); if (visible) scene.add(s.mesh); if (env > 0) s.bakeEnvironment(env); this.disposables.push(s); return s; },
      /** Follow-the-player directional light; call sun.update(playerPosition) every tick. */
      sun: (opts) => ctx.track(new FollowSun(ctx, opts)),
      complete: (r = {}) => this.#complete(r), exit: () => this.leave(), die: (o = {}) => this.#die(o), pause: () => this.pause(), portfolio: (p) => this.portfolio(p),
    });
    ctx.fx = new FX(ctx, this.pipeline, { lights: this.quality.tier === 'low' ? 2 : 3 }); const base = ctx.sky({ top: 0x2c3540, horizon: 0x6d747c, ground: 0x1b1916, clouds: 0, sunIntensity: 3 }, { visible: false, env: 0.35 }); base.isDefault = true; return ctx;
  }
  #teardown() {
    this.input.unlockPointer(); this.input.active = false; if (this.ctx) { try { this.inst?.dispose?.(); } catch (e) { console.error('[realm dispose]', e); } this.inst = null; this.time.clearTimers(); this.events.clear(); this.ctx.fx.dispose(); for (const d of this.disposables) d.dispose?.(); this.audio.endScope(); disposeTree(this.scene); this.scene.environment = null; this.scene.background = null; this.scene.clear(); this.ctx.atmosphere.dispose(); this.pipeline.renderer.renderLists.dispose(); this.ctx = this.scene = this.camera = null; }
    this.assets?.dispose(); this.assets = null; this.ui.reset(); this.input.reset(); if (window.__pq?.host === this) window.__pq.ready = false;
  }
  /** Leave the current realm. Deferred to the end of the frame so realms can call it anywhere. */
  leave() { this.leaving = true; if (!this.inst || this.paused || this.done || this.loading) this.#flush(); }
  #flush() { if (!this.leaving) return; this.leaving = false; const r = this.lastResult, id = this.id; this.token = null; this.audio.setPaused(false); this.#teardown(); this.loading = this.paused = this.done = false; this.onExit?.(r, id); }
  dispose() { this.dead = true; this.token = null; cancelAnimationFrame(this.raf); this.#teardown(); this.#off.forEach((f) => f()); this.input.dispose(); this.touch.dispose(); this.audio.dispose(); this.pipeline.dispose(); this.container.replaceChildren(); this.container.classList.remove('pq'); if (window.__pq?.host === this) delete window.__pq; }

  // ---- loop
  #frame(t) {
    const rdt = Math.min((t - this.last) / 1000, 0.1), raw = t - this.last; this.last = t; this.input.pollPad(rdt); if (!this.inst || this.loading || this.lost || document.hidden) return;
    if (this.paused) { if (this.pipeline.dirty) this.#render(0); return; }
    if (!this.manual && rdt > 0) { const n = Math.max(1, Math.ceil(rdt / 0.034)); for (let i = 0; i < n && this.inst && !this.leaving; i++) this.#tick(rdt / n); } if (this.leaving) return this.#flush(); if (!this.inst || this.paused || this.loading) return;
    this.inst.frame?.(rdt); this.#render(rdt); this.audio.update(this.camera); this.adaptive.sample(raw);
  }
  #render(rdt) { const s = this.ctx.fx.shaker; s.apply(this.camera, this.time.real, this.settings.shake * (this.settings.reducedMotion ? 0.3 : 1)); this.pipeline.render(this.scene, this.camera, rdt); s.restore(this.camera); }
  #tick(rdt) {
    this.input.tick(rdt); const dt = this.time.advance(rdt), i = this.inst; if (this.input.pressed('pause') && this.playing) return this.pause();
    if (i.fixedUpdate) { this.acc += dt; while (this.acc >= FIXED - 1e-9) { i.fixedUpdate(FIXED); this.acc -= FIXED; if (this.inst !== i) return; } this.time.alpha = this.acc / FIXED; }
    i.update(dt, rdt); if (this.inst !== i) return; for (const d of this.disposables) if (d.autoUpdate !== false) d.update?.(dt); this.ctx.fx.update(dt, rdt); this.ui.tick(rdt); if (this.dying) this.#dying(rdt);
  }
  // ---- death, results, pause
  #die({ cause = '', title, hint = '', delay = 0.7, auto = 2.6, sound = 'death' } = {}) { if (this.dying || this.done) return this.dying?.promise; const d = (this.dying = { t: 0, delay, auto, cause, title: title || this.realm.deathTitle, hint }); this.input.enabled = false; this.ui.cancelChoice(); this.ui.prompt(null); if (sound) { this.audio.duck(1, 3000); this.audio.play(sound); } this.deaths = (this.deaths || 0) + 1; d.promise = new Promise((r) => { d.res = r; }); return d.promise; }
  #dying(dt) {
    const d = this.dying; d.t += dt; if (d.t >= d.delay && !d.shown) { d.shown = true; this.any = false; this.ui.death({ title: d.title, cause: d.cause, hint: d.hint }); } const fast = d.shown && this.any && d.t > d.delay + 0.35;
    if (!(fast || d.t >= d.delay + d.auto) || d.leaving) return; d.leaving = true; const back = () => { this.dying = null; this.input.enabled = true; this.input.reset(); this.ui.closeScreen(); this.ctx.fx.vignette(0); if (this.inst.respawn) { this.inst.respawn(); d.res(); this.ui.fade(1, 0); this.ui.fade(0, 450); } else this.run(this.id, { ...this.opts, difficulty: this.difficulty }); }; if (this.botting) back(); else this.ui.fade(1, 180).then(() => { if (this.dying === d) back(); });
  }
  #complete({ time = this.time.now, rank = 'C', stats = {}, project = this.realm.project } = {}) { if (this.done) return this.lastResult; const rec = this.saves.record(this.id, this.difficulty, { time, rank, stats }); this.lastResult = { id: this.id, difficulty: this.difficulty, time, rank, stats, ...rec }; this.done = true; this.input.enabled = false; this.input.active = false; this.input.unlockPointer(); this.ui.cancelChoice(); this.ui.prompt(null); this.touch.layer.style.visibility = 'hidden'; this.ui.results({ title: this.realm.title, project, ...this.lastResult }, { project: () => this.portfolio(project), leave: this.onExit && (() => this.leave()), again: () => { this.touch.layer.style.visibility = ''; this.run(this.id, { ...this.opts, difficulty: this.difficulty }); } }); this.events.emit('complete', this.lastResult); return this.lastResult; }
  pause() { if (!this.playing || this.dying) return; this.paused = true; this.input.active = false; this.input.unlockPointer(); this.input.reset(); this.audio.setPaused(true); this.audio.play('ui_open'); this.touch.layer.style.visibility = 'hidden'; this.ui.pause(); this.events.emit('pause'); }
  resume() { if (!this.paused) return; this.paused = false; this.ui.closeScreen(); this.input.reset(); this.input.active = true; this.audio.setPaused(false); this.touch.layer.style.visibility = ''; this.last = performance.now(); this.adaptive.reset(); if (!this.debug) this.input.lockPointer(); this.events.emit('resume'); }
  restartCheckpoint() { this.resume(); if (this.inst.restartCheckpoint) this.inst.restartCheckpoint(); else if (this.inst.respawn) this.inst.respawn(); else this.run(this.id, { ...this.opts, difficulty: this.difficulty }); }
  changeDifficulty(id) { this.difficulty = this.ctx.difficulty = id; if (this.inst.setDifficulty) { this.inst.setDifficulty(id); this.restartCheckpoint(); } else { this.resume(); this.run(this.id, { ...this.opts, difficulty: id }); } }
  portfolio(panel) { if (this.playing) this.pause(); this.onPortfolio(panel); }
  setSetting(k, v) { this.settings[k] = v; this.store.set(k, v); this.audio.applySettings(); this.container.dataset.subs = this.settings.subtitles; if (k === 'quality') { if (v === 'auto') this.adaptive.setTier(detectTier(this.pipeline.renderer), false); else this.adaptive.setTier(v, true); } this.events?.emit('settings', this.settings); }
  #quality(q) { this.pipeline.setQuality(q); this.events?.emit('quality', q); }
  #key(e) {
    this.any = true; if (e.target?.closest?.('input, select, textarea') && !['Escape'].includes(e.code)) return; if (this.ui.choosing && this.playing) { if (this.ui.onKey(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); } return; }
    if (this.ui.cur) { if (e.code === 'Escape' && this.paused && !e.repeat) { e.stopImmediatePropagation(); this.resume(); } else if (['ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'].includes(e.code)) { e.preventDefault(); this.ui.nav(e.code === 'ArrowDown' || e.code === 'ArrowRight' ? 1 : -1); } }
  }
  #pad(b) { this.any = true; if (this.ui.choosing && this.playing) return this.ui.onKey({ 12: 'ArrowUp', 13: 'ArrowDown', 0: 'Enter' }[b] || ''); if (!this.ui.cur || this.playing) return false; if (b === 12 || b === 14) this.ui.nav(-1); else if (b === 13 || b === 15) this.ui.nav(1); else if (b === 0) document.activeElement?.click?.(); else if ((b === 1 || b === 9) && this.paused) this.resume(); return true; }

  // ---- debug
  #hooks() {
    const host = this, body = () => host.ctx.player?.body; window.__pq = {
      host, ready: true, get ctx() { return host.ctx; }, get realm() { return host.inst; },
      input: { look: (x, y) => host.input.bot.look(x, y), press: (a, ms = 80, delay = 0) => host.input.bot.press(a, ms, delay), move: (x, y) => host.input.bot.move(x, y), release: () => host.input.bot.release() },
      /** Freeze real-time simulation so only step() advances it. */
      manual: (v = true) => { host.manual = v; },
      step: (seconds = FIXED) => { host.botting = true; const n = Math.max(1, Math.round(seconds * 60)); let k = 0; for (; k < n && host.inst && !host.paused && !host.leaving && !host.loading; k++) host.#tick(FIXED); host.botting = false; if (host.leaving) host.#flush(); return window.__pq.state(); },
      god: (v = true) => { host.ctx.debug.god = v; host.inst.debug?.god?.(v); }, teleport: (x, y, z) => { if (host.inst.debug?.teleport) host.inst.debug.teleport(x, y, z); else body()?.teleport(x, y, z); },
      render: () => { host.#render(0); host.audio.update(host.camera); },
      state: () => { const p = body()?.position, a = host.ctx?.player?.actor, i = host.pipeline.info; return { realm: host.id, time: +(host.time?.now ?? 0).toFixed(2), difficulty: host.difficulty, paused: !!host.paused, done: !!host.done, dying: !!host.dying, player: p && { x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2), grounded: body().grounded }, hp: a?.hp, stamina: a?.stamina, calls: i.calls, triangles: i.triangles, geometries: i.geometries, textures: i.textures, programs: i.programs, tier: host.quality.tier, scale: host.quality.scale, p95: host.adaptive.p95, ...host.inst?.debug?.state?.() }; },
    };
  }
}
