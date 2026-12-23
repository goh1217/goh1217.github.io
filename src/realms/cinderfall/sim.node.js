// Node harness: the real game code (player, foes, bosses, hazards, progress) with the renderer, sound and DOM stubbed out.
// Used by tools/verify/cinderfall.mjs and by balance runs. Never imported by the game itself.
import { registerHooks } from 'node:module';
import { builtCharacter } from '../../characters/switch.js';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const ENV = `import * as THREE from 'three'; export const envAssets = []; export async function buildEnv(ctx, L) { const movers = {}; for (const k in L.MOVERS) movers[k] = new THREE.Object3D(); let heat = 0; return { movers, group: new THREE.Group(), materials: {}, get heat() { return heat; }, setHeat(v) { heat = v; }, lampOn() {}, lightShrine() {}, update() {}, dispose() {} }; }`;
const HUD = `export class Hud { constructor() {} lowStamina() {} item() {} gain() {} setBoss() {} update() {} }`;
let hooked = false;
function hook() { if (hooked) return; hooked = true; registerHooks({ load(url, c, next) { if (/\.css$|\?worker$/.test(url)) return { format: 'module', source: 'export default class {}', shortCircuit: true }; if (url.endsWith('/cinderfall/env.js')) return { format: 'module', source: ENV, shortCircuit: true }; if (url.endsWith('/cinderfall/hud.js')) return { format: 'module', source: HUD, shortCircuit: true }; return next(url, c); }, resolve(s, c, next) { if (s.endsWith('?worker')) return { url: new URL(s, c.parentURL).href, shortCircuit: true }; return next(s, c); } }); }
const PUB = fileURLToPath(new URL('../../../public', import.meta.url)), files = new Map();
/** GLB without its textures and materials: node has no image decoder and the rules do not need one. */
async function glb(url) {
  if (!files.has(url)) files.set(url, (async () => {
    const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js'), { MeshoptDecoder } = await import('three/examples/jsm/libs/meshopt_decoder.module.js');
    const b = readFileSync(PUB + url), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n).toString()), rest = b.subarray(20 + n); for (const k of ['textures', 'images', 'samplers']) delete j[k]; j.materials = (j.materials || []).map((m) => ({ name: m.name })); for (const k of ['extensionsUsed', 'extensionsRequired']) if (j[k]) j[k] = j[k].filter((e) => /meshopt|quantization/.test(e));
    let s = JSON.stringify(j); while (Buffer.byteLength(s) % 4) s += ' '; const js = Buffer.from(s), head = Buffer.alloc(20); head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(20 + js.length + rest.length, 8); head.writeUInt32LE(js.length, 12); head.write('JSON', 16); const out = Buffer.concat([head, js, rest]);
    return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(out.buffer.slice(out.byteOffset, out.byteOffset + out.length), '');
  })()); return files.get(url);
}
const quiet = (over = {}) => new Proxy(over, { get: (t, k) => (k in t ? t[k] : k === 'then' ? undefined : () => quiet()), set: (t, k, v) => { t[k] = v; return true; } });

/** -> { g, ctx, realm, input, step(seconds, each), log, done } . save: initial run data */
export async function createSim({ difficulty = 'standard', run = null, storage = null } = {}) {
  hook(); const THREE = await import('three'), E = await import('../../engine/index.js'), realm = (await import('./index.js')).default;
  const log = [], store = new E.SaveStore(storage), time = new E.GameTime(), input = new E.Input({}), sim = { log, done: null, deaths: 0, toasts: 0 }; if (run) store.scope('cinderfall').set('run', run); input.active = true;
  let dying = null, choice = null; const say = (k) => (...a) => { log.push([+time.now.toFixed(2), k, ...a.filter((x) => typeof x === 'string')]); };
  const ctx = { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(58, 16 / 9, 0.08, 400), renderer: null, difficulty, save: store.scope('cinderfall'), saves: store, time, input, settings: {}, events: new E.Emitter(), touch: null, quality: { tier: 'low', particles: 0 }, debug: { enabled: true, god: false }, atmosphere: { set() {} }, track: (x) => x, sky: () => quiet(), sun: () => quiet(), player: null,
    assets: { gltf: async (u) => { const id = builtCharacter(u); if (id) return (await import('../../characters/build.js')).buildCharacter({ texture: async () => new THREE.Texture(), gltf: async (v) => glb(v) }, id); return (existsSync(PUB + u) ? glb(u) : Promise.reject(new Error('missing ' + u))); }, json: async (u) => JSON.parse(readFileSync(PUB + u)), texture: async () => new THREE.Texture() }, audio: quiet({ occluder: null }), fx: quiet(),
    ui: quiet({ host: { botting: true }, root: null, toast: say('toast'), title: say('title'), subtitle: say('say'), objective: say('goal'), prompt(t) { this.promptText = t; }, choice: (o) => new Promise((res) => { choice = { ...o, res: (i) => { choice = null; res(i); } }; sim.choice = choice; }), cancelChoice: () => { sim.choice = null; choice?.res(-1); } }),
    die: (o) => { if (!dying) { dying = { t: 0, ...o }; input.enabled = false; ctx.ui.cancelChoice(); sim.deaths++; log.push([+time.now.toFixed(2), 'die', o.cause, o.hint]); } }, complete: (r) => { sim.done = r; log.push([+time.now.toFixed(2), 'complete', r.rank]); }, exit() {} };
  const inst = await realm.create(ctx), g = inst.debug.g; inst.start(); Object.assign(sim, { g, ctx, inst, realm, input, store });
  const tick = () => { input.tick(1 / 60); const dt = time.advance(1 / 60); inst.update(dt, 1 / 60); if (dying && (dying.t += 1 / 60) >= dying.delay + dying.auto + 0.18) { sim.lastRespawn = dying.t; dying = null; input.enabled = true; input.reset(); inst.respawn(); } };
  sim.tick = tick; Object.defineProperty(sim, 'dying', { get: () => dying });
  /** each(sim) runs before every tick; return true to stop. Awaits now and then so async menus advance. */
  sim.step = async (s, each) => { const n = Math.round(s * 60); for (let i = 0; i < n; i++) { if (each?.(sim) === true) return true; tick(); if (i % 6 === 0) await null; } return false; };
  return sim;
}
