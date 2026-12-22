// Turns a character id into a gltf-shaped object. Loaded on demand by Assets.gltf() for the ids switched on in switch.js.
import * as THREE from 'three';
import { CALLER, humanoid } from './rig.js';
import { warden } from './warden.js';
import { tithe_king } from './tithe_king.js';
import { caller } from './caller.js';
import { keeper } from './keeper.js';
import { buildVariant } from './variants.js';
import { stormling, stormlingRig } from './stormling.js';
/** key: [texture set, params]. A `nrm` entry borrows another set's normal map. */
const SETS = {
  iron: ['iron_rusted', { metalness: 0.85, roughness: 0.85 }, 1], metal: ['steel_worn', { metalness: 0.8, roughness: 0.9 }, 0.9], gold: ['gold_tarnished', { metalness: 0.78, roughness: 0.8 }, 0.9], cloth: ['cloth_heavy', { metalness: 0, roughness: 1 }, 1.2], leather: ['leather_worn', { metalness: 0, roughness: 0.9 }, 1], skin: ['plaster', { metalness: 0, roughness: 0.62 }, 0.8, 'leather_worn'], hide: ['plaster', { metalness: 0, roughness: 0.62 }, 0.9, 'bark'], slate: ['stone_plain', { metalness: 0.1, roughness: 0.5 }, 1],
};
const glow = (color, strength) => new THREE.MeshStandardMaterial({ name: 'glow', color: 0x000000, emissive: color, emissiveIntensity: strength, roughness: 1, metalness: 0 });
const CAST = {
  warden: { make: warden, sets: ['metal', 'cloth', 'leather'], glow: [0xff5a10, 5], fill: { metal: [0x8a94a8, 0.05], cloth: [0x6a1c14, 0.05] } }, tithe_king: { make: tithe_king, sets: ['metal', 'gold', 'cloth'], glow: [0xff4a0a, 6], fill: { metal: [0xc88a40, 0.15], gold: [0xffc070, 0.16], cloth: [0x8a1c14, 0.06] } }, keeper: { make: keeper, sets: ['cloth', 'gold'], glow: [0xffd9a0, 3.2], extra: () => ({ glow: new THREE.MeshBasicMaterial({ name: 'glow', color: new THREE.Color(1.5, 1.5, 1.5), vertexColors: true }) }) }, // painted light: vertex colour is the brightness
  caller: { make: caller, rig: () => humanoid(CALLER, 'caller'), sets: ['skin', 'cloth', 'metal'], glow: [0xff3a1c, 5], extra: () => ({ plastic: new THREE.MeshStandardMaterial({ name: 'plastic', color: 0x707070, vertexColors: true, roughness: 0.3, metalness: 0 }) }), adapt: adaptCaller },
  stormling: { make: stormling, rig: stormlingRig, sets: ['hide', 'slate'], glow: [0x1e9cff, 4] },
};
/** The caller is 1/3 taller in the leg than the clips for ordinary people expect: lift their hips so the feet stay on the floor. */
function adaptCaller(clip) { if (/^lurk/.test(clip.name)) return clip; const k = CALLER.hipy / 0.925, t = clip.tracks.filter((x) => !/^(cloak|robe|lantern)/.test(x.name)).map((x) => { if (x.name !== 'hips.position') return x; const y = x.clone(); y.values = Float32Array.from(x.values, (v) => v * k); return y; }); return new THREE.AnimationClip(clip.name, clip.duration, t); }
const CALLER_ALIAS = { idle: 'lurk_idle', walk: 'lurk_walk', run: 'lurk_run', sprint: 'lurk_run', attack1: 'lurk_reach', stagger: 'lurk_stun', hit: 'lurk_stun' };
const TEX = '/realms/materials/';
async function material(assets, key) {
  const [set, params, bump, nrm] = SETS[key], t = (n, k, srgb) => assets.texture(`${TEX}${n}/${k}.webp`, { srgb, repeat: true }), [map, normalMap, orm] = await Promise.all([t(set, 'basecolor', true), t(nrm || set, 'normal', false), t(set, 'orm', false)]);
  return new THREE.MeshStandardMaterial({ name: key, map, normalMap, normalScale: new THREE.Vector2(bump, -bump), roughnessMap: orm, metalnessMap: params.metalness ? orm : null, vertexColors: true, side: THREE.DoubleSide, ...params });
}
export async function buildCharacter(assets, id) {
  const [base, variant] = id.split(':'); if (variant) { const [g, iron, cloth] = await Promise.all([assets.gltf(`/realms/characters/${base}.glb`), material(assets, 'iron'), material(assets, 'cloth')]); return buildVariant(g, base, variant, { iron, cloth }); }
  const c = CAST[id]; if (!c) throw new Error('No JS character ' + id); const list = await Promise.all(c.sets.map((s) => material(assets, s))), mats = { ...Object.fromEntries(c.sets.map((s, i) => [s, list[i]])), glow: glow(...c.glow), ...c.extra?.() };
  // a breath of self-light keeps bosses readable in halls lit only by windows
  for (const [k, [col, i]] of Object.entries(c.fill || {})) { const m = mats[k]; m.emissive.set(col); m.emissiveMap = m.map; m.emissiveIntensity = i; }
  const g = c.make(c.rig ? c.rig() : humanoid(), mats); if (c.adapt) { g.rig.adapt = c.adapt; g.rig.alias = CALLER_ALIAS; } return g;
}
