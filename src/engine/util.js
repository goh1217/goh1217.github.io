// Small shared helpers. No DOM access, so everything here also runs in node tests.
export const TAU = Math.PI * 2;
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const remap = (v, a, b, c, d) => c + (d - c) * clamp((v - a) / (b - a));
export const smoothstep = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Frame-rate independent exponential approach. lambda ~ 1/seconds (higher = snappier). */
export const damp = (a, b, lambda, dt) => a + (b - a) * (1 - Math.exp(-lambda * dt));
export const wrapAngle = (a) => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };
export const dampAngle = (a, b, lambda, dt) => a + wrapAngle(b - a) * (1 - Math.exp(-lambda * dt));
/** Move a towards b by at most maxStep. */
export const approach = (a, b, maxStep) => (Math.abs(b - a) <= maxStep ? b : a + Math.sign(b - a) * maxStep);
export const approachAngle = (a, b, maxStep) => a + clamp(wrapAngle(b - a), -maxStep, maxStep);
/** Seeded random. r() 0..1, r.range(a,b), r.int(a,b) inclusive, r.pick(arr), r.shuffle(arr) -> new array */
export function rng(seed = (Math.random() * 2 ** 32) >>> 0) {
  let s = seed >>> 0;
  const r = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.seed = seed;
  r.range = (a, b) => a + (b - a) * r();
  r.int = (a, b) => a + Math.floor(r() * (b - a + 1));
  r.pick = (arr) => arr[Math.floor(r() * arr.length)];
  r.shuffle = (arr) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  return r;
}
/** Cheap smooth 1D noise in -1..1, used by shake and flicker. */
export function noise1(x, seed = 0) {
  const h = (n) => { const s = Math.sin((n + seed * 57.31) * 127.1) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  return lerp(h(i), h(i + 1), u);
}
export class Emitter {
  #m = new Map();
  on(type, fn) { if (!this.#m.has(type)) this.#m.set(type, new Set()); this.#m.get(type).add(fn); return () => this.#m.get(type)?.delete(fn); }
  emit(type, payload) { for (const fn of [...(this.#m.get(type) || [])]) fn(payload); }
  clear() { this.#m.clear(); }
}
/** Dispose geometries, materials, textures and skeletons below `root`. */
export function disposeTree(root) {
  const seen = new Set();
  const kill = (x) => { if (x && !seen.has(x)) { seen.add(x); x.dispose?.(); } };
  root.traverse((o) => {
    kill(o.geometry); kill(o.skeleton); if (o.isLight) kill(o.shadow); if (o.isInstancedMesh || o.isBatchedMesh) kill(o);
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!m) continue;
      for (const k in m) if (m[k]?.isTexture) kill(m[k]);
      if (m.uniforms) for (const u of Object.values(m.uniforms)) if (u?.value?.isTexture) kill(u.value);
      kill(m);
    }
  });
}
