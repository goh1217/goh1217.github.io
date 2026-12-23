// The Archive's rules: gates never crash the hub, records read right, ember scenes are owed exactly once, nobody stands inside anything.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { gateFrom, bestOf, defaultPick, arrivals, countEmbers, objectiveFor, HUB_LINES } from '../../src/hub/state.js';
import { EMBERS, GATES, PLACES, placeOf, polar, SPAWN, COLUMNS, BAYS, WALL } from '../../src/hub/layout.js';
import { NPCS, STATUE } from '../../src/config/world.js';
import { PROJECTS } from '../../src/data/portfolio.js';
import { SaveStore } from '../../src/engine/save.js';

export default async ({ test, assert }) => {
  const good = { default: { create() {}, title: 'T', difficulties: [{ id: 'story', label: 'S' }, { id: 'standard', label: 'M' }] } };
  test('missing, broken or malformed realms seal their gate', () => { for (const [m, e] of [[null, null], [undefined, new Error('404')], [{}, null], [{ default: {} }, null], [{ default: { create: 5 } }, null]]) { const g = gateFrom('sunder', m, e); assert.equal(g.status, 'sealed'); assert.ok(g.title && g.reason); assert.deepEqual(g.difficulties, []); } });
  test('a good realm opens with its own difficulties, or one if it lists none', () => { const g = gateFrom('cinderfall', good); assert.equal(g.status, 'open'); assert.equal(g.title, 'T'); assert.equal(g.difficulties.length, 2); assert.equal(gateFrom('cinderfall', { create() {} }).difficulties.length, 1); });
  test('default difficulty: last used, then standard, then first', () => { const g = gateFrom('cinderfall', good); assert.equal(defaultPick(g, 'story'), 0); assert.equal(defaultPick(g), 1); assert.equal(defaultPick(g, 'gone'), 1); assert.equal(defaultPick({ difficulties: [{ id: 'x' }] }), 0); });
  test('best record: rank beats time, then faster wins, junk is ignored', () => { assert.equal(bestOf({}), null); assert.equal(bestOf({ a: { rank: 'B', time: 10 }, b: { rank: 'A', time: 900 } }).difficulty, 'b'); assert.equal(bestOf({ a: { rank: 'A', time: 500 }, b: { rank: 'A', time: 400 } }).difficulty, 'b'); assert.equal(bestOf({ a: null, b: { rank: '?' } }), null); });
  test('ember scenes play once, then the project, then the finale', () => {
    const save = new SaveStore(null), lit = {}; let r = save.record('cinderfall', 'standard', { time: 700, rank: 'A' }); let q = arrivals({ won: save.embers(), lit, result: { id: 'cinderfall', ...r } }); assert.deepEqual(q.map((x) => x.type), ['ember', 'project']); assert.equal(q[1].panel, 'project:bizview'); lit.cinderfall = true;
    r = save.record('cinderfall', 'standard', { time: 600, rank: 'S' }); assert.deepEqual(arrivals({ won: save.embers(), lit, result: { id: 'cinderfall', ...r } }), []);
    save.record('hollowbrook', 'story', { time: 1, rank: 'C' }); save.record('sunder', 'story', { time: 1, rank: 'C' }); assert.deepEqual(arrivals({ won: save.embers(), lit }).map((x) => x.type), ['ember', 'ember', 'finale']); assert.deepEqual(arrivals({ won: save.embers(), lit: { cinderfall: 1, hollowbrook: 1, sunder: 1 }, finaleSeen: true }), []);
    save.record('_testbed', 'x', { time: 1, rank: 'S' }); assert.equal(countEmbers(save.embers()), 3);
  });
  test('objective always says what is next', () => { for (const n of [0, 1, 2]) assert.ok(objectiveFor(n)); assert.match(objectiveFor(3, false), /Keeper/); assert.equal(objectiveFor(3, true), null); });
  test('finale leads into the owner’s keeper dialogue and ends at contact', () => { const k = NPCS.find((n) => n.id === 'keeper').dialogue; assert.equal(HUB_LINES.keeper.finale.next, 'start'); for (const c of k.start.choices) assert.equal(k[c.next].panel, 'contact'); });
  test('hub lines only replace nodes that exist, and never touch portfolio panels', () => { for (const [id, nodes] of Object.entries(HUB_LINES)) { const d = NPCS.find((n) => n.id === id).dialogue; for (const [k, v] of Object.entries(nodes)) { if (k !== 'finale') assert.ok(d[k] && !d[k].panel, `${id}.${k}`); if (v.next) assert.ok(d[v.next] || nodes[v.next]); } } });
  test('every gate leads to a real project panel', () => { for (const id of EMBERS) assert.ok(PROJECTS[GATES[id].project.split(':')[1]], id); });
  test('all characters and the statue are placed, apart, on the floor and clear of spawn and gates', () => {
    const all = [...NPCS, STATUE].map((n) => ({ id: n.id, ...placeOf(n.id) })); assert.equal(all.length, NPCS.length + 1); for (const n of NPCS) assert.ok(PLACES[n.id], `${n.id} needs a place`);
    for (const a of all) { assert.ok(Math.hypot(a.x, a.z) < WALL - 2, a.id); assert.ok(Math.hypot(a.x - SPAWN[0], a.z - SPAWN[2]) > 2.5, `${a.id} on spawn`); for (const b of all) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 3.4, `${a.id} / ${b.id}`); for (const id of EMBERS) { const [x, z] = polar(GATES[id].deg, GATES[id].r - 3); assert.ok(Math.hypot(a.x - x, a.z - z) > 6, `${a.id} blocks ${id}`); } }
  });
  test('columns and shelves leave the gates open', () => { for (const id of EMBERS) for (const c of [...COLUMNS, ...BAYS]) { const [x, z] = polar(c.deg, 19.3), [gx, gz] = polar(GATES[id].deg, 18.6); assert.ok(Math.hypot(x - gx, z - gz) > 4.2, `${c.deg} vs ${id}`); } });
  test('light copies exist, are small, and every model has an original to fall back to', () => { const dir = 'src/hub/cast', files = readdirSync(dir); let sum = 0; for (const n of [...NPCS, STATUE]) if (n.model) { const f = decodeURIComponent(n.model.split('/').pop()); assert.ok(existsSync('public' + decodeURIComponent(n.model)), n.model); if (files.includes(f)) { const b = readFileSync(`${dir}/${f}`); sum += b.length; assert.ok(b.length < 2.5e6, `${f} too big`); assert.equal(b.readUInt32LE(0), 0x46546c67); } } assert.ok(sum < 9e6, `cast is ${sum} bytes`); });
};
