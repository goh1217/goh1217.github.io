// Audio engine: buses, positional voices, convolution reverb, occlusion, ducking and a generative adaptive score.
// One AudioContext for the whole page; realms get scoped access and everything they started stops on exit.
import { SOUNDS, SOUND_NAMES } from './sounds.js';
import { INSTRUMENTS } from './instruments.js';
import { SCORES } from './scores.js';
import { impulse, SR } from './dsp.js';
import { rng, clamp } from '../util.js';
import RenderWorker from './render.worker.js?worker';
import { clipKey, gapAfter, sentences } from './lines.js';

const REVERBS = {
  none: null, room: { time: 0.5, bright: 5200, dark: 1500, size: 0.012, wet: 0.6 }, corridor: { time: 0.9, bright: 4800, dark: 1200, size: 0.02, pre: 0.012, wet: 0.8 }, manor: { time: 1.3, bright: 3800, dark: 700, size: 0.03, pre: 0.012, wet: 0.8 }, hall: { time: 2.3, bright: 5200, dark: 800, size: 0.05, pre: 0.022, wet: 1 },
  chapel: { time: 3.8, bright: 5600, dark: 900, size: 0.07, pre: 0.03, wet: 1.1 }, cave: { time: 2.8, bright: 2800, dark: 500, size: 0.06, pre: 0.018, wet: 1.2 }, courtyard: { time: 1.2, bright: 4200, dark: 900, size: 0.09, pre: 0.035, density: 0.25, wet: 0.7 }, outdoor: { time: 1, bright: 3000, dark: 500, size: 0.12, pre: 0.05, density: 0.08, wet: 0.45 },
};
const posOf = (p) => (p?.isVector3 ? p : p?.isObject3D ? p.getWorldPosition(p.userData.__ap ||= p.position.clone()) : p?.pos || (typeof p === 'function' ? p() : p));

