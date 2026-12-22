// Simulation clock: hitstop, slow motion and timers that respect pause and __pq.step().
import { clamp } from './util.js';
export class GameTime {
  now = 0;        // simulated seconds (stops while paused, slows in slowmo)
  real = 0;       // unscaled seconds the sim has been running
  frame = 0;
  alpha = 1;      // interpolation factor between fixed ticks
  #stop = 0; #slow = 1; #slowLeft = 0; #timers = [];
  get scale() { return this.#stop > 0 ? 0.03 : this.#slow; }
  /** Freeze the action for a few ms. Overlapping calls keep the longest. */
  hitstop(ms) { this.#stop = Math.max(this.#stop, Math.min(ms, 250) / 1000); }
  /** Run at `scale` for `ms` of real time, easing out over the last quarter. */
  slowmo(scale = 0.3, ms = 400) { this.target = scale; this.#slowLeft = ms / 1000; this.slowDur = ms / 1000; }
  /** Run fn once after sim seconds. Returns cancel(). Never use setTimeout in realms. */
  after(seconds, fn) { const t = { at: this.now + seconds, fn }; this.#timers.push(t); return () => { t.fn = null; }; }
  every(seconds, fn) { const t = { at: this.now + seconds, fn, every: seconds }; this.#timers.push(t); return () => { t.fn = null; }; }
  /** Promise version of after(). */
  wait(seconds) { return new Promise((r) => this.after(seconds, r)); }
  /** Host only: unscaled dt in, scaled dt out. */
  advance(dt) {
    this.real += dt; this.frame++;
    if (this.#slowLeft > 0) {
      this.#slowLeft -= dt;
      const k = clamp(this.#slowLeft / (this.slowDur * 0.25));
      this.#slow = this.#slowLeft > 0 ? 1 + (this.target - 1) * k : 1;
    } else this.#slow = 1;
    const s = dt * this.scale;
    if (this.#stop > 0) this.#stop -= dt;
    this.now += s;
    if (this.#timers.length) {
      const due = this.#timers.filter((t) => t.fn && t.at <= this.now);
      if (due.length) {
        for (const t of due) { const f = t.fn; if (!f) continue; if (t.every) t.at += t.every; else t.fn = null; f(); }
        this.#timers = this.#timers.filter((t) => t.fn);
      }
    }
    return s;
  }
  clearTimers() { this.#timers = []; this.#stop = 0; this.#slowLeft = 0; this.#slow = 1; }
}
