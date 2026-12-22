// Pooled billboards in two draw calls (additive + alpha), a zero-CPU ambient field, ribbons, shafts, fog cards and decals.
import * as THREE from 'three';
import { atmosphereUniforms, FOG_GLSL } from './atmosphere.js';
import { rng } from './util.js';
const TAU = Math.PI * 2, R = Math.random, rnd = (a) => (Array.isArray(a) ? a[0] + (a[1] - a[0]) * R() : a);
// tile ids in the 4x4 procedural atlas
export const TILE = { dot: 0, glow: 1, spark: 2, smoke: 3, smoke2: 4, flake: 5, ring: 6, star: 7, drop: 8, flame: 9, chip: 10, leaf: 11, ray: 12, splash: 13, rune: 14, flash: 15 };
let atlas = null;
function makeAtlas() { // white + alpha, drawn once and shared
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S * 4; const g = c.getContext('2d'), r = rng(7); const at = (i, fn) => { g.save(); g.beginPath(); g.rect((i % 4) * S, (i >> 2) * S, S, S); g.clip(); g.translate((i % 4) * S + S / 2, (i >> 2) * S + S / 2); fn(); g.restore(); };
  const rad = (x, y, R0, a, stops = [[0, 1], [1, 0]]) => { const q = g.createRadialGradient(x, y, 0, x, y, R0); for (const [p, v] of stops) q.addColorStop(p, `rgba(255,255,255,${v * a})`); g.fillStyle = q; g.fillRect(x - R0, y - R0, R0 * 2, R0 * 2); };
  at(0, () => rad(0, 0, 40, 1, [[0, 1], [0.35, 1], [1, 0]])); at(1, () => rad(0, 0, 62, 1, [[0, 1], [0.15, 0.55], [0.45, 0.14], [1, 0]]));
  at(2, () => { g.scale(1, 0.09); rad(0, 0, 60, 1, [[0, 1], [0.4, 0.8], [1, 0]]); });
  for (const t of [3, 4]) at(t, () => { for (let i = 0; i < 46; i++) { const a = r() * TAU, d = r() ** 0.7 * 34; rad(Math.cos(a) * d, Math.sin(a) * d, r.range(10, 26), r.range(0.06, 0.2)); } g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 16; i++) { const a = r() * TAU, d = r.range(18, 50); rad(Math.cos(a) * d, Math.sin(a) * d, r.range(6, 18), r.range(0.1, 0.35)); } g.globalCompositeOperation = 'source-over'; });
  const poly = (n, R0, j) => { g.beginPath(); for (let i = 0; i < n; i++) { const a = (i / n) * TAU, d = R0 * r.range(1 - j, 1); g.lineTo(Math.cos(a) * d, Math.sin(a) * d); } g.closePath(); g.fillStyle = '#fff'; g.fill(); };
  at(5, () => { g.scale(1, 0.62); poly(9, 44, 0.45); }); at(6, () => rad(0, 0, 62, 1, [[0, 0], [0.7, 0], [0.86, 1], [1, 0]])); at(7, () => { rad(0, 0, 26, 1); for (const s of [[1, 0.05], [0.05, 1]]) { g.save(); g.scale(...s); rad(0, 0, 62, 1); g.restore(); } });
  at(8, () => { g.scale(0.05, 1); rad(0, 0, 60, 1, [[0, 0.8], [0.6, 0.5], [1, 0]]); }); at(9, () => { for (let i = 0; i < 9; i++) { g.save(); g.scale(1 - i * 0.07, 1); rad(0, 22 - i * 9, 34 - i * 2.6, 0.32); g.restore(); } }); at(10, () => poly(5, 40, 0.35)); at(11, () => { g.beginPath(); g.moveTo(-48, 0); g.quadraticCurveTo(0, -30, 48, 0); g.quadraticCurveTo(0, 30, -48, 0); g.fillStyle = '#fff'; g.fill(); });
  at(12, () => { g.scale(0.16, 1); rad(0, 0, 60, 1); }); at(13, () => { for (let i = 0; i < 14; i++) { const a = -Math.PI * r.range(0.1, 0.9), d = r.range(14, 48); rad(Math.cos(a) * d, Math.sin(a) * d + 24, r.range(3, 8), 0.9); } }); at(14, () => { g.strokeStyle = '#fff'; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 44, 0, TAU); g.moveTo(-30, 26); g.lineTo(0, -36); g.lineTo(30, 26); g.closePath(); g.stroke(); rad(0, 0, 50, 0.25); });
  at(15, () => { rad(0, 0, 40, 1); for (let i = 0; i < 11; i++) { g.save(); g.rotate((i / 11) * TAU + r() * 0.4); g.scale(1, 0.05 + r() * 0.05); rad(0, 0, r.range(36, 62), 0.9); g.restore(); } });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; return t;
}
export const particleAtlas = () => (atlas ||= makeAtlas());