export class AudioEngine {
  bufs = new Map(); clips = new Map(); talking = {}; spoken = 0; voices = new Set(); #jobs = new Map(); #id = 0; #ir = new Map(); #last = {}; score = null; intensity = 0; occluder = null;
  constructor(settings) { this.settings = settings; }
  /** Create the graph. Safe to call before a user gesture; unlock() resumes it. */
  init() {
    if (this.ctx) return this; const c = (this.ctx = new AudioContext({ latencyHint: 'interactive', sampleRate: SR })); const G = (to, v = 1) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; };
    const lim = (this.limiter = c.createDynamicsCompressor()); lim.threshold.value = -9; lim.knee.value = 6; lim.ratio.value = 9; lim.attack.value = 0.003; lim.release.value = 0.18; lim.connect(c.destination); this.meterNode = c.createAnalyser(); this.meterNode.fftSize = 2048; lim.connect(this.meterNode);
    this.master = G(lim); this.world = G(this.master); // world is muffled as a whole by lowpass(), e.g. low health or underwater
    this.muffle = c.createBiquadFilter(); this.muffle.type = 'lowpass'; this.muffle.frequency.value = 20000; this.muffle.Q.value = 0.5; this.world.disconnect(); this.world.connect(this.muffle).connect(this.master);
    this.sfx = G(this.world); this.duckNode = G(this.master); this.musicBus = G(this.duckNode); this.ambBus = G(this.world); this.uiBus = G(this.master); this.revIn = c.createGain(); this.revOut = G(this.world); this.applySettings(); this.#loadVoices();
    try { this.workers = Array.from({ length: (navigator.hardwareConcurrency || 2) > 4 ? 2 : 1 }, () => { const w = new RenderWorker(); w.onmessage = (e) => this.#done(e.data); return w; }); } catch { this.workers = []; }
    return this;
  }
  async unlock() { this.init(); this.#loadVoices(); if (this.ctx.state !== 'running' && !this.paused) await this.ctx.resume().catch(() => {}); }
  suspend() { this.paused = true; this.ctx?.suspend(); } resume() { this.paused = false; this.ctx?.resume().catch(() => {}); }
  /** Pause menu: hush the world but keep interface sounds. */
  setPaused(v) { if (!this.ctx) return; const t = this.ctx.currentTime; this.world.gain.setTargetAtTime(v ? 0 : 1, t, 0.05); this.duckNode.gain.cancelScheduledValues(t); this.duckNode.gain.setTargetAtTime(v ? 0.3 : 1, t, 0.1); }
  applySettings() { if (!this.ctx) return; const s = this.settings, t = this.ctx.currentTime, q = (v) => (v ?? 1) ** 1.6; this.master.gain.setTargetAtTime(q(s.master), t, 0.05); this.musicBus.gain.setTargetAtTime(q(s.music) * 0.75, t, 0.05); for (const b of [this.sfx, this.ambBus, this.uiBus]) b.gain.setTargetAtTime(q(s.sfx), t, 0.05); }
  // ---- rendering
  #render(job, pri, id) { return new Promise((res) => { this.#jobs.set(id, res); const w = this.workers[id % this.workers.length]; if (w) w.postMessage({ ...job, id, pri }); else setTimeout(() => import('./render.worker.js').then((m) => this.#done({ id, data: m.render(job) })), 0); }); }
  #done({ id, data }) { const res = this.#jobs.get(id); this.#jobs.delete(id); if (!res) return; if (!data) return res(null); const b = this.ctx.createBuffer(1, data.length, SR); b.copyToChannel(data, 0); res(b); }
  #get(key, job, pri = 1) { let e = this.bufs.get(key); if (!e) { e = { buf: null, id: ++this.#id, pri }; this.bufs.set(key, e); e.p = this.#render(job, pri, e.id).then((b) => (e.buf = b)); } else if (!e.buf && pri > e.pri) { e.pri = pri; this.workers[e.id % this.workers.length]?.postMessage({ bump: e.id, pri }); } return e; }
  #sound(name, v, pri) { return this.#get(`s:${name}:${v}`, { kind: 'sound', name, seed: v * 7919 + name.length * 131 + name.charCodeAt(0) }, pri); }
  /** Render sounds ahead of time. names default to everything. Resolves when ready. */
  preload(names = SOUND_NAMES, pri = 5) { this.init(); return Promise.all(names.flatMap((n) => { const s = SOUNDS[n]; if (!s) { console.warn('[audio] unknown sound', n); return []; } return Array.from({ length: s.v }, (_, i) => this.#sound(n, i, pri).p); })); }
  // ---- voices
  /**
   * One-shot. opts: pos (Vector3|Object3D, omit for 2D), vol, rate, delay (s), wet (reverb send 0..1+), jitter (pitch, default 0.04), hrtf, bus 'sfx'|'amb'|'ui', ref (m), pan (-1..1, 2D only)
   * Returns a handle {stop(fade), vol(v,t), rate(v,t), occlude(0..1)} or null.
   */
  play(name, opts = {}) {
    const s = SOUNDS[name]; if (!s) { if (!this.#last['!' + name]) { this.#last['!' + name] = 1; console.warn('[audio] unknown sound', name); } return null; } if (!this.ctx || this.ctx.state !== 'running') return null;
    const now = this.ctx.currentTime, key = 'n:' + name; if (now - (this.#last[key] ?? -1) < 0.02) return null; this.#last[key] = now; // two identical hits in one frame just clip
    const v = s.v > 1 ? (this.#last['v:' + name] = ((this.#last['v:' + name] ?? 0) + 1 + ((Math.random() * (s.v - 1)) | 0)) % s.v) : 0, e = this.#sound(name, v, 50);
    const p = posOf(opts.pos); if (p && this.lx !== undefined && (p.x - this.lx) ** 2 + (p.y - this.ly) ** 2 + (p.z - this.lz) ** 2 > ((opts.ref ?? s.ref) * 26) ** 2) return null;
    if (!e.buf) { const h = { stop() { this.dead = true; }, vol() {}, rate() {}, occlude() {} }; e.p.then(() => { if (!h.dead && e.buf && this.ctx.currentTime - now < 0.25) Object.assign(h, this.#voice(name, s, e.buf, opts, false)); }); return h; } // first use before warm-up: late is better than silent, very late is not
    if (this.voices.size > 44) { let old = null; for (const x of this.voices) if (!x.loop && (!old || x.t < old.t)) old = x; old?.stop(0.03); }
    return this.#voice(name, s, e.buf, opts, false);
  }
  /** Looping sound that follows opts.pos (pass a Vector3 or Object3D and it is tracked). fade: seconds in. Same handle as play. */
  loop(name, opts = {}) {
    this.init(); const s = SOUNDS[name]; if (!s) { console.warn('[audio] unknown sound', name); return { stop() {}, vol() {}, rate() {}, occlude() {} }; } const h = { queued: {}, stop(f) { this.dead = true; }, vol(v) { this.queued.vol = v; }, rate(v) { this.queued.rate = v; }, occlude(v) { this.queued.occlude = v; } };
    const e = this.#sound(name, 0, 40), go = () => { if (h.dead || !e.buf) return; const q = h.queued, real = this.#voice(name, s, e.buf, { fade: 0.4, ...opts, ...(q.vol !== undefined ? { vol: q.vol } : {}), jitter: 0 }, true); h.stop = real.stop; h.vol = real.vol; h.rate = real.rate; h.occlude = real.occlude; h.voice = real; if (q.rate !== undefined) real.rate(q.rate, 0); if (q.occlude !== undefined) real.occlude(q.occlude); };
    this.scope?.add(h); e.buf ? go() : e.p.then(go); return h;
  }
  #voice(name, s, buffer, o, loop) {
    const c = this.ctx, t = c.currentTime + (o.delay || 0), src = c.createBufferSource(); src.buffer = buffer; src.loop = loop; const base = (o.rate ?? 1) * (1 + (Math.random() * 2 - 1) * (o.jitter ?? 0.04)); src.playbackRate.value = base;
    const g = c.createGain(), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 20000; lp.Q.value = 0.3; const V = s.vol; g.gain.value = 0; g.gain.setValueAtTime(o.fade ? 0 : V * (o.vol ?? 1), t); if (o.fade) g.gain.linearRampToValueAtTime(V * (o.vol ?? 1), t + o.fade);
    (o.insert ? o.insert(src) : src).connect(lp).connect(g); const bus = o.bus === 'ui' || name.startsWith('ui_') ? this.uiBus : o.bus === 'amb' ? this.ambBus : this.sfx; let out = g, pn = null; const p = posOf(o.pos), send = c.createGain(); send.gain.value = (o.wet ?? s.wet) * (bus === this.uiBus ? 0 : 1);
    if (p) { pn = c.createPanner(); pn.panningModel = o.hrtf ? 'HRTF' : 'equalpower'; pn.distanceModel = 'inverse'; pn.refDistance = o.ref ?? s.ref; pn.maxDistance = 400; pn.rolloffFactor = o.rolloff ?? 1.15; this.#place(pn, p, 0); g.connect(pn); out = pn; const far = c.createPanner(); far.panningModel = 'equalpower'; far.distanceModel = 'inverse'; far.refDistance = pn.refDistance * 2.2; far.rolloffFactor = 0.9; this.#place(far, p, 0); g.connect(far).connect(send); pn.far = far; } // reverb falls off slower than the dry sound: distance you can hear
    else if (o.pan) { pn = c.createStereoPanner(); pn.pan.value = o.pan; g.connect(pn); out = pn; g.connect(send); } else g.connect(send);
    out.connect(bus); send.connect(this.revIn); src.start(t, loop && !o.sync ? Math.random() * buffer.duration * 0.9 : 0);
    const h = { name, loop, t, src, pos: o.pos, pn, p: p ? pn : null, occ: 0, vol: (v, d = 0.08) => { g.gain.cancelScheduledValues(c.currentTime); g.gain.setTargetAtTime(V * v, c.currentTime, Math.max(d / 3, 0.005)); }, rate: (v, d = 0.08) => src.playbackRate.setTargetAtTime(v, c.currentTime, Math.max(d / 3, 0.001)), occlude: (v) => { h.occ = v; lp.frequency.setTargetAtTime(20000 * (0.022 ** v), c.currentTime, 0.06); }, stop: (fade = 0.12) => { if (h.ended) return; h.ended = true; const n = c.currentTime; g.gain.cancelScheduledValues(n); g.gain.setTargetAtTime(0, n, Math.max(fade / 4, 0.004)); try { src.stop(n + fade + 0.05); } catch { /* already stopped */ } } };
    src.onended = () => { this.voices.delete(h); for (const n of [src, lp, g, pn, pn?.far, send]) n?.disconnect(); o.onEnd?.(); }; if (p && this.occluder) h.occlude(this.occluder(p)); this.voices.add(h); return h;
  }
  #place(pn, p, tc = 0.02) { const t = this.ctx.currentTime; if (!tc) { pn.positionX.value = p.x; pn.positionY.value = p.y; pn.positionZ.value = p.z; } else { pn.positionX.setTargetAtTime(p.x, t, tc); pn.positionY.setTargetAtTime(p.y, t, tc); pn.positionZ.setTargetAtTime(p.z, t, tc); } }
  /** Wordless speech for subtitles. opts: text or syllables, pitch (Hz), rate, seed, phone (default true), menace 0..1, scale (formant size: 1.15 child, 0.88 giant), pos, vol. Returns {duration, ready, stop()} */
  speak({ text = '', syllables, pitch = 120, rate = 5.2, seed = 1, phone = true, menace = 0, breath = 0.12, scale = 1, ...o } = {}) {
    this.init(); const n = clamp(syllables ?? Math.round(text.length / 3.1), 2, 60), params = { pitch, syllables: n, rate, phone, menace, breath, scale }, h = { duration: n / rate + 0.4, stop() { this.dead = true; } }; const e = this.#get(`v:${seed}:${JSON.stringify(params)}`, { kind: 'speech', params, seed }, 60);
    h.ready = e.p.then(() => { if (!e.buf || h.dead || this.ctx.state !== 'running') return; const v = this.#voice('speech', { vol: 0.7, wet: phone ? 0 : 0.25, ref: 3 }, e.buf, { jitter: 0, ...o }, false); h.stop = v.stop; }); this.scope?.add(h); return h;
  }
  // ---- recorded speech (public/voice, made by `npm run voices`)
  #loadVoices() { return (this.voiceP ||= fetch('/voice/index.json').then((r) => (r.ok ? r.json() : {})).catch(() => ({})).then((v) => (this.voiceIndex = v))); }
  #clip(who, key) { // decoded clips are big, so keep only the latest
    const id = `${who}/${key}`, had = this.clips.get(id); if (had) { this.clips.delete(id); this.clips.set(id, had); return had; }
    const p = fetch(`/voice/${id}.mp3`).then((r) => { if (!r.ok) throw new Error(`voice ${id}: ${r.status}`); return r.arrayBuffer(); }).then((b) => this.ctx.decodeAudioData(b)).catch(() => { this.clips.delete(id); return null; }); this.clips.set(id, p); if (this.clips.size > 48) this.clips.delete(this.clips.keys().next().value); return p;
  }
  #pieces(who, text) { const idx = this.voiceIndex?.[who]; if (!idx) return null; const out = sentences(text).map((s) => { const key = clipKey(s); return { key, s: idx[key] / 100, gap: gapAfter(s) }; }); return out.every((p) => p.s) ? out : null; }
  /** Seconds a recorded line lasts, or 0 when it has no recording. rate as in talk. */
  talkTime(who, text, rate = 1) { this.#loadVoices(); const p = this.#pieces(who, text); return p ? p.reduce((t, c, i) => t + c.s / rate + (i ? p[i - 1].gap : 0), 0) : 0; }
  /** Fetch lines ahead so they start at once. */
  async warmTalk(who, texts) { this.init(); await this.#loadVoices(); for (const t of texts) for (const p of this.#pieces(who, t) || []) this.#clip(who, p.key); }
  /**
   * Say a line with the speaker's recorded clips. Without a recording it murmurs instead (opts.murmur: speak() options), or stays silent if murmur is not given.
   * opts: phone (telephone tone), menace 0..1 (slower, deeper, broken up), rate, pos, vol. Returns {voiced, duration, stop(fade)}. One line at a time per channel (opts.channel, default 'talk').
   */
  talk(who, text, { phone = false, menace = 0, rate = 1, murmur = null, channel = 'talk', ...o } = {}) {
    this.init(); this.#loadVoices(); this.talking[channel]?.stop(0.08); const list = this.#pieces(who, text); if (!list) { const m = murmur && this.speak({ text, phone, menace, ...o, ...murmur }); const h = { voiced: false, duration: m?.duration || 0, stop: (f) => m?.stop(f) }; this.talking[channel] = h; return h; }
    const live = [], h = { voiced: true, who, text, duration: this.talkTime(who, text, rate), stop: (f = 0.12) => { h.dead = true; for (const v of live) v.stop(f); } }; this.talking[channel] = h; this.scope?.add(h);
    h.ready = Promise.all(list.map((p) => this.#clip(who, p.key))).then((bufs) => { if (h.dead || this.ctx.state !== 'running') return; if (bufs.some((b) => !b)) { if (murmur) this.speak({ text, phone, menace, ...o, ...murmur }); return; } let at = 0; bufs.forEach((b, i) => { live.push(this.#voice('talk', { vol: phone ? 0.85 : 0.95, wet: phone ? 0 : 0.22, ref: 4 }, b, { jitter: 0, ...o, rate, delay: at, insert: phone || menace > 0.3 ? (src) => this.#line(src, phone, menace) : null }, false)); at += b.duration / rate + list[i].gap; }); h.started = true; this.spoken++; });
    return h;
  }
  /** Telephone band, plus grit when something else is holding the receiver. */
  #line(src, phone, menace) {
    const c = this.ctx; let n = src; if (phone) { const hp = c.createBiquadFilter(), lp = c.createBiquadFilter(), mid = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 330; lp.type = 'lowpass'; lp.frequency.value = 3300; mid.type = 'peaking'; mid.frequency.value = 1700; mid.gain.value = 5; n = n.connect(hp).connect(mid).connect(lp); }
    if (menace > 0.3) { const k = 2 + menace * 14, ws = c.createWaveShaper(); ws.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * k) / Math.tanh(k) * (1 - menace * 0.35)); n = n.connect(ws); } return n;
  }
  // ---- space
  /** none room corridor manor hall chapel cave courtyard outdoor; crossfades. */
  reverb(preset, fade = 0.8) {
    this.init(); if (this.preset === preset) return; this.preset = preset; const c = this.ctx, t = c.currentTime, old = this.conv; if (old) { old.g.gain.setTargetAtTime(0, t, fade / 3); setTimeout(() => { this.revIn.disconnect(old.n); old.n.disconnect(); old.g.disconnect(); }, fade * 1500 + 200); this.conv = null; }
    const d = REVERBS[preset]; if (!d) return; if (!this.#ir.has(preset)) { const [L, R] = impulse(rng(preset.length * 77), d), b = c.createBuffer(2, L.length, SR); b.copyToChannel(L, 0); b.copyToChannel(R, 1); this.#ir.set(preset, b); }
    const n = c.createConvolver(); n.normalize = false; n.buffer = this.#ir.get(preset); const g = c.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(d.wet, t, fade / 3); this.revIn.connect(n).connect(g).connect(this.revOut); this.conv = { n, g };
  }
  /** Muffle the world: 0 clear .. 1 underwater. */
  lowpass(v, time = 0.3) { this.muffle?.frequency.setTargetAtTime(20000 * (0.018 ** clamp(v)), this.ctx.currentTime, time / 3); }
  /** Dip music for ms so a key sound reads. */
  duck(amount = 0.7, ms = 900) { if (!this.ctx) return; const g = this.duckNode.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(1 - amount, t, 0.04); g.setTargetAtTime(1, t + ms / 1000, 0.4); }
  setListener(cam) { if (!this.ctx) return; const e = cam.matrixWorld.elements, l = this.ctx.listener, t = this.ctx.currentTime; this.lx = e[12]; this.ly = e[13]; this.lz = e[14]; if (l.positionX) { const s = (p, v) => p.setTargetAtTime(v, t, 0.015); s(l.positionX, e[12]); s(l.positionY, e[13]); s(l.positionZ, e[14]); s(l.forwardX, -e[8]); s(l.forwardY, -e[9]); s(l.forwardZ, -e[10]); s(l.upX, e[4]); s(l.upY, e[5]); s(l.upZ, e[6]); } else { l.setPosition(e[12], e[13], e[14]); l.setOrientation(-e[8], -e[9], -e[10], e[4], e[5], e[6]); } }
  // ---- music
  /** Start a score by name (see scores.js) or a custom layer-set object; null stops. Crossfades. */
  music(set, { intensity, fade = 1.5 } = {}) {
    this.init(); const def = typeof set === 'string' ? SCORES[set] : set; if (set && !def) return console.warn('[audio] unknown score', set); if (def && this.score?.def === def) { if (intensity !== undefined) this.setIntensity(intensity); return; } const t = this.ctx.currentTime;
    if (this.score) { const o = this.score; o.out.gain.setTargetAtTime(0, t, fade / 3); o.dead = true; setTimeout(() => o.out.disconnect(), fade * 1000 + 4000); this.score = null; } if (!def) return; if (intensity !== undefined) this.intensity = intensity;
    const out = this.ctx.createGain(); out.gain.value = 0; out.gain.setTargetAtTime(1, t, fade / 3); out.connect(this.musicBus); const send = this.ctx.createGain(); send.gain.value = 0.35; out.connect(send).connect(this.revIn);
    const s = (this.score = { def, out, bar: 0, next: 0, r: rng(), layers: def.layers.map((l, i) => { const g = this.ctx.createGain(), p = this.ctx.createStereoPanner(); g.gain.value = 0; p.pan.value = l.pan ?? [0, -0.35, 0.35, -0.2, 0.25, 0, 0.15, -0.15][i % 8] * (INSTRUMENTS[l.inst].drum || l.oct < 0 ? 0.3 : 1); g.connect(p).connect(out); return { ...l, g, lvl: 0 }; }) });
    for (const l of def.layers) this.#warm(l.inst, def, l, 20 - (l.at[0] || 0) * 10); this.#levels(true); s.ready = true;
  }
  #warm(inst, def, l, pri) { const I = INSTRUMENTS[inst]; if (I.drum) for (let v = 0; v < I.v; v++) this.#inst(inst, 60 + v, pri); else { const lo = def.root + (l.oct || 0) + Math.min(...def.chords.flat()), hi = def.root + (l.oct || 0) + 14; for (const r of I.roots) if (r > lo - 7 && r < hi + 7) this.#inst(inst, r, pri); } }
  #inst(name, midi, pri = 30) { return this.#get(`i:${name}:${midi}`, { kind: 'inst', name, midi, seed: midi * 31 + name.length }, pri); }
  /** 0 calm .. 1 peak. Layers fade in and out by their thresholds; rises are quick, falls are slow. */
  setIntensity(v) { v = clamp(v); if (Math.abs(v - this.intensity) < 0.005) return; this.intensity = v; this.#levels(); }
  #levels(snap) { const s = this.score; if (!s) return; const t = this.ctx.currentTime, x = this.intensity; for (const l of s.layers) { const [a, b, c = 2, d = 3] = l.at; const v = x >= c ? 1 - clamp((x - c) / (d - c || 1)) : b <= a ? (x >= a ? 1 : 0) : clamp((x - a) / (b - a)); l.g.gain.setTargetAtTime(v * l.vol, t, snap ? 0.3 : v > l.lvl ? 0.35 : 1.6); l.lvl = v; } }
  #note(l, midi, t, dur, vel) {
    const I = INSTRUMENTS[l.inst]; let root = 60; if (I.drum) root = 60 + ((Math.random() * I.v) | 0); else root = I.roots.reduce((a, b) => (Math.abs(b - midi) < Math.abs(a - midi) ? b : a)); const e = this.#inst(l.inst, root); if (!e.buf) return; const c = this.ctx, src = c.createBufferSource(), g = c.createGain(); src.buffer = e.buf; src.playbackRate.value = I.drum ? 0.97 + Math.random() * 0.06 : 2 ** ((midi - root) / 12); const a = I.attack, rel = I.release, end = Math.min(t + dur, t + e.buf.duration / src.playbackRate.value - 0.05);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + Math.min(a, dur * 0.5)); g.gain.setValueAtTime(vel, Math.max(end, t + a)); g.gain.setTargetAtTime(0, Math.max(end, t + a), rel / 3); src.connect(g).connect(l.g); src.start(t); src.stop(Math.max(end, t + a) + rel * 1.6); src.onended = () => { src.disconnect(); g.disconnect(); };
  }
  #bar(s, t0) {
    const d = s.def, st = 60 / d.bpm / 4, barLen = st * 16, ch = d.chords[Math.floor(s.bar / d.bars) % d.chords.length], first = s.bar % d.bars === 0, r = s.r;
    for (const l of s.layers) {
      if (l.lvl <= 0.01 && l.type !== 'pad') continue; const base = d.root + (l.oct || 0), hum = () => (r() - 0.5) * 0.014;
      if (l.type === 'pad' && first) ch.forEach((n, i) => this.#note(l, base + n, t0 + i * 0.03, barLen * d.bars, 0.3 + r() * 0.06)); else if (l.type === 'drone' && first) for (let k = 0; k < d.bars * barLen; k += 3.6) this.#note(l, base, t0 + k, 3.9, 0.6);
      else if (l.type === 'swell' && r() < 0.6) this.#note(l, base + r.pick(ch), t0 + r() * barLen * 0.5, 3 + r() * 1.5, 0.4 + r() * 0.3); else if (l.type === 'cluster') for (const n of [0, 1, 6, 7]) this.#note(l, base + ch[0] + n, t0, barLen * 1.02, 0.25);
      else if (l.type === 'sparse') { let last = s.lastN ?? 2; for (let k = 0; k < 16; k += 2) if (r() < l.dens * (k % 8 ? 0.7 : 1.4)) { last = clamp(last + r.int(-2, 2), 0, d.scale.length * 2 - 1); const n = d.scale[last % d.scale.length] + 12 * Math.floor(last / d.scale.length); this.#note(l, base + n, t0 + k * st + hum() * 2, st * 7, 0.45 + r() * 0.35); } s.lastN = last; }
      else if (l.type === 'melody') { const every = l.every || 2; if (s.bar % every === 0) { const ph = r.pick(l.phrases); for (const [k, n, len] of ph) this.#note(l, base + ch[0] + n, t0 + k * st, len * st, 0.6); } }
      else if (l.pat) { const reps = l.double ? 2 : 1, sst = st / reps; for (let q = 0; q < reps; q++) for (let k = 0; k < 16; k++) { const c = l.pat[k]; if (c === '.' || c === undefined) continue; const t = t0 + (q * 16 + k) * sst + hum(), acc = k % 8 === 0 ? 1 : k % 4 === 0 ? 0.86 : 0.7; if (c === 'x' || c === 'X') this.#note(l, 60, t, 1, (c === 'X' ? 1 : 0.6) * (0.85 + r() * 0.2)); else this.#note(l, base + ch[+c % ch.length], t, sst * 2, acc * 0.7 * (0.85 + r() * 0.2)); } }
    }
    s.bar++;
  }
  /** Host only: each rendered frame. */
  update(camera) {
    if (!this.ctx || this.ctx.state !== 'running') return; this.setListener(camera); const now = this.ctx.currentTime, slow = (this.tick = (this.tick || 0) + 1) % 12 === 0;
    for (const v of this.voices) if (v.p && v.loop) { const p = posOf(v.pos); if (p) { this.#place(v.pn, p); if (v.pn.far) this.#place(v.pn.far, p); if (slow && this.occluder) { const o = this.occluder(p); if (Math.abs(o - v.occ) > 0.05) v.occlude(o); } } }
    const s = this.score; if (s) { if (!s.next || s.next < now - 0.5) s.next = now + 0.25; if (s.next < now + 0.7) { this.#bar(s, s.next); s.next += (60 / s.def.bpm) * 4; } }
  }
  /** RMS and peak of the final output, for tests. */
  meter() { const a = new Float32Array(2048); this.meterNode?.getFloatTimeDomainData(a); let m = 0, e = 0; for (const v of a) { m = Math.max(m, Math.abs(v)); e += v * v; } return { peak: m, rms: Math.sqrt(e / 2048), voices: this.voices.size, buffers: this.bufs.size, state: this.ctx?.state }; }
  /** Begin/end a realm: endScope stops every loop, voice and score it started. */
  beginScope() { this.scope = new Set(); this.occluder = null; }
  endScope() { if (!this.ctx) return; for (const h of this.scope || []) h.stop(0.2); for (const v of [...this.voices]) v.stop(0.2); this.scope = null; this.occluder = null; this.music(null, { fade: 0.6 }); this.lowpass(0); this.intensity = 0; }
  dispose() { this.endScope(); for (const w of this.workers || []) w.terminate(); this.ctx?.close(); this.ctx = null; this.bufs.clear(); }
}
export { SOUND_NAMES, SCORES };
