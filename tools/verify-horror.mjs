import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';

const bundle = await build({
  stdin: { contents: "export { useGame } from './src/store.js'; export * from './src/config/horror.js';", resolveDir: process.cwd() },
  bundle: true, platform: 'node', format: 'esm', write: false,
});
const { useGame, HORROR, SEALS, resolveHorrorCollision } = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`
);
const state = () => useGame.getState();
assert.equal(state().mapId, 'horror');
state().setNearby(SEALS[0].id);
state().activateHorror(SEALS[0].id);
assert.equal(Object.keys(state().horrorSeals).length, 0, 'Cannot interact before starting');
state().start();
state().setNearby('horror:archive');
state().activateHorror('horror:archive');
assert.equal(state().panel, null, 'Archive stays sealed before collecting seals');
state().activateHorror(SEALS[0].id);
assert.equal(Object.keys(state().horrorSeals).length, 0, 'Distant seals cannot activate');
for (const seal of SEALS) {
  state().setNearby(seal.id);
  state().activateHorror(seal.id);
  state().activateHorror(seal.id);
}
assert.equal(Object.keys(state().horrorSeals).length, 3, 'Collecting again does not duplicate seals');
state().setNearby('horror:archive');
state().activateHorror('horror:archive');
assert.equal(state().panel, 'project:safelah', 'Complete quest opens existing project content');
state().travel('village');
assert.equal(state().panel, null);
assert.equal(state().interiorId, null);
assert.equal(state().nearbyNpcId, null);
assert.deepEqual(state().pendingTeleport, [0, 0, 12]);
state().setNearby(SEALS[0].id);
state().activateHorror(SEALS[0].id);
assert.equal(state().mapId, 'village');
state().travel('horror');
assert.deepEqual(state().pendingTeleport, HORROR.spawn);
assert.equal(Object.keys(state().horrorSeals).length, 3, 'Travel preserves quest progress');
state().openPanel('about');
assert.equal(state().panel, 'about', 'Portfolio remains accessible independently of quest');
state().closePanel();
const p = { x: 0, z: -14 };
resolveHorrorCollision(p);
assert.ok(Math.abs(p.x) >= 6.9 || Math.abs(p.z + 14) >= 3.9, 'Player is pushed out of manor');
const spawn = { x: HORROR.spawn[0], z: HORROR.spawn[2] };
resolveHorrorCollision(spawn);
assert.deepEqual(spawn, { x: 0, z: 16 }, 'Spawn is unobstructed');
for (const seal of SEALS) {
  const approach = { x: seal.position[0], z: seal.position[2] + 2 };
  resolveHorrorCollision(approach);
  assert.ok(Math.hypot(approach.x - seal.position[0], approach.z - seal.position[2]) < 2.8, `${seal.name} can be reached`);
}
for (const [file, limit] of [['environment/hollowbrook-courtyard.glb', 14], ['characters/wayfarer.glb', 60]]) {
  const bytes = await readFile(`public/models/${file}`);
  assert.equal(bytes.readUInt32LE(0), 0x46546c67, 'Valid GLB header');
  assert.equal(bytes.readUInt32LE(4), 2);
  assert.equal(bytes.readUInt32LE(8), bytes.length);
  const gltf = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString());
  assert.ok(gltf.meshes.length <= limit, `${file} has bounded draw calls`);
  assert.ok(!gltf.images?.length, 'Original assets do not require remote textures');
  if (file.includes('wayfarer')) {
    for (const name of ['armL', 'armR', 'legL', 'legR']) assert.ok(gltf.nodes.some((n) => n.name === name), `Animated limb ${name} exists`);
  }
  console.log(`${file}: ${gltf.meshes.length} meshes, ${(bytes.length / 1024).toFixed(0)} KB`);
}
console.log('PASS: quest guards, completion, travel, portfolio access, collision, and GLB assets');