/**
 * Emitter presets. count = burst size, rate = per second for loops. Colours are HDR multipliers: values above 1 bloom.
 * size [start,end], alpha [start,peak,end], up = initial upward speed, spread = random speed, grav m/s2 (negative rises), drag 1/s, turb = swirl, stretch = seconds of motion streak
 */
export const PRESETS = {
  embers: { rate: 14, count: 10, life: [1.4, 3], size: [0.045, 0.01], color: [[4, 1.6, 0.35], [2.2, 0.35, 0.06]], up: 0.8, spread: 0.5, grav: -0.5, drag: 0.5, turb: 1.6, tile: 'dot', add: true, area: 0.4 },
  sparks: { count: 18, life: [0.18, 0.5], size: [0.035, 0.012], color: [[7, 4, 1.6], [3, 0.7, 0.1]], up: 1.5, spread: 5.5, dirSpeed: 4, grav: 12, drag: 1.6, tile: 'spark', add: true, stretch: 0.03 },
  parry: { count: 34, life: [0.2, 0.65], size: [0.05, 0.015], color: [[9, 8, 5], [4, 1.6, 0.4]], up: 1.5, spread: 8, dirSpeed: 2, grav: 9, drag: 2.4, tile: 'spark', add: true, stretch: 0.035, plus: [['flash', 1]] },
  flash: { count: 1, life: 0.11, size: [0.5, 1.5], color: [[6, 5, 3], [2, 1, 0.4]], tile: 'flash', add: true },
  ash: { count: 26, life: [0.7, 1.8], size: [0.07, 0.03], color: [[0.16, 0.14, 0.13], [0.07, 0.065, 0.06]], alpha: [1, 0.9, 0], up: 1.2, spread: 2.4, dirSpeed: 1.6, grav: 2.2, drag: 2.6, turb: 1.2, tile: 'flake', spin: 7, plus: [['puff', 4], ['cinders', 6]] },
  cinders: { count: 8, life: [0.5, 1.4], size: [0.04, 0.01], color: [[5, 1.6, 0.3], [2, 0.3, 0.05]], up: 1.6, spread: 2.2, dirSpeed: 1.2, grav: 1, drag: 1.6, turb: 1.5, tile: 'dot', add: true },
  puff: { count: 6, life: [0.5, 1.1], size: [0.25, 0.9], color: [[0.2, 0.18, 0.17], [0.1, 0.095, 0.09]], alpha: [0, 0.35, 0], up: 0.35, spread: 0.7, drag: 2.5, tile: 'smoke', spin: 0.8 },
  dust: { count: 7, life: [0.5, 1.2], size: [0.15, 0.7], color: [[0.42, 0.37, 0.3], [0.3, 0.27, 0.23]], alpha: [0, 0.28, 0], up: 0.4, spread: 1, drag: 3, tile: 'smoke2', spin: 0.6, area: 0.15 },
  smoke: { rate: 9, count: 8, life: [2, 4], size: [0.3, 1.8], color: [[0.09, 0.09, 0.1], [0.05, 0.05, 0.055]], alpha: [0, 0.4, 0], up: 0.9, spread: 0.25, grav: -0.15, drag: 0.4, turb: 0.4, tile: 'smoke', spin: 0.4, area: 0.15 },
  fire: { rate: 48, count: 16, life: [0.35, 0.85], size: [0.52, 0.1], color: [[3.4, 1.15, 0.2], [1.5, 0.16, 0.02]], alpha: [0, 0.55, 0], up: 1.25, spread: 0.18, grav: -1.4, drag: 0.6, turb: 0.5, tile: 'flame', add: true, area: 0.2, spin: 0.3, upright: true },
  chips: { count: 12, life: [0.5, 1], size: [0.05, 0.03], color: [[0.3, 0.28, 0.26], [0.2, 0.19, 0.18]], alpha: [1, 1, 0], up: 1.8, spread: 2.4, dirSpeed: 2.4, grav: 12, drag: 0.4, tile: 'chip', spin: 12 },
  splash: { count: 12, life: [0.25, 0.5], size: [0.05, 0.02], color: [[0.55, 0.65, 0.75], [0.4, 0.5, 0.6]], alpha: [0.9, 0.7, 0], up: 2.2, spread: 1.3, grav: 11, tile: 'dot', stretch: 0.02 },
  heal: { rate: 20, count: 26, life: [0.7, 1.4], size: [0.05, 0.02], color: [[1.8, 2.8, 1.3], [0.5, 1.4, 0.4]], up: 1.1, spread: 0.3, grav: -0.8, drag: 0.6, turb: 1, tile: 'dot', add: true, area: 0.45 },
  motes: { rate: 8, count: 12, life: [2, 4.5], size: [0.03, 0.02], color: [[1.8, 1.5, 0.9], [1, 0.8, 0.4]], alpha: [0, 0.8, 0], up: 0.15, spread: 0.12, turb: 0.35, tile: 'glow', add: true, area: 1 },
  pickup: { count: 20, life: [0.35, 0.8], size: [0.07, 0.01], color: [[4, 3.2, 1.4], [2, 1, 0.2]], up: 1.6, spread: 2, grav: -1, drag: 3, tile: 'star', add: true, plus: [['ring', 1]] },
  ring: { count: 1, life: 0.45, size: [0.2, 2.2], color: [[2.4, 2, 1.1], [0.5, 0.35, 0.1]], tile: 'ring', add: true },
  shock: { count: 1, life: 0.5, size: [0.6, 7], color: [[2.6, 1.6, 0.8], [0.3, 0.12, 0.04]], tile: 'ring', add: true, flat: true, plus: [['dust', 16], ['chips', 12]] },
  storm: { count: 14, life: [0.1, 0.3], size: [0.06, 0.02], color: [[3, 4.6, 9], [1, 1.6, 5]], up: 0.5, spread: 6, drag: 3, tile: 'spark', add: true, stretch: 0.05 },
  glint: { count: 1, life: 0.35, size: [0.1, 0.7], color: [[7, 6.4, 5], [2, 1.6, 1]], alpha: [0, 1, 0], tile: 'star', add: true, spin: 2 },
};
const VERT = /* glsl */`attribute vec4 iPos; attribute vec4 iCol; attribute vec4 iMisc; attribute vec3 iVel; varying vec2 vUv; varying vec4 vC; varying vec3 vFogWorld;
void main(){ vC = iCol; float tile = iMisc.y, mode = iMisc.z; vec2 q = position.xy; vec2 a = vec2(mod(tile, 4.0), floor(tile / 4.0)); vUv = (a + vec2(q.x, -q.y) + 0.5) / 4.0; vUv.y = 1.0 - vUv.y; float s = iPos.w; vec3 wp = iPos.xyz; float c = cos(iMisc.x), n = sin(iMisc.x); vec2 rq = vec2(c * q.x - n * q.y, n * q.x + c * q.y); vec4 mv;
  if (mode > 1.5) { wp += vec3(rq.x, 0.0, rq.y) * s; mv = viewMatrix * vec4(wp, 1.0); }
  else { mv = viewMatrix * vec4(wp, 1.0); vec3 vv = (viewMatrix * vec4(iVel, 0.0)).xyz * iMisc.w; float L = length(vv.xy); if (L > 1e-4) { vec2 d = vv.xy / L; mv.xy += d * q.x * (s + L) + vec2(-d.y, d.x) * q.y * s; } else mv.xy += rq * s; }
  vFogWorld = wp; float near = clamp(-mv.z * 1.6 - 0.25, 0.0, 1.0); vC.a *= near; gl_Position = projectionMatrix * mv; }`;
