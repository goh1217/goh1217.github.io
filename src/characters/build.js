// Turns a character id into a gltf-shaped object. Loaded on demand by Assets.gltf() for the ids switched on in switch.js.
import * as THREE from 'three';
import { CALLER, humanoid } from './rig.js';
import { warden } from './warden.js';
import { tithe_king } from './tithe_king.js';
import { caller } from './caller.js';
import { keeper } from './keeper.js';
import { stormling, stormlingRig } from './stormling.js';
/** key: [texture set, params]. A `nrm` entry borrows another set's normal map. */
const SETS = {
  metal: ['steel_worn', { metalness: 1, roughness: 0.95 }, 0.9], gold: ['gold_tarnished', { metalness: 1, roughness: 0.85 }, 0.9], cloth: ['cloth_heavy', { metalness: 0, roughness: 1 }, 1.2], leather: ['leather_worn', { metalness: 0, roughness: 0.9 }, 1], skin: ['plaster', { metalness: 0, roughness: 0.62 }, 0.8, 'leather_worn'], hide: ['bark', { metalness: 0, roughness: 0.8 }, 1.3], slate: ['roof_slate', { metalness: 0.1, roughness: 0.6 }, 1],
};
const glow = (color, strength) => new THREE.MeshStandardMaterial({ name: 'glow', color: 0x000000, emissive: color, emissiveIntensity: strength, roughness: 1, metalness: 0 });
const CAST = {
  warden: { make: warden, sets: ['metal', 'cloth', 'leather'], glow: [0xff7a24, 7] }, tithe_king: { make: tithe_king, sets: ['metal', 'gold', 'cloth'], glow: [0xff6a18, 11] }, keeper: { make: keeper, sets: ['cloth', 'gold'], glow: [0xffd9a0, 3.2] },
  caller: { make: caller, rig: () => humanoid(CALLER, 'caller'), sets: ['skin', 'cloth', 'metal'], glow: [0xff3a1c, 5], extra: () => ({ plastic: new THREE.MeshStandardMaterial({ name: 'plastic', color: 0xffffff, vertexColors: true, roughness: 0.24, metalness: 0, envMapIntensity: 1.3 }) }), adapt: adaptCaller },
  stormling: { make: stormling, rig: stormlingRig, sets: ['hide', 'slate'], glow: [0x59c8ff, 6] },
};
/** The caller is 1/3 taller in the leg than the clips for ordinary people expect: lift their hips so the feet stay on the floor. */
function adaptCaller(clip) { if (/^lurk/.test(clip.name)) return clip; const k = CALLER.hipy / 0.925, t = clip.tracks.filter((x) => !/^(cloak|robe|lantern)/.test(x.name)).map((x) => { if (x.name !== 'hips.position') return x; const y = x.clone(); y.values = Float32Array.from(x.values, (v) => v * k); return y; }); return new THREE.AnimationClip(clip.name, clip.duration, t); }
const CALLER_ALIAS = { idle: 'lurk_idle', walk: 'lurk_walk', run: 'lurk_run', sprint: 'lurk_run', attack1: 'lurk_reach', stagger: 'lurk_stun', hit: 'lurk_stun' };
const TEX = '/realms/materials/';
async function material(assets, key) {
  const [set, params, bump, nrm] = SETS[key], t = (n, k, srgb) => assets.texture(`${TEX}${n}/${k}.webp`, { srgb, repeat: true }), [map, normalMap, orm] = await Promise.all([t(set, 'basecolor', true), t(nrm || set, 'normal', false), t(set, 'orm', false)]);
  return new THREE.MeshStandardMaterial({ name: key, map, normalMap, normalScale: new THREE.Vector2(bump, -bump), roughnessMap: orm, metalnessMap: params.metalness ? orm : null, vertexColors: true, side: THREE.DoubleSide, envMapIntensity: 1.35, ...params });
}
export async function buildCharacter(assets, id) {
  const c = CAST[id]; if (!c) throw new Error('No JS character ' + id); const list = await Promise.all(c.sets.map((s) => material(assets, s))), mats = { ...Object.fromEntries(c.sets.map((s, i) => [s, list[i]])), glow: glow(...c.glow), ...c.extra?.() };
  const g = c.make(c.rig ? c.rig() : humanoid(), mats); if (c.adapt) { g.rig.adapt = c.adapt; g.rig.alias = CALLER_ALIAS; } return g;
}
