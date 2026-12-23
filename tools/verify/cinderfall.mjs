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
  test('nobody can walk off the edge of the map', () => { // push a real body outward from every open edge the start can reach
    const b = world.createBody({}), home = nav.island[nav.nearest(V(start))], key = (x, y, z) => [Math.round(x / 0.4), Math.round(z / 0.4), Math.round(y)].join(), cells = new Set(), out = []; for (let a = 0; a < nav.count; a++) cells.add(key(nav.x[a], nav.y[a], nav.z[a]));
    for (let a = 0; a < nav.count; a++) { if (nav.island[a] !== home) continue; const x = nav.x[a], y = nav.y[a], z = nav.z[a]; for (let d = 0; d < 8; d++) { const dx = Math.round(Math.cos((d * Math.PI) / 4)), dz = Math.round(Math.sin((d * Math.PI) / 4)); if ([-1, 0, 1].some((h) => cells.has(key(x + dx * 0.4, y + h, z + dz * 0.4)))) continue; b.teleport(x, y + 0.02, z); b.grounded = true; for (let k = 0; k < 50; k++) { b.velocity.x = k < 14 ? dx * 5 : 0; b.velocity.z = k < 14 ? dz * 5 : 0; b.move(1 / 30); if (k > 14 && b.grounded) break; if (b.position.y < -2.5) { out.push([x, y, z].map((v) => v.toFixed(1)).join(' ')); break; } } } }
    world.removeBody(b); assert.equal(out.length, 0, 'open edge at ' + out.slice(0, 4).join(' | '));
  });
  test('falling out of the world is a death, and the shrine takes you back', async () => {
    const sim = await createSim({ difficulty: 'story' }), p = sim.g.player; await sim.step(1); const n = sim.g.run.deaths; p.body.teleport(-60, 4, -60); await sim.step(12, () => sim.g.run.deaths > n && !p.dead && p.pos.y > -1); assert.equal(sim.g.run.deaths, n + 1); assert.ok(!p.dead && p.pos.y > -1, 'still falling at ' + p.pos.y);
  });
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
  test('every find can be picked up, and the shard and the round take effect', async () => {
    const sim = await createSim({ run: run() }), { g } = sim, p = g.player; g.ctx.debug.god = true; for (const f of g.foes) { f.gone = true; f.actor.dead = true; } const n = p.maxFlasks; let due = 0;
    for (const i of L.ITEMS) { const spot = nav.point(nav.nearest(V(i.at).setY(i.at[1]), 1.4)); p.body.teleport(spot.x, spot.y, spot.z); await sim.step(1.2, () => g.target?.id === i.id); assert.equal(g.target?.id, i.id, 'no prompt at ' + i.id); sim.input.bot.press('interact'); await sim.step(1.4); assert.ok(g.run.items.includes(i.id), 'could not take ' + i.id); due += i.kind === 'cinders' ? i.n : 0; }
    assert.equal(g.run.cinders, due); assert.equal(p.maxFlasks, n + 1); assert.ok(p.hasArt); sim.input.bot.press('item'); await sim.step(0.4); assert.equal(p.am?.clip, 'art');
  });
  test('the strongbox wakes its three dead, once', async () => {
    const sim = await createSim({ run: run() }), { g } = sim, p = g.player, X = () => g.foes.filter((f) => f.spawn.trap); g.ctx.debug.god = true; await sim.step(2); p.body.teleport(7.6, 0, 37); await sim.step(1); assert.ok(X().every((f) => f.down && !f.aware), 'woke early'); assert.equal(g.target?.id, 'box'); g.target.act(); await sim.step(4); assert.ok(X().length === 3 && X().every((f) => f.aware && !f.down), 'did not rise');
    g.resetWorld(); p.body.teleport(4.4, 0, 36); await sim.step(2); assert.ok(X().every((f) => f.down), 'they should lie still once the box is empty');
  });
  test('the dead on the causeway rise when stepped near, and the runner leads into the cellar', async () => {
    const sim = await createSim({ run: run() }), { g } = sim, p = g.player, c = g.foes.find((f) => f.id === 'c3'), m = g.foes.find((f) => f.id === 'm1'); g.ctx.debug.god = true; p.body.teleport(1.6, 0, 58); await sim.step(1); assert.ok(c.down); p.body.teleport(0, 0, 54.5); await sim.step(2); assert.ok(c.aware && !c.down);
    p.body.teleport(1.7, 0, 18); await sim.step(8, () => { const q = m.pos; if (m.aware) p.body.teleport(Math.max(-9, q.x + 4), 0, 13); return m.leg >= m.spawn.route.length; }); assert.ok(m.pos.x < -13, 'runner stopped at ' + m.pos.x);
  });
  test('each trade wears its own hollow body', async () => {
    const { g } = await createSim({ run: run() }), F = g.roster.files; for (const k of ['helmet', 'hood', 'broken']) assert.ok(F['hollow:' + k], 'no ' + k);
    const names = (kind) => { const f = g.foes.find((x) => x.kind === kind), n = []; f.root.traverse((o) => o.isMesh && o.visible && n.push(o.name + ':' + o.geometry.attributes.position.count)); return n.sort().join(); };
    const all = ['blade', 'shield', 'cleaver', 'archer'].map(names); assert.equal(new Set(all).size, 4, 'two trades share a body');
  });
};