const FRAG = /* glsl */`uniform sampler2D tMap; uniform vec3 fogColor; uniform float fogDensity; uniform float uAdd; uniform vec3 uTint; varying vec2 vUv; varying vec4 vC; varying vec3 vFogWorld; ${FOG_GLSL}
void main(){ float a = texture2D(tMap, vUv).a * vC.a; if (a < 0.004) discard; vec4 f = pqFogAt(vFogWorld, fogColor, fogDensity); vec3 c = vC.rgb; if (uAdd > 0.5) c *= 1.0 - f.a; else c = mix(c * uTint, f.rgb, f.a); gl_FragColor = vec4(c, a); }`;
const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };

class Pool {
  n = 0;
  constructor(cap, add) {
    this.cap = cap; this.p = Array.from({ length: cap }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 0, life: 1 })); const g = (this.geo = quad()); const at = (n, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.a = { pos: at('iPos', 4), col: at('iCol', 4), misc: at('iMisc', 4), vel: at('iVel', 3) }; g.instanceCount = 0;
    this.u = { tMap: { value: particleAtlas() }, uAdd: { value: add ? 1 : 0 }, uTint: { value: new THREE.Color(1, 1, 1) }, fogColor: { value: new THREE.Color() }, fogDensity: { value: 0 }, ...atmosphereUniforms };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending })); this.mesh.frustumCulled = false; this.mesh.renderOrder = add ? 21 : 20; this.mesh.name = add ? 'particles.add' : 'particles.alpha';
  }
  spawn() { return this.p[this.n < this.cap ? this.n++ : (R() * this.cap) | 0]; }
  update(dt, time) {
    const { pos, col, misc, vel } = this.a; let i = 0;
    while (i < this.n) {
      const p = this.p[i]; p.t += dt; if (p.t >= p.life) { const l = --this.n; this.p[i] = this.p[l]; this.p[l] = p; continue; }
      const k = p.t / p.life, dr = Math.exp(-p.drag * dt); p.vx *= dr; p.vz *= dr; p.vy = p.vy * dr - p.grav * dt;
      if (p.turb) { const q = time * 1.7 + p.seed; p.vx += Math.sin(p.y * 2.1 + q) * p.turb * dt * 2; p.vz += Math.cos(p.x * 1.9 + q * 1.3) * p.turb * dt * 2; p.vy += Math.sin(p.z * 2.3 + q * 0.7) * p.turb * dt; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.spin * dt; const s = p.s0 + (p.s1 - p.s0) * (1 - (1 - k) * (1 - k)), a = k < 0.2 ? p.a0 + (p.a1 - p.a0) * k * 5 : p.a1 + (p.a2 - p.a1) * ((k - 0.2) / 0.8), c = p.c;
      pos.array.set([p.x, p.y, p.z, s * p.sj], i * 4); col.array.set([c[0][0] + (c[1][0] - c[0][0]) * k, c[0][1] + (c[1][1] - c[0][1]) * k, c[0][2] + (c[1][2] - c[0][2]) * k, a], i * 4); misc.array.set([p.rot, p.tile, p.flat ? 2 : 0, p.stretch], i * 4); vel.array.set([p.vx, p.vy, p.vz], i * 3); i++;
    }
    this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) for (const b of Object.values(this.a)) { b.clearUpdateRanges(); b.addUpdateRange(0, this.n * b.itemSize); b.needsUpdate = true; }
  }
  dispose() { this.geo.dispose(); this.mesh.material.dispose(); this.mesh.removeFromParent(); }
}
export class ParticleSystem {
  loops = new Set(); time = 0;
  constructor(ctx) { this.ctx = ctx; this.add = new Pool(1400, true); this.alpha = new Pool(700, false); ctx.scene.add(this.add.mesh, this.alpha.mesh); }
  /** Light level for smoke and ash (they are unlit): e.g. tint(0x8899aa) at night. */
  tint(color) { this.alpha.u.uTint.value.set(color); }
  /** One burst. opts: count, scale (size), power (speed), dir (Vector3 main direction), color [[r,g,b],[r,g,b]], area (m) and any preset key */
  burst(preset, pos, opts = {}) { const d = { ...(typeof preset === 'string' ? PRESETS[preset] : preset), ...opts }; if (!d.life) { console.warn('[fx] unknown preset', preset); return; } const n = Math.max(1, Math.round((opts.count ?? d.count ?? 8) * (d.count === 1 ? 1 : this.ctx.quality?.particles ?? 1))); for (let i = 0; i < n; i++) this.#one(d, pos); for (const [p, c] of d.plus || []) this.burst(p, pos, { count: c, scale: opts.scale, power: opts.power, dir: opts.dir }); }
  /** Continuous emitter. Returns {pos, rate, stop()}; move .pos freely. opts as burst plus rate. */
  loop(preset, pos, opts = {}) { const d = { ...(typeof preset === 'string' ? PRESETS[preset] : preset), ...opts }; const l = { d, pos: pos.clone(), rate: d.rate ?? 10, acc: R(), stop: () => this.loops.delete(l) }; this.loops.add(l); return l; }
  #one(d, pos) {
    const p = (d.add ? this.add : this.alpha).spawn(), sc = d.scale ?? 1, pw = d.power ?? 1, a = R() * TAU, z = R() * 2 - 1, r = Math.sqrt(1 - z * z), sp = (d.spread || 0) * (0.35 + 0.65 * R()) * pw, ar = d.area || 0, b = R() * TAU, br = Math.sqrt(R()) * ar;
    p.x = pos.x + Math.cos(b) * br; p.y = pos.y + (R() - 0.5) * ar * 0.6; p.z = pos.z + Math.sin(b) * br; const ds = (d.dirSpeed || 0) * (0.4 + 0.6 * R()) * pw, D = d.dir; p.vx = Math.cos(a) * r * sp + (D ? D.x * ds : 0); p.vy = z * sp + (d.up || 0) * (0.5 + 0.5 * R()) * pw + (D ? D.y * ds : 0); p.vz = Math.sin(a) * r * sp + (D ? D.z * ds : 0);
    p.t = 0; p.life = rnd(d.life); p.s0 = d.size[0] * sc; p.s1 = d.size[1] * sc; p.sj = d.count === 1 ? 1 : 0.7 + R() * 0.6; const al = d.alpha || [1, 1, 0]; p.a0 = al[0]; p.a1 = al[1]; p.a2 = al[2]; p.c = d.color; p.grav = d.grav || 0; p.drag = d.drag || 0; p.turb = d.turb || 0; p.seed = R() * 50; p.rot = d.upright ? (R() - 0.5) * 0.5 : R() * TAU; p.spin = (d.spin || 0) * (R() * 2 - 1); p.stretch = d.stretch || 0; p.flat = d.flat; p.tile = TILE[d.tile] ?? 0;
  }
  update(dt) { this.time += dt; const fog = this.ctx.scene.fog; for (const p of [this.add, this.alpha]) if (fog) { p.u.fogColor.value.copy(fog.color); p.u.fogDensity.value = fog.density || 0; } const q = this.ctx.quality?.particles ?? 1, cam = this.ctx.camera.position; for (const l of this.loops) { if (l.paused || cam.distanceToSquared(l.pos) > (l.d.range ?? 45) ** 2) continue; l.acc += l.rate * q * dt; while (l.acc >= 1) { l.acc--; this.#one(l.d, l.pos); } } this.add.update(dt, this.time); this.alpha.update(dt, this.time); }
  dispose() { this.loops.clear(); this.add.dispose(); this.alpha.dispose(); }
}

const AMBIENT = {
  dust: { count: 260, box: [14, 7, 14], size: 0.018, color: [0.9, 0.82, 0.66], alpha: 0.35, vel: [0.05, -0.03, 0.02], sway: 0.35, tile: 'glow', add: true },
  embers: { count: 220, box: [30, 14, 30], size: 0.045, color: [5, 1.6, 0.3], alpha: 0.9, vel: [0.6, 0.55, 0.2], sway: 0.9, tile: 'dot', add: true, flicker: 1 },
  ash: { count: 420, box: [30, 14, 30], size: 0.05, color: [0.34, 0.32, 0.31], alpha: 0.75, vel: [0.7, -0.5, 0.25], sway: 0.8, tile: 'flake', add: false },
  snow: { count: 500, box: [30, 16, 30], size: 0.045, color: [0.8, 0.86, 0.95], alpha: 0.8, vel: [0.6, -1.4, 0.2], sway: 0.6, tile: 'dot', add: false },
  rain: { count: 1600, box: [26, 16, 26], size: 0.016, color: [0.55, 0.65, 0.8], alpha: 0.32, vel: [2.2, -19, 0.6], sway: 0, tile: 'dot', add: false, streak: 0.034 },
  fireflies: { count: 60, box: [28, 5, 28], size: 0.07, color: [2.4, 3, 0.9], alpha: 0.9, vel: [0.1, 0.03, 0.08], sway: 1.4, tile: 'glow', add: true, flicker: 1 },
};
/** Particles that fill a box around the camera, animated in the vertex shader. opts override the kind's defaults (count, box, vel, color, alpha, size). */
export class AmbientField {
  constructor(ctx, kind, opts = {}) {
    const d = (this.d = { ...AMBIENT[kind], ...opts }); this.ctx = ctx; const n = Math.round(d.count * (ctx.quality?.particles ?? 1)), g = (this.geo = quad()), s = new Float32Array(n * 4); for (let i = 0; i < s.length; i++) s[i] = R(); g.setAttribute('iSeed', new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = n;
    this.u = { tMap: { value: particleAtlas() }, uCam: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(...d.box) }, uOff: { value: new THREE.Vector3() }, uVel: { value: new THREE.Vector3(...d.vel) }, uTime: { value: 0 }, uSize: { value: d.size }, uCol: { value: new THREE.Vector3(...d.color) }, uAlpha: { value: d.alpha }, uSway: { value: d.sway }, uFlick: { value: d.flicker || 0 }, uStreak: { value: d.streak || 0 }, uTile: { value: TILE[d.tile] } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, blending: d.add ? THREE.AdditiveBlending : THREE.NormalBlending, vertexShader: /* glsl */`attribute vec4 iSeed; uniform vec3 uCam, uBox, uOff, uVel; uniform float uTime, uSize, uSway, uFlick, uStreak, uTile; varying vec2 vUv; varying float vA;
      void main(){ vec3 p = iSeed.xyz * uBox + uOff; float t = uTime * (0.6 + iSeed.w * 0.8), h = iSeed.w * 6.283; p += vec3(sin(t + h), sin(t * 0.7 + h * 2.0) * 0.4, cos(t * 0.8 + h)) * uSway; p = mod(p - uCam + uBox * 0.5, uBox) - uBox * 0.5; vec3 e = abs(p) / (uBox * 0.5); vA = smoothstep(1.0, 0.7, max(e.x, max(e.y, e.z))); vec4 mv = viewMatrix * vec4(p + uCam, 1.0); float s = uSize * (0.5 + iSeed.w);
      if (uStreak > 0.0) { vec3 v = (viewMatrix * vec4(uVel, 0.0)).xyz * uStreak; float L = max(length(v.xy), 1e-4); vec2 d = v.xy / L; mv.xy += d * position.x * (L + s) + vec2(-d.y, d.x) * position.y * s; } else { float a = h + t * (iSeed.x - 0.5) * 4.0; float c = cos(a), n = sin(a); mv.xy += vec2(c * position.x - n * position.y, n * position.x + c * position.y) * s; }
      vA *= clamp(-mv.z * 0.9 - 0.3, 0.0, 1.0) * mix(1.0, 0.35 + 0.65 * sin(uTime * (2.0 + iSeed.y * 5.0) + h * 7.0), uFlick); vec2 q = position.xy; vUv = (vec2(mod(uTile, 4.0), floor(uTile / 4.0)) + vec2(q.x, -q.y) + 0.5) / 4.0; vUv.y = 1.0 - vUv.y; gl_Position = projectionMatrix * mv; }`, fragmentShader: 'uniform sampler2D tMap; uniform vec3 uCol; uniform float uAlpha; varying vec2 vUv; varying float vA; void main(){ float a = texture2D(tMap, vUv).a * vA * uAlpha; if (a < 0.003) discard; gl_FragColor = vec4(uCol, a); }' }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 22; this.mesh.name = 'ambient.' + kind; ctx.scene.add(this.mesh);
  }
  /** Live controls: field.wind(x,y,z), field.alpha(0..1) */
  wind(x, y, z) { this.u.uVel.value.set(x, y, z); return this; }
  alpha(v) { this.u.uAlpha.value = v; this.mesh.visible = v > 0.004; return this; }
  update(dt) { this.u.uTime.value += dt; const o = this.u.uOff.value.addScaledVector(this.u.uVel.value, dt), b = this.u.uBox.value; o.set(o.x % b.x, o.y % b.y, o.z % b.z); this.u.uCam.value.copy(this.ctx.camera.position); }
  dispose() { this.geo.dispose(); this.mesh.material.dispose(); this.mesh.removeFromParent(); }
}

/** Ribbon behind a blade. trail.start(), trail.stop(); update runs through ctx.fx. points: node + local hilt/tip. */
export class SwordTrail {
  constructor(ctx, node, { from = [0, 0.25, 0], to = [0, 1, 0], color = [1.6, 1.8, 2.2], length = 0.16, segments = 40 } = {}) {
    Object.assign(this, { ctx, node, length, N: segments, on: false, s: [] }); this.from = new THREE.Vector3(...from); this.to = new THREE.Vector3(...to); const g = (this.geo = new THREE.BufferGeometry()), n = segments * 2; this.p = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage); this.v = new THREE.BufferAttribute(new Float32Array(n * 2), 2).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', this.p); g.setAttribute('uv', this.v); const idx = []; for (let i = 0; i < segments - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(idx);
    this.u = { uCol: { value: new THREE.Vector3(...color) } }; this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec2 vUv; uniform vec3 uCol; float h(float x){ return fract(sin(x * 91.7) * 43758.5); } void main(){ float a = 1.0 - vUv.x; float s = floor(vUv.y * 18.0); float st = 0.65 + 0.35 * h(s); float e = smoothstep(0.0, 0.5, vUv.y) * (0.35 + 1.4 * pow(vUv.y, 7.0)); gl_FragColor = vec4(uCol * (0.6 + a), a * a * e * st * 0.6); }' })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 23; this.mesh.visible = false; ctx.scene.add(this.mesh);
  }
  color(r, g, b) { this.u.uCol.value.set(r, g, b); } start() { this.on = true; this.s = []; } stop() { this.on = false; }
  update(dt) {
    for (const s of this.s) s.t += dt; while (this.s.length && this.s.at(-1).t > this.length) this.s.pop();
    if (this.on && dt > 0) { this.node.updateWorldMatrix(true, false); this.s.unshift({ a: this.from.clone().applyMatrix4(this.node.matrixWorld), b: this.to.clone().applyMatrix4(this.node.matrixWorld), t: 0 }); }
    const S = this.s; this.mesh.visible = S.length > 1; if (S.length < 2) return; const A = new THREE.Vector3(), cr = (k, f, q) => { const p0 = S[Math.max(0, f - 1)][q], p1 = S[f][q], p2 = S[Math.min(S.length - 1, f + 1)][q], p3 = S[Math.min(S.length - 1, f + 2)][q], k2 = k * k, k3 = k2 * k; for (const c of 'xyz') A[c] = 0.5 * (2 * p1[c] + (p2[c] - p0[c]) * k + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * k2 + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * k3); return A; };
    for (let i = 0; i < this.N; i++) { const u = (i / (this.N - 1)) * (S.length - 1), f = Math.min(S.length - 2, u | 0), k = u - f, t = (S[f].t + (S[f + 1].t - S[f].t) * k) / this.length; for (const [j, q] of [[0, 'a'], [1, 'b']]) { const p = cr(k, f, q); this.p.setXYZ(i * 2 + j, p.x, p.y, p.z); this.v.setXY(i * 2 + j, Math.min(1, t), j); } } this.p.needsUpdate = this.v.needsUpdate = true;
  }
  dispose() { this.geo.dispose(); this.mesh.material.dispose(); this.mesh.removeFromParent(); }
}
const NOISE = 'float h(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); } float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y), mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }';
/** Soft light beam from `from` towards `to` (Vector3s). r0/r1 = radius at each end. Returns Mesh with .u uniforms (uI intensity). */
export function lightShaft(ctx, { from, to, r0 = 0.3, r1 = 1.2, color = 0xffe0b0, intensity = 0.25 }) {
  const len = from.distanceTo(to), g = new THREE.CylinderGeometry(r0, r1, len, 28, 1, true); g.translate(0, -len / 2, 0); const u = { uCol: { value: new THREE.Color(color) }, uI: { value: intensity }, uTime: ctx.fx.timeU, uLen: { value: len } };
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying vec3 vN, vV, vW; varying float vT; uniform float uLen; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -mv.xyz; vT = -position.y / uLen; vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * mv; }', fragmentShader: `varying vec3 vN, vV, vW; varying float vT; uniform vec3 uCol; uniform float uI, uTime; ${NOISE} void main(){ float f = abs(dot(normalize(vN), normalize(vV))); f = pow(f, 2.6); float e = smoothstep(0.0, 0.08, vT) * pow(1.0 - vT, 1.3); float d = 0.55 + 0.9 * n3(vW * 1.3 + vec3(0.0, uTime * 0.12, uTime * 0.05)) * n3(vW * 3.1 - uTime * 0.1); float nr = clamp(length(vV) * 0.5 - 0.2, 0.0, 1.0); gl_FragColor = vec4(uCol * uI * f * e * d * nr, 1.0); }` }));
  m.position.copy(from); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), to.clone().sub(from).normalize()); m.renderOrder = 19; m.u = u; m.name = 'shaft'; ctx.scene.add(m); return m;
}
/** Drifting fog sheets in a box: {center:[x,y,z], size:[w,h,d], count, color, alpha}. One draw call. Returns Mesh with .u.uA */
export function fogCards(ctx, { center = [0, 0.6, 0], size = [20, 1, 20], count = 24, color = 0x8a94a0, alpha = 0.22, scale = 6, speed = 0.15 } = {}) {
  const g = quad(), s = new Float32Array(count * 4); for (let i = 0; i < count; i++) s.set([(R() - 0.5) * size[0], (R() - 0.5) * size[1], (R() - 0.5) * size[2], R()], i * 4); g.setAttribute('iS', new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = count; const u = { tMap: { value: particleAtlas() }, uCol: { value: new THREE.Color(color) }, uA: { value: alpha }, uTime: ctx.fx.timeU, uC: { value: new THREE.Vector3(...center) }, uScale: { value: scale }, uSpeed: { value: speed }, uW: { value: size[0] } };
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, vertexShader: 'attribute vec4 iS; uniform vec3 uC; uniform float uTime, uScale, uSpeed, uW; varying vec2 vUv; varying float vA; void main(){ vec3 p = iS.xyz; p.x = mod(p.x + uTime * uSpeed * (0.5 + iS.w) + uW * 0.5, uW) - uW * 0.5; float e = 1.0 - pow(abs(p.x) / (uW * 0.5), 4.0); vec4 mv = viewMatrix * vec4(p + uC, 1.0); float a = iS.w * 6.283 + uTime * 0.04 * (iS.w - 0.5); float c = cos(a), n = sin(a); vec2 q = position.xy; q = vec2(c * q.x - n * q.y, n * q.x + c * q.y) * uScale * (0.6 + iS.w * 0.8); q.y *= 0.45; mv.xy += q; vA = e * smoothstep(0.6, 4.5, -mv.z); vec2 k = position.xy + 0.5; float t = 3.0 + step(0.5, iS.w); vUv = (vec2(mod(t, 4.0), floor(t / 4.0)) + vec2(k.x, 1.0 - k.y)) / 4.0; vUv.y = 1.0 - vUv.y; gl_Position = projectionMatrix * mv; }', fragmentShader: 'uniform sampler2D tMap; uniform vec3 uCol; uniform float uA; varying vec2 vUv; varying float vA; void main(){ gl_FragColor = vec4(uCol, texture2D(tMap, vUv).a * vA * uA); }' })); m.frustumCulled = false; m.renderOrder = 18; m.u = u; m.name = 'fogcards'; ctx.scene.add(m); return m;
}
/** Ring buffer of flat marks. kinds: scorch, ash, crack, dust */
export class Decals {
  i = 0;
  constructor(ctx, cap = 48) {
    const S = 128, c = document.createElement('canvas'); c.width = S * 4; c.height = S; const g = c.getContext('2d'), r = rng(3); const blob = (o, n, sp, sz, a) => { for (let i = 0; i < n; i++) { const t = r() * TAU, d = r() ** 0.6 * sp, x = o + 64 + Math.cos(t) * d, y = 64 + Math.sin(t) * d, z = r.range(...sz), q = g.createRadialGradient(x, y, 0, x, y, z); q.addColorStop(0, `rgba(255,255,255,${a})`); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(x - z, y - z, z * 2, z * 2); } };
    blob(0, 60, 34, [8, 26], 0.2); blob(128, 130, 48, [2, 9], 0.5); g.strokeStyle = '#fff'; for (let i = 0; i < 9; i++) { let a = (i / 9) * TAU + r() * 0.4, x = 320, y = 64; g.lineWidth = 3.4; for (let k = 0; k < 6; k++) { g.beginPath(); g.moveTo(x, y); a += (r() - 0.5) * 0.9; x += Math.cos(a) * 9; y += Math.sin(a) * 9; g.lineTo(x, y); g.globalAlpha = 0.95 - k * 0.12; g.lineWidth *= 0.75; g.stroke(); } } g.globalAlpha = 1; blob(384, 40, 36, [10, 24], 0.1);
    this.tex = new THREE.CanvasTexture(c); const geo = new THREE.PlaneGeometry(1, 1); this.tile = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1); geo.setAttribute('iTile', this.tile); this.cap = cap;
    const m = new THREE.MeshStandardMaterial({ alphaMap: null, map: this.tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, roughness: 0.95 }); m.onBeforeCompile = (s) => { Object.assign(s.uniforms, atmosphereUniforms); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float iTile;').replace('#include <uv_vertex>', '#include <uv_vertex>\n vMapUv.x = (vMapUv.x + iTile) * 0.25;'); s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.a *= texture2D(map, vMapUv).a;'); };
    this.mesh = new THREE.InstancedMesh(geo, m, cap); this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.renderOrder = 5; this.mesh.name = 'decals'; ctx.scene.add(this.mesh); this.mesh.setColorAt(0, new THREE.Color(1, 1, 1));
  }
  add(kind, pos, normal, size = 1, color = null) { const i = this.i++ % this.cap, q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal), s = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), R() * TAU); this.mesh.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3().copy(pos).addScaledVector(normal, 0.012), q.multiply(s), new THREE.Vector3(size, size, 1))); this.mesh.setColorAt(i, new THREE.Color(color ?? { scorch: 0x0c0a09, ash: 0x2c2926, crack: 0x080706, dust: 0x6b6256 }[kind] ?? 0x111111)); this.tile.setX(i, { scorch: 0, ash: 1, crack: 2, dust: 3 }[kind] ?? 0); this.tile.needsUpdate = true; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true; this.mesh.count = Math.min(this.i, this.cap); }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.tex.dispose(); this.mesh.dispose(); this.mesh.removeFromParent(); }
}
export const disposeAtlas = () => { atlas?.dispose(); atlas = null; };
