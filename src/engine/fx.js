// ctx.fx: screen feel (shake, flash, vignette...), particles, trails, decals and pooled lights behind one object.
import * as THREE from 'three';
import { damp, clamp } from './util.js';
import { CameraShake } from './camera.js';
import { ParticleSystem, AmbientField, SwordTrail, Decals, lightShaft, fogCards } from './particles.js';

export class FX {
  timeU = { value: 0 }; items = new Set(); shaker = new CameraShake(); #flash = null; #pulse = { v: 0, a: 0 }; #base = { v: 0, a: 0 }; #lights = [];
  constructor(ctx, pipeline, { lights = 3 } = {}) {
    this.ctx = ctx; this.pipe = pipeline; this.sys = new ParticleSystem(ctx); this.decals = new Decals(ctx);
    // Lights are created up front: adding one later would recompile every material mid-fight.
    for (let i = 0; i < lights; i++) { const l = new THREE.PointLight(0xffffff, 0, 9, 1.8); l.name = 'fx.light'; ctx.scene.add(l); this.#lights.push({ l, t: 1, d: 1, i: 0 }); }
  }
  /** 0.15 light hit, 0.35 heavy, 0.7 boss slam */
  shake(a) { this.shaker.add(a); }
  /** Directional camera kick, 1 = solid hit. */
  shove(x, y) { this.shaker.shove(x, y); }
  /** Full-screen flash. alpha is peak strength. */
  flash(color = 0xffffff, ms = 120, alpha = 0.35) { this.#flash = { t: 0, d: ms / 1000, a: this.ctx.settings?.reducedMotion ? alpha * 0.4 : alpha }; this.pipe.dyn.flash.set(color); }
  /** Persistent extra vignette 0..1 (low health, being hunted). color optional. */
  vignette(v, color) { this.#base.v = v; if (color !== undefined) this.pipe.dyn.vignetteCol.set(color); }
  /** One-shot vignette pulse that decays. */
  pulse(v = 0.5) { this.#pulse.v = Math.max(this.#pulse.v, v); }
  aberration(v) { this.#base.a = v; }
  /** One-shot chromatic hit, 0.01 is strong. */
  aberrate(v = 0.006) { this.#pulse.a = Math.max(this.#pulse.a, v); }
  grain(v) { this.pipe.grade.grain = v; }
  /** Merge look settings (see DEFAULT_GRADE). ms > 0 eases there. */
  grade(g, ms = 0) { this.gradeStop?.(); if (!ms) return void Object.assign(this.pipe.grade, g); const from = structuredClone(this.pipe.grade); let t = 0; const it = { update: (dt) => { t = Math.min(1, t + dt / (ms / 1000)); const k = t * t * (3 - 2 * t); for (const [n, v] of Object.entries(g)) this.pipe.grade[n] = typeof v === 'number' ? from[n] + (v - from[n]) * k : Array.isArray(v) ? v.map((x, i) => from[n][i] + (x - from[n][i]) * k) : v; if (t >= 1) this.items.delete(it); } }; this.items.add(it); this.gradeStop = () => this.items.delete(it); }
  /** Burst by preset name. opts: count, scale, power, dir, color */
  particles(preset, pos, opts) { this.sys.burst(preset, pos, opts); }
  /** Continuous emitter; returns {pos, rate, paused, stop()} */
  emitter(preset, pos, opts) { return this.sys.loop(preset, pos, opts); }
  /** 'dust'|'embers'|'ash'|'snow'|'rain'|'fireflies' around the camera; returns AmbientField */
  ambient(kind, opts) { return this.track(new AmbientField(this.ctx, kind, opts)); }
  trail(node, opts) { return this.track(new SwordTrail(this.ctx, node, opts)); }
  shaft(opts) { return lightShaft(this.ctx, opts); }
  fog(opts) { return fogCards(this.ctx, opts); }
  decal(kind, pos, normal = new THREE.Vector3(0, 1, 0), size = 1, color) { this.decals.add(kind, pos, normal, size, color); }
  /** Short pooled light flash (sparks, magic, lightning). */
  light(pos, color = 0xffc070, intensity = 20, ms = 160, distance = 9) { const s = this.#lights.reduce((a, b) => (b.t / b.d > a.t / a.d ? b : a), this.#lights[0]); if (!s) return; s.l.position.copy(pos); s.l.color.set(color); s.l.distance = distance; s.i = intensity; s.t = 0; s.d = ms / 1000; }
  /** Everything a landed blow needs. kind: flesh|armor|stone|parry|block; dir = blow direction */
  impact(kind, pos, dir, power = 1) {
    const { audio } = this.ctx; const n = dir ? dir.clone().negate() : null;
    if (kind === 'parry') { this.particles('parry', pos, { dir: n }); this.light(pos, 0xffd9a0, 40, 200); this.shake(0.3); this.flash(0xfff2d8, 90, 0.16); audio?.play('parry', { pos }); this.ctx.input?.rumble(0.9, 0.9, 180); }
    else if (kind === 'block') { this.particles('sparks', pos, { dir: n, count: 10 }); this.light(pos, 0xffb060, 14, 100); this.shake(0.18 * power); audio?.play('block', { pos }); this.ctx.input?.rumble(0.4, 0.5, 100); }
    else if (kind === 'stone') { this.particles('sparks', pos, { dir: n, count: 8 }); this.particles('chips', pos, { dir: n, count: 5 }); this.shake(0.08); audio?.play('hit_stone', { pos, vol: 0.7 }); }
    else { this.particles('ash', pos, { dir, count: Math.round(14 * power), power: 0.7 + power * 0.4 }); if (kind === 'armor') { this.particles('sparks', pos, { dir: n, count: Math.round(10 * power) }); this.light(pos, 0xffb060, 12, 90); } this.shake(0.12 * power); audio?.play(kind === 'armor' ? 'hit_armor' : 'hit_flesh', { pos, vol: Math.min(1, 0.7 + power * 0.2) }); this.ctx.input?.rumble(0.35 * power, 0.4, 90); }
  }
  track(x) { this.items.add(x); const d = x.dispose?.bind(x); x.dispose = () => { this.items.delete(x); d?.(); }; return x; }
  /** dt scaled, rdt real: screen effects keep moving during hitstop. */
  update(dt, rdt) {
    this.timeU.value += dt; this.sys.update(dt); for (const i of this.items) i.update?.(dt); this.shaker.update(rdt); const D = this.pipe.dyn;
    if (this.#flash) { const f = this.#flash; f.t += rdt; const k = f.t / f.d; D.flashA = k >= 1 ? 0 : f.a * (1 - k) ** 2; if (k >= 1) this.#flash = null; }
    this.#pulse.v = damp(this.#pulse.v, 0, 4, rdt); this.#pulse.a = damp(this.#pulse.a, 0, 9, rdt); D.vignette = damp(D.vignette, this.#base.v, 6, rdt); D.aberration = this.#base.a + this.#pulse.a; if (this.#pulse.v > 0.004) D.vignette = Math.max(D.vignette, clamp(this.#base.v + this.#pulse.v));
    for (const s of this.#lights) { s.t = Math.min(s.t + dt, s.d); s.l.intensity = s.i * (1 - s.t / s.d) ** 2; }
  }
  dispose() { for (const i of [...this.items]) i.dispose?.(); this.items.clear(); this.sys.dispose(); this.decals.dispose(); for (const s of this.#lights) { s.l.removeFromParent(); s.l.dispose(); } }
}
