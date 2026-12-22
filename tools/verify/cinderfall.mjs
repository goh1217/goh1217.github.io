import * as THREE from 'three';
import { CollisionWorld } from '../../src/engine/collision.js';
import { NavGrid } from '../../src/engine/nav.js';
import { createSim } from '../../src/realms/cinderfall/sim.node.js';
import { Bot, Climber } from '../../src/realms/cinderfall/bot.js';
import { rng } from '../../src/engine/util.js';
import * as L from '../../src/realms/cinderfall/layout.js';

export default async ({ test, assert, near }) => {
  const world = L.buildCollision(new CollisionWorld()); const nav = NavGrid.fromWorld(world, { bounds: L.NAV_BOUNDS, ...L.NAV_AGENT });
  const V = (a) => new THREE.Vector3(...a), len = (p) => p.reduce((s, q, i) => (i ? s + q.distanceTo(p[i - 1]) : 0), 0);
  const route = (a, b) => { const p = nav.path(V(a), V(b), { maxNodes: 90000 }); if (!p || !p.length) return null; const e = p[p.length - 1]; return Math.hypot(e.x - b[0], e.z - b[2]) < 1.2 && Math.abs(e.y - b[1]) < 0.7 ? [V(a), ...p] : null; };
  const M = L.MARKERS, start = M.start.at;
  test('nav grid is a sensible size', () => assert.ok(nav.count > 8000 && nav.count < 90000, 'nodes ' + nav.count));
  test('the critical path connects', () => { let at = start, total = 0; for (const [n, p] of [['court', M.shrineGate.stand], ['street', [0, 0, 12]], ['square', [-6, 1.6, -4]], ['terrace', [-23, 4, -7.5]], ['chapel', [-23, 4, 8]], ['tower', [-10.5, 8, 19]], ['rampart', [15, 8, 0]], ['forecourt', M.shrineHall.stand], ['veil', M.veil.at]]) { const r = route(at, p); assert.ok(r, 'no route to ' + n + ' from ' + at); total += len(r); at = p; } assert.ok(total > 150 && total < 420, 'length ' + total); });
  test('the way round works with the great gate shut, and the lever opens the short way', () => { const [x, y, z] = L.MOVERS.portcullis.at, box = new THREE.Box3(new THREE.Vector3(x - 3.2, y - 0.6, z - 0.6), new THREE.Vector3(x + 3.2, y + 1, z + 0.6)); nav.setBlocked(box, true); const long = route([-6, 1.6, -4], M.shrineHall.stand), l = long && len(long); nav.setBlocked(box, false); assert.ok(long, 'no way round'); const short = len(route([-6, 1.6, -4], M.shrineHall.stand)); assert.ok(short < l * 0.5, `short ${short} long ${l}`); });
  test('every spawn, item and lever can be reached from the start', () => { for (const s of [...L.SPAWNS.map((s) => [s.id, s.at]), ...L.ITEMS.map((i) => [i.id, i.at]), ['clerk', M.clerk.talk], ['lever low', M.leverLiftLow.use], ['lever high', M.leverLiftHigh.use], ['lever gate', M.leverGate.use]]) assert.ok(route(start, s[1]), 'unreachable ' + s[0]); });
  test('spawns stand on the ground, clear of walls', () => { for (const s of L.SPAWNS) { const g = world.groundAt(s.at[0], s.at[2], s.at[1] + 1); assert.ok(g, s.id + ' no ground'); near(g.point.y, s.at[1], 0.05, s.id); assert.ok(!world.overlaps(V(s.at).setY(s.at[1] + 0.05), 0.33, 1.7), s.id + ' overlaps'); } });
  test('the hall is one open arena', () => { const r = route(M.veil.exit, [0, 6.6, -68]); assert.ok(r); for (let a = 0; a < 6.28; a += 0.4) { const p = [Math.cos(a) * 8, 6, -55 + Math.sin(a) * 9]; assert.ok(route(M.veil.exit, p), 'hall blocked at ' + p); } });
  test('runback from the second shrine to the king is under 5 seconds', () => { const r = len(route(M.shrineHall.stand, M.veil.at)); assert.ok(r / 4.6 < 5, 'metres ' + r); });
  test('nobody can walk off the map', () => { let bad = 0; const n = nav.count, g = nav; for (let i = 0; i < n; i++) if (g.y[i] < -0.7) bad++; assert.equal(bad, 0); for (const [p, d] of [[[0, 0, 70], [1, 0]], [[0, 0, 70], [0, 1]], [[-24, 4, -13], [0, -1]], [[-30, 4, -7], [-1, 0]], [[15, 8, 0], [1, 0]], [[5, 8, 19], [0, 1]], [[14, 6, -30], [1, 0]], [[-8, 6, -30], [-1, 0]], [[8.6, 5, -12], [-1, 0]], [[-6, 6, -28], [0, 1]]]) { const b = world.createBody(); b.teleport(...p); for (let t = 0; t < 240; t++) { b.velocity.x = d[0] * 9; b.velocity.z = d[1] * 9; b.move(1 / 60); } assert.ok(b.position.y > p[1] - 0.6, 'fell at ' + p + ' to ' + b.position.toArray()); world.removeBody(b); } });
  // --- the real game code, headless
  const run = (over = {}) => ({ shrine: 'gate', levels: { vigor: 0, edge: 0, breath: 0 }, cinders: 0, stain: null, items: [], deaths: 0, kingDeaths: 0, time: 0, stats: { parries: 0, crits: 0, perfect: 0, flasks: 0, kills: 0 }, talk: 0, ...over, flags: { litGate: true, ...over.flags } });
  test('a bot plays gate to ember: shrines, warden, lift, rampart, great gate, king', async () => {
    const sim = await createSim({ difficulty: 'story' }), bot = new Climber(sim.g, 'expert', rng(4), { L, choose: (i) => sim.choice?.res(i) });
    await sim.step(2400, () => { bot.tick(1 / 60); return !!sim.done; }); const f = sim.g.run.flags;
    assert.ok(sim.done, 'stopped at ' + sim.g.player.pos.toArray().map((v) => v.toFixed(1))); for (const k of ['litGate', 'warden', 'lift', 'litHall', 'gate', 'kingDead']) assert.ok(f[k], 'missing ' + k); assert.ok(Object.values(sim.g.run.levels).some((v) => v > 0), 'never levelled');
  });
  test('death drops the cinders, respawn is under 3 seconds, and the stain gives them back', async () => {
    const sim = await createSim({ run: run({ cinders: 300 }) }), { g } = sim, p = g.player, kill = () => p.actor.receive({ damage: 9999, poise: 0, parryable: false, blockable: false, kind: 'test' }, null, p.pos.clone());
    await sim.step(3); p.flasks = 0; kill(); let t = 0; await sim.step(6, () => { t += 1 / 60; return t > 0.5 && !p.dead; });
    assert.ok(t < 3, 'respawn took ' + t); assert.equal(g.run.cinders, 0); assert.equal(g.run.stain.n, 300); assert.equal(p.flasks, p.maxFlasks); assert.equal(p.actor.hp, p.actor.maxHp);
    await sim.step(1.5); p.body.teleport(...g.run.stain.at); const bot = new Bot(g, 'expert', rng(1)); await sim.step(0.3); g.target?.act(); await sim.step(1); assert.equal(g.run.cinders, 300); assert.equal(g.run.stain, null); bot.stop();
    kill(); await sim.step(5); const first = g.run.stain.n; kill(); await sim.step(5); assert.equal(first, 300); assert.equal(g.run.stain, null, 'a second death loses them');
  });
  test('a flask heals and is spent', async () => { const sim = await createSim({ run: run() }), { g } = sim, p = g.player; await sim.step(2); p.actor.hp = 30; const n = p.flasks; sim.input.bot.press('heal'); await sim.step(2.5); assert.equal(p.flasks, n - 1); assert.ok(p.actor.hp > 50, 'hp ' + p.actor.hp); });
};
