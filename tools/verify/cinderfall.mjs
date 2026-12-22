import * as THREE from 'three';
import { CollisionWorld } from '../../src/engine/collision.js';
import { NavGrid } from '../../src/engine/nav.js';
import * as L from '../../src/realms/cinderfall/layout.js';

export default async ({ test, assert, near }) => {
  const world = L.buildCollision(new CollisionWorld()); const nav = NavGrid.fromWorld(world, { bounds: L.NAV_BOUNDS, cell: 0.4, radius: 0.34 });
  const V = (a) => new THREE.Vector3(...a), len = (p) => p.reduce((s, q, i) => (i ? s + q.distanceTo(p[i - 1]) : 0), 0);
  const route = (a, b) => { const p = nav.path(V(a), V(b), { maxNodes: 90000 }); if (!p || !p.length) return null; const e = p[p.length - 1]; return Math.hypot(e.x - b[0], e.z - b[2]) < 1.2 && Math.abs(e.y - b[1]) < 0.7 ? [V(a), ...p] : null; };
  const M = L.MARKERS, start = M.start.at;
  test('nav grid is a sensible size', () => assert.ok(nav.count > 8000 && nav.count < 90000, 'nodes ' + nav.count));
  test('the critical path connects', () => { let at = start, total = 0; for (const [n, p] of [['court', M.shrineGate.stand], ['street', [0, 0, 12]], ['square', [-6, 1.6, -4]], ['terrace', [-23, 4, -7.5]], ['chapel', [-23, 4, 8]], ['tower', [-10.5, 8, 19]], ['rampart', [15, 8, 0]], ['forecourt', M.shrineHall.stand], ['veil', M.veil.at]]) { const r = route(at, p); assert.ok(r, 'no route to ' + n + ' from ' + at); total += len(r); at = p; } assert.ok(total > 150 && total < 420, 'length ' + total); });
  test('every spawn, item and lever can be reached from the start', () => { for (const s of [...L.SPAWNS.map((s) => [s.id, s.at]), ...L.ITEMS.map((i) => [i.id, i.at]), ['clerk', M.clerk.talk], ['lever low', M.leverLiftLow.use], ['lever high', M.leverLiftHigh.use], ['lever gate', M.leverGate.use]]) assert.ok(route(start, s[1]), 'unreachable ' + s[0]); });
  test('spawns stand on the ground, clear of walls', () => { for (const s of L.SPAWNS) { const g = world.groundAt(s.at[0], s.at[2], s.at[1] + 1); assert.ok(g, s.id + ' no ground'); near(g.point.y, s.at[1], 0.05, s.id); assert.ok(!world.overlaps(V(s.at).setY(s.at[1] + 0.05), 0.33, 1.7), s.id + ' overlaps'); } });
  test('the hall is one open arena', () => { const r = route(M.veil.exit, [0, 6.6, -68]); assert.ok(r); for (let a = 0; a < 6.28; a += 0.4) { const p = [Math.cos(a) * 8, 6, -55 + Math.sin(a) * 9]; assert.ok(route(M.veil.exit, p), 'hall blocked at ' + p); } });
  test('runback from the second shrine to the king is under 5 seconds', () => { const r = len(route(M.shrineHall.stand, M.veil.at)); assert.ok(r / 4.6 < 5, 'metres ' + r); });
  test('nobody can walk off the map', () => { let bad = 0; const n = nav.count, g = nav; for (let i = 0; i < n; i++) if (g.y[i] < -0.7) bad++; assert.equal(bad, 0); for (const [p, d] of [[[0, 0, 70], [1, 0]], [[0, 0, 70], [0, 1]], [[-24, 4, -13], [0, -1]], [[-30, 4, -7], [-1, 0]], [[15, 8, 0], [1, 0]], [[5, 8, 19], [0, 1]], [[14, 6, -30], [1, 0]], [[-8, 6, -30], [-1, 0]], [[8.6, 5, -12], [-1, 0]], [[-6, 6, -28], [0, 1]]]) { const b = world.createBody(); b.teleport(...p); for (let t = 0; t < 240; t++) { b.velocity.x = d[0] * 9; b.velocity.z = d[1] * 9; b.move(1 / 60); } assert.ok(b.position.y > p[1] - 0.6, 'fell at ' + p + ' to ' + b.position.toArray()); world.removeBody(b); } });
};
