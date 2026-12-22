// Offline synthesis toolkit. Pure functions on Float32Array so it runs in a worker, the page or node.
export const SR = 44100;
const TAU = Math.PI * 2;
export const buf = (sec) => new Float32Array(Math.max(1, Math.round(sec * SR)));
export const db = (d) => 10 ** (d / 20);
export const mtof = (m) => 440 * 2 ** ((m - 69) / 12);
/** Attack/decay envelope: linear attack a, exponential decay with time constant d */
export const ad = (a, d) => (t) => (t < a ? t / a : Math.exp(-(t - a) / d));
/** Bell-shaped envelope over len seconds, peak at p (0..1) */
export const swell = (len, p = 0.5, k = 2) => (t) => { const x = t / len; return x <= 0 || x >= 1 ? 0 : (x < p ? x / p : (1 - x) / (1 - p)) ** k; };
export function noise(n, r, color = 'white') {
  const o = new Float32Array(n); let b0 = 0, b1 = 0, b2 = 0, br = 0;
  for (let i = 0; i < n; i++) { const w = r() * 2 - 1; if (color === 'white') o[i] = w; else if (color === 'pink') { b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; o[i] = (b0 + b1 + b2 + w * 0.1848) * 0.25; } else { br = (br + 0.02 * w) / 1.02; o[i] = br * 3.5; } }
  return o;
}
/** RBJ biquad in place. f may be a number or t => Hz. type: lp hp bp peak notch. */
export function filt(x, type, f, q = 0.707, gain = 0) {
  let b0, b1, b2, a1, a2, x1 = 0, x2 = 0, y1 = 0, y2 = 0; const dyn = typeof f === 'function';
  const set = (hz) => { const w = TAU * Math.min(Math.max(hz, 10), SR * 0.47) / SR, c = Math.cos(w), al = Math.sin(w) / (2 * q); let a0; if (type === 'lp') { b1 = 1 - c; b0 = b2 = b1 / 2; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; } else if (type === 'hp') { b1 = -(1 + c); b0 = b2 = -b1 / 2; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; } else if (type === 'bp') { b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; } else if (type === 'notch') { b0 = b2 = 1; b1 = -2 * c; a0 = 1 + al; a1 = b1; a2 = 1 - al; } else { const A = 10 ** (gain / 40); b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a1 = b1; a2 = 1 - al / A; } b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0; };
  set(dyn ? f(0) : f);
  for (let i = 0; i < x.length; i++) { if (dyn && !(i & 31)) set(f(i / SR)); const v = x[i], y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; x[i] = y; }
  return x;
}
export function shape(x, env, g = 1) { for (let i = 0; i < x.length; i++) x[i] *= env(i / SR) * g; return x; }
export function mix(out, x, t = 0, g = 1) { const o = Math.round(t * SR), n = Math.min(x.length, out.length - o); for (let i = Math.max(0, -o); i < n; i++) out[o + i] += x[i] * g; return out; }
/** Filtered noise burst straight into out. */
export function hiss(out, r, { t = 0, len = 0.1, type = 'bp', f = 1000, q = 1, env, g = 1, color = 'white' }) { const x = noise(Math.round(len * SR), r, color); filt(x, type, f, q); shape(x, env || ad(0.002, len / 4)); return mix(out, x, t, g); }
/** Decaying resonant modes struck at t: modes = [[hz, decaySeconds, gain], ...] */
export function modal(out, t, modes, g = 1, soft = 0.0004) {
  const o = Math.round(t * SR);
  for (const [f, d, a] of modes) { if (f > SR * 0.45) continue; const n = Math.min(out.length - o, Math.round(d * 7 * SR)), w = (TAU * f) / SR, R = Math.exp(-1 / (d * SR)), c = 2 * R * Math.cos(w), R2 = R * R; let y1 = 0, y2 = -a * g * Math.sin(w) / R; const at = Math.max(1, soft * SR); for (let i = 0; i < n; i++) { const y = c * y1 - R2 * y2; y2 = y1; y1 = y; out[o + i] += i < at ? y * (i / at) : y; } }
  return out;
}
/** Pitch-dropping thump. */
export function thump(out, t, f0, f1, d, g = 1, sweep = 0.03) { const o = Math.round(t * SR), n = Math.min(out.length - o, Math.round(d * 7 * SR)); let p = 0; for (let i = 0; i < n; i++) { const s = i / SR; p += (TAU * (f1 + (f0 - f1) * Math.exp(-s / sweep))) / SR; out[o + i] += Math.sin(p) * Math.exp(-s / d) * Math.min(1, s / 0.0012) * g; } return out; }
/** Many tiny filtered clicks: gravel, leaves, crackle. env shapes density and level. */
export function grains(out, r, { t = 0, len = 0.15, n = 30, f = [1500, 6000], d = [0.001, 0.005], q = 1.5, g = 0.4, env = () => 1 }) { for (let i = 0; i < n; i++) { const p = r() * len, e = env(p); if (e <= 0) continue; const l = d[0] + (d[1] - d[0]) * r(); hiss(out, r, { t: t + p, len: l * 5, f: f[0] * (f[1] / f[0]) ** r(), q, env: ad(0.0003, l), g: g * e * (0.3 + 0.7 * r()) }); } return out; }
/** Band-limited tone from partial amplitudes; f may be t => Hz. */
export function tone(out, { t = 0, len = 1, f = 220, partials = [1], env = () => 1, g = 1, phase = 0 }) { const o = Math.round(t * SR), n = Math.min(out.length - o, Math.round(len * SR)), dyn = typeof f === 'function'; let p = phase; for (let i = 0; i < n; i++) { const s = i / SR; p += (dyn ? f(s) : f) / SR; const e = env(s); if (e < 1e-5 && s > 0.05) continue; let y = 0; for (let k = 0; k < partials.length; k++) if (partials[k]) y += partials[k] * Math.sin(TAU * p * (k + 1)); out[o + i] += y * e * g; } return out; }
export const saw = (n, tilt = 1) => Array.from({ length: n }, (_, k) => 1 / (k + 1) ** tilt);
export function drive(x, k = 2) { const n = Math.tanh(k); for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * k) / n; return x; }
/** Cheap diffuse tail baked into a one-shot (stings, bells). */
export function verb(x, r, { mix: m = 0.35, time = 1.6, damp = 0.35 } = {}) { const n = x.length, wet = new Float32Array(n); for (const ms of [29.7, 37.1, 41.1, 43.7, 53.3, 61.9]) { const D = Math.round((ms + r() * 2) * SR / 1000), fb = 10 ** ((-3 * ms) / 1000 / time), b = new Float32Array(D); let j = 0, lp = 0; for (let i = 0; i < n; i++) { const y = b[j]; lp = y * (1 - damp) + lp * damp; b[j] = x[i] + lp * fb; wet[i] += y; j = (j + 1) % D; } } for (const ms of [5, 1.7, 9.1]) { const D = Math.round(ms * SR / 1000), b = new Float32Array(D); let j = 0; for (let i = 0; i < n; i++) { const v = b[j], y = -0.6 * wet[i] + v; b[j] = wet[i] + 0.6 * y; wet[i] = y; j = (j + 1) % D; } } for (let i = 0; i < n; i++) x[i] = x[i] * (1 - m * 0.4) + wet[i] * m * 0.22; return x; }
export function finish(x, { peak = 0.9, fadeIn = 0.001, fadeOut = 0.012, hp = 25 } = {}) { if (hp) filt(x, 'hp', hp, 0.6); let m = 0; for (const v of x) m = Math.max(m, Math.abs(v)); const g = m > 1e-9 ? peak / m : 0, a = fadeIn * SR, b = fadeOut * SR, n = x.length; for (let i = 0; i < n; i++) x[i] *= g * Math.min(1, i / a) * Math.min(1, (n - 1 - i) / b); return x; }
/** Seamless loop: overlaps the tail onto the head with equal power. Result is shorter by fade seconds. */
export function loopify(x, fade = 0.5, peak = 0.8) { const f = Math.round(fade * SR), n = x.length - f, o = x.slice(0, n); for (let i = 0; i < f; i++) { const k = i / f; o[i] = x[i] * Math.sin(k * Math.PI / 2) + x[n + i] * Math.cos(k * Math.PI / 2); } let m = 0; for (const v of o) m = Math.max(m, Math.abs(v)); for (let i = 0; i < n; i++) o[i] *= peak / (m || 1); return o; }
/** Stereo impulse response [L, R]. */
export function impulse(r, { time = 1.8, bright = 6000, dark = 900, pre = 0.008, early = 8, size = 0.03, density = 1 }) { return [0, 1].map(() => { const n = Math.round((time + pre) * SR), o = new Float32Array(n), p = Math.round(pre * SR); let lp = 0, lp2 = 0; for (let i = p; i < n; i++) { const t = (i - p) / SR, k = Math.exp(-TAU * (dark + (bright - dark) * Math.exp(-t * 5 / time)) / SR); const w = density >= 1 || r() < density + t * 0.5 ? r() * 2 - 1 : 0; lp = w * (1 - k) + lp * k; lp2 = lp * (1 - k) + lp2 * k; o[i] = lp2 * Math.exp((-6.9 * t) / time) * Math.min(1, t / size + 0.15); } for (let e = 0; e < early; e++) { const at = p + Math.round((0.002 + r() * size * 1.6) * SR); if (at < n) o[at] += (r() < 0.5 ? -1 : 1) * 0.5 * (1 - e / early); } let s = 0; for (const v of o) s += v * v; const g = 0.9 / Math.sqrt(s || 1); for (let i = 0; i < n; i++) o[i] *= g; return o; }); }
