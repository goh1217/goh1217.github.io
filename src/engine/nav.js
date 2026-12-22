// Multi-floor navigation grid built by probing the collision world, A* and string pulling.
import * as THREE from 'three';
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
export class NavGrid {
  /** bounds {minX,maxX,minZ,maxZ,minY,maxY}. All floors between minY and maxY are found, so stairs and storeys work. */
  static fromWorld(world, { bounds, cell = 0.4, radius = 0.32, height = 1.7, maxStep = 0.34, slope = 48, maxFloors = 5 } = {}) {
    const g = new NavGrid(); const b = bounds; Object.assign(g, { cell, radius, maxStep, x0: b.minX, z0: b.minZ, nx: Math.ceil((b.maxX - b.minX) / cell), nz: Math.ceil((b.maxZ - b.minZ) / cell) });
    const minN = Math.cos((slope * Math.PI) / 180), o = V(0, 0, 0), down = V(0, -1, 0), up = V(0, 1, 0), f = V(0, 0, 0); const xs = [], ys = [], zs = [], rise = [], cells = [];
    for (let j = 0; j < g.nz; j++) for (let i = 0; i < g.nx; i++) {
      const list = []; const x = g.x0 + (i + 0.5) * cell, z = g.z0 + (j + 0.5) * cell; let y = b.maxY;
      for (let k = 0; k < maxFloors * 3 && list.length < maxFloors && y > b.minY; k++) {
        const h = world.raycast(o.set(x, y, z), down, y - b.minY, { movers: false }); if (!h) break; y = h.point.y - 0.05;
        if (h.back || h.normal.y < minN) continue; f.set(x, h.point.y + maxStep, z);
        if (world.raycast(f.setY(h.point.y + 0.01), up, height, { movers: false })) continue; // no headroom, or buried in a step
        const k2 = Math.sqrt(1 - h.normal.y ** 2) / h.normal.y; f.setY(h.point.y + maxStep + k2 * radius * 0.6); if (staticOverlap(world, f, radius, height - maxStep)) continue; rise.push(k2);
        list.push(xs.length); xs.push(x); ys.push(h.point.y); zs.push(z);
      }
      cells.push(list);
    }
    g.cells = cells; const n = xs.length; g.x = Float32Array.from(xs); g.y = Float32Array.from(ys); g.z = Float32Array.from(zs); g.count = n; g.rise = Float32Array.from(rise);
    g.edge = new Uint8Array(n); g.block = new Uint8Array(n); g.links = new Int32Array(n * 8).fill(-1);
    for (let a = 0; a < n; a++) for (let d = 0; d < 8; d++) g.links[a * 8 + d] = g.#link(a, d);
    for (let a = 0; a < n; a++) for (let d = 4; d < 8; d++) { const [dx, dz] = N8[d]; if (g.links[a * 8 + (dx > 0 ? 0 : 1)] < 0 || g.links[a * 8 + (dz > 0 ? 2 : 3)] < 0) g.links[a * 8 + d] = -1; } // no corner cutting
    for (let a = 0; a < n; a++) for (let d = 0; d < 4; d++) if (g.links[a * 8 + d] < 0) { g.edge[a] = 2; for (let e = 0; e < 4; e++) { const m = g.links[a * 8 + e]; if (m >= 0 && !g.edge[m]) g.edge[m] = 1; } break; }
    g.gs = new Float32Array(n); g.from = new Int32Array(n); g.mark = new Uint32Array(n); g.stamp = 0; g.islands();
    return g;
  }
  #link(a, d) { const i = Math.round((this.x[a] - this.x0) / this.cell - 0.5) + N8[d][0], j = Math.round((this.z[a] - this.z0) / this.cell - 0.5) + N8[d][1]; if (i < 0 || j < 0 || i >= this.nx || j >= this.nz) return -1; let best = -1, bd = Infinity; for (const m of this.cells[j * this.nx + i]) { const dy = Math.abs(this.y[m] - this.y[a]), lim = this.maxStep + Math.max(this.rise[a], this.rise[m]) * this.cell * (d > 3 ? 1.42 : 1); if (dy <= lim && dy < bd) { bd = dy; best = m; } } return best; }
  /** Labels connected regions; nodes with different ids can never reach each other. */
  islands() { this.island = new Int32Array(this.count).fill(-1); let id = 0; this.islandSize = []; for (let s = 0; s < this.count; s++) { if (this.island[s] >= 0) continue; const st = [s]; this.island[s] = id; let c = 0; while (st.length) { const a = st.pop(); c++; for (let d = 0; d < 4; d++) { const m = this.links[a * 8 + d]; if (m >= 0 && this.island[m] < 0) { this.island[m] = id; st.push(m); } } } this.islandSize.push(c); id++; } }
  /** Nearest walkable node to a world point, or -1. */
  nearest(p, maxR = 2.5, island = -1) {
    const ci = Math.floor((p.x - this.x0) / this.cell), cj = Math.floor((p.z - this.z0) / this.cell), R = Math.ceil(maxR / this.cell); let best = -1, bd = Infinity;
    for (let r = 0; r <= R; r++) { for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) { if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r || i < 0 || j < 0 || i >= this.nx || j >= this.nz) continue; for (const m of this.cells[j * this.nx + i]) { if (this.block[m] || (island >= 0 && this.island[m] !== island)) continue; const d = (this.x[m] - p.x) ** 2 + (this.z[m] - p.z) ** 2 + 4 * (this.y[m] - p.y) ** 2; if (d < bd) { bd = d; best = m; } } } if (best >= 0 && bd < (r * this.cell) ** 2) break; }
    return best;
  }
  /** Close or open an area (locked door, collapsed hall). box: THREE.Box3 */
  setBlocked(box, on = true) { for (let a = 0; a < this.count; a++) if (this.x[a] >= box.min.x && this.x[a] <= box.max.x && this.z[a] >= box.min.z && this.z[a] <= box.max.z && this.y[a] >= box.min.y - 0.5 && this.y[a] <= box.max.y) this.block[a] = Math.max(0, this.block[a] + (on ? 1 : -1)); }
  point(a, out = V(0, 0, 0)) { return out.set(this.x[a], this.y[a], this.z[a]); }
  /** Array of Vector3 from start to goal (goal clamped to the grid), or null. costAt(node) adds extra cost, e.g. to avoid light. */
  path(start, goal, { maxNodes = 20000, wallCost = 0.8, costAt = null, smooth = true } = {}) {
    const s = this.nearest(start), e = s < 0 ? -1 : this.nearest(goal, 3, this.island[s]); if (s < 0 || e < 0) return null; if (s === e) return [this.point(s), this.point(e)];
    const st = ++this.stamp, ex = this.x[e], ey = this.y[e], ez = this.z[e], H = (a) => Math.hypot(this.x[a] - ex, (this.y[a] - ey) * 1.5, this.z[a] - ez);
    const heap = new Heap(); this.gs[s] = 0; this.from[s] = -1; this.mark[s] = st; heap.push(s, H(s)); let done = 0;
    const closed = (this.closed ||= new Uint32Array(this.count));
    while (heap.n && done++ < maxNodes) {
      const a = heap.pop(); if (closed[a] === st) continue; closed[a] = st;
      if (a === e) { const nodes = []; for (let c = e; c >= 0; c = this.from[c]) nodes.push(c); nodes.reverse(); return (smooth ? this.#pull(nodes) : nodes).map((n) => this.point(n)); }
      for (let d = 0; d < 8; d++) {
        const m = this.links[a * 8 + d]; if (m < 0 || this.block[m] || closed[m] === st) continue;
        const g = this.gs[a] + this.cell * (d > 3 ? 1.414 : 1) * (1 + this.edge[m] * 0.5 * wallCost) + (costAt ? costAt(m) : 0);
        if (this.mark[m] !== st || g < this.gs[m]) { this.mark[m] = st; this.gs[m] = g; this.from[m] = a; heap.push(m, g + H(m)); }
      }
    }
    return null;
  }
  #pull(nodes) { const out = [nodes[0]]; let i = 0; while (i < nodes.length - 1) { let j = i + 1, step = 1; for (let k = i + 2; k < nodes.length && k - i < 70; k++) if (this.walkable(nodes[i], nodes[k])) { j = k; step = 1; } else if (++step > 6) break; out.push(nodes[j]); i = j; } return out; }
  /** Straight-line walk between two nodes without leaving the grid. */
  walkable(a, b) {
    let c = a; const dx = this.x[b] - this.x[a], dz = this.z[b] - this.z[a], n = Math.ceil(Math.hypot(dx, dz) / (this.cell * 0.5));
    for (let i = 1; i <= n; i++) {
      const ti = Math.floor((this.x[a] + (dx * i) / n - this.x0) / this.cell), tj = Math.floor((this.z[a] + (dz * i) / n - this.z0) / this.cell), ci = Math.floor((this.x[c] - this.x0) / this.cell), cj = Math.floor((this.z[c] - this.z0) / this.cell), si = Math.sign(ti - ci), sj = Math.sign(tj - cj);
      if (!si && !sj) continue; const d = N8.findIndex((v) => v[0] === si && v[1] === sj); c = this.links[c * 8 + d]; if (c < 0 || this.block[c] || (this.edge[c] > 1 && c !== b)) return false; // cut across open floor only, never along ledges or walls
    }
    return c === b;
  }
  /** Random reachable point near p, for wandering. r = rng() function. */
  randomNear(p, min, max, r = Math.random) { const s = this.nearest(p); if (s < 0) return null; for (let k = 0; k < 40; k++) { const a = r() * Math.PI * 2, d = min + r() * (max - min), n = this.nearest(V(p.x + Math.sin(a) * d, p.y, p.z + Math.cos(a) * d), 1, this.island[s]); if (n >= 0) return this.point(n); } return null; }
}
function staticOverlap(world, f, r, h) { const m = world.movers; world.movers = []; const o = world.overlaps(f, r, Math.max(h, r * 2 + 0.01), 0.02); world.movers = m; return o; }
class Heap { a = []; k = []; n = 0; push(v, key) { let i = this.n++; const { a, k } = this; while (i > 0) { const p = (i - 1) >> 1; if (k[p] <= key) break; a[i] = a[p]; k[i] = k[p]; i = p; } a[i] = v; k[i] = key; } pop() { const { a, k } = this, top = a[0], v = a[--this.n], key = k[this.n]; let i = 0; for (;;) { let c = i * 2 + 1; if (c >= this.n) break; if (c + 1 < this.n && k[c + 1] < k[c]) c++; if (k[c] >= key) break; a[i] = a[c]; k[i] = k[c]; i = c; } a[i] = v; k[i] = key; return top; } }
/** Steers along paths with periodic repathing. dir = follower.update(dt, pos, goal) -> unit Vector3 (zero when there). */
export class PathFollower {
  constructor(nav, { repath = 0.5, reach = 0.35, stop = 0.4, costAt = null } = {}) { Object.assign(this, { nav, repath, reach, stop, costAt }); this.dir = V(0, 0, 0); this.t = Math.random() * repath; this.path = null; this.goal = V(1e9, 0, 0); this.i = 0; this.stuck = 0; this.last = V(0, 0, 0); }
  clear() { this.path = null; this.goal.set(1e9, 0, 0); }
  /** arrived: within stop distance. failed: no route. */
  update(dt, pos, goal) {
    this.t -= dt; const moved = this.goal.distanceToSquared(goal);
    if (!this.path || (this.t <= 0 && moved > 0.09) || this.stuck > 0.8) { this.path = this.nav.path(pos, goal, { costAt: this.costAt }); this.failed = !this.path; this.i = 1; this.t = this.repath; this.goal.copy(goal); this.stuck = 0; }
    this.stuck = this.last.distanceToSquared(pos) < (0.25 * dt) ** 2 ? this.stuck + dt : 0; this.last.copy(pos);
    this.arrived = false; if (!this.path) return this.dir.set(0, 0, 0);
    let p; for (;;) { p = this.path[this.i] || this.path.at(-1); const d = Math.hypot(p.x - pos.x, p.z - pos.z), level = Math.abs(p.y - pos.y) < 1; if (!level && d < this.reach) { this.path = null; return this.dir.set(0, 0, 0); } if (this.i < this.path.length - 1 && d < (Math.abs(p.y - pos.y) > 0.12 ? 0.12 : this.reach)) { this.i++; continue; } if (this.i >= this.path.length - 1 && level && d < this.stop) { this.arrived = true; this.stuck = 0; return this.dir.set(0, 0, 0); } break; }
    return this.dir.set(p.x - pos.x, 0, p.z - pos.z).normalize();
  }
}
