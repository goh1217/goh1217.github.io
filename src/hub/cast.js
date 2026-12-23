// The owner's characters, staged and streamed. You can talk to everyone from the first second; their models arrive nearest first.
import * as THREE from 'three';
import { CharacterAnimator, dampAngle, wrapAngle, damp } from '../engine/index.js';
import { NPCS, STATUE } from '../config/world.js';
import { placeOf } from './layout.js';
import { CLIPS } from './env.js';
// Light copies made by build-cast.mjs, by file name. A model without one (a recast in world.js) loads from public/models instead.
const LIGHT = Object.fromEntries(Object.entries(import.meta.glob('./cast/*.glb', { query: '?url', import: 'default', eager: true })).map(([k, v]) => [k.split('/').pop(), v]));

let draco = null;
async function original(url) { // originals are Draco-compressed; the decoder is only fetched if one is needed
  draco ||= (async () => { const [{ GLTFLoader }, { DRACOLoader }, js, wasm] = await Promise.all([import('three/examples/jsm/loaders/GLTFLoader.js'), import('three/examples/jsm/loaders/DRACOLoader.js'), import('three/examples/jsm/libs/draco/gltf/draco_wasm_wrapper.js?url'), import('three/examples/jsm/libs/draco/gltf/draco_decoder.wasm?url')]); const man = new THREE.LoadingManager().setURLModifier((u) => (u.endsWith('draco_wasm_wrapper.js') ? js.default : u.endsWith('draco_decoder.wasm') ? wasm.default : u)); return new GLTFLoader().setDRACOLoader(new DRACOLoader(man).setDecoderPath('/draco/')); })();
  return (await draco).loadAsync(url);
}
/** Feet on the plinth, scaled to heightHint. */
function normalise(scene, height) { scene.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(scene), s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3()), k = height / (s.y || 1), g = new THREE.Group(), w = new THREE.Group(); w.add(scene); w.scale.setScalar(k); w.position.set(-c.x * k, -b.min.y * k, -c.z * k); g.add(w); return g; }

function nameplate(text, accent) { const c = document.createElement('canvas'); c.width = 512; c.height = 112; const g = c.getContext('2d'); g.textAlign = 'center'; g.shadowColor = '#000'; g.shadowBlur = 12; g.fillStyle = '#f3ead6'; g.font = "400 52px 'Palatino Linotype', Palatino, Georgia, serif"; g.fillText(text, 256, 64, 490); g.shadowBlur = 0; g.fillStyle = accent; g.fillRect(206, 88, 100, 4); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, opacity: 0 })); m.scale.set(1.9, 0.415, 1); m.renderOrder = 24; return m; }

export class Cast {
  list = []; busy = 0; dead = false;
  constructor(ctx, M, world, lantern) {
    this.ctx = ctx; this.M = M; let extra = 0;
    for (const n of [...NPCS, { ...STATUE, statue: true }]) {
      const known = placeOf(n.id, extra), p = known; if (!n.statue && Math.hypot(p.x, p.z) < 11 && n.id !== 'guide') extra++; const y = n.statue ? 1.17 : 0.15, root = new THREE.Group(); root.position.set(p.x, y, p.z); root.rotation.y = p.yaw; ctx.scene.add(root);
      const wisp = new THREE.Sprite(new THREE.SpriteMaterial({ map: lantern.tex, color: new THREE.Color(n.accent || '#ffd59a').multiplyScalar(1.6), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false })); wisp.scale.setScalar(1.5); wisp.position.y = n.statue ? 1 : 1.3; root.add(wisp);
      const tag = nameplate(n.name, n.accent || '#d9b56a'); tag.position.set(p.x, y + (n.heightHint || 2.2) + 0.32, p.z); ctx.scene.add(tag);
      if (!n.statue) world.addCylinder([p.x, 0.15, p.z], n.id === 'guide' ? 1.1 : 0.55, 2, 'stone', 10); if (!n.statue) world.addCylinder([p.x, 0, p.z], n.id === 'guide' ? 1.7 : 1.35, 0.15, 'stone', 24);
      this.list.push({ id: n.id, npc: n, root, wisp, tag, pos: new THREE.Vector3(p.x, 0, p.z), yaw: p.yaw, home: p.yaw, state: 'waiting', reach: n.statue ? 3.1 : n.id === 'guide' ? 3.3 : 2.7, statue: !!n.statue, tall: n.heightHint || 2.2 });
    }
  }
  get(id) { return this.list.find((c) => c.id === id); }
  async #model(c) {
    const { ctx } = this, n = c.npc;
    if (n.model) { const f = decodeURIComponent(n.model.split('/').pop()); let g; try { if (!LIGHT[f]) throw new Error('no light copy'); g = await ctx.assets.gltf(LIGHT[f]); } catch { g = await original(n.model); } const m = normalise(g.scene, c.tall); m.rotation.y = n.yaw || 0; return m; }
    // the two without a file: the Keeper from src/characters, the Forgemaster from this folder. Both use the shared skeleton and clips.
    const smith = n.id === 'forgemaster' && (await import('./forgemaster.js')).forgemaster(this.M), [g, clips, meta] = await Promise.all([smith || ctx.assets.gltf('/realms/characters/keeper.glb'), ctx.assets.gltf(CLIPS), ctx.assets.json('/realms/characters/anims.json')]);
    const a = new CharacterAnimator(g, { clone: false, clips: [clips], meta }); c.idle = smith ? 'idle' : 'keeper_idle'; a.play(c.idle, { loop: true }); a.update(0.3); a.root.scale.setScalar(c.tall / (smith ? 2.24 : 2.3)); c.anim = a; return a.root;
  }
  async #load(c) {
    c.state = 'loading'; this.busy++; const { ctx } = this, t0 = performance.now(); let t1 = 0, t2 = 0;
    try {
      const m = await this.#model(c); t1 = performance.now(); if (this.dead) return; const tex = new Set(); m.traverse((o) => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; for (const x of [o.material].flat()) for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) if (x[k]) tex.add(x[k]); if (c.statue) for (const x of [o.material].flat()) { x.envMapIntensity = 1.2; } });
      for (const t of tex) { ctx.renderer.initTexture(t); await new Promise((r) => setTimeout(r, 24)); if (this.dead) return; }
      t2 = performance.now(); const pl = ctx.ui.host.pipeline, r = ctx.renderer, keep = r.getRenderTarget(); r.setRenderTarget(pl.scene); const mats = [...r.compile(m, ctx.camera, ctx.scene)], end = performance.now() + 4000; r.setRenderTarget(keep); // not compileAsync: it throws if we leave and dispose the materials while it polls
      while (performance.now() < end && mats.some((x) => r.properties.get(x).currentProgram?.isReady() === false)) { await new Promise((q) => setTimeout(q, 20)); if (this.dead) return; }
      c.root.add(m); c.model = m; c.state = 'here'; c.ms = [t1 - t0, t2 - t1, performance.now() - t2].map(Math.round); ctx.fx.particles('motes', c.root.position.clone().setY(c.root.position.y + 1.1), { count: 14 });
    } catch (e) { console.warn('[hub] could not load', c.id, e.message || e); c.state = 'absent'; } finally { this.busy--; }
  }
  update(dt, t, hero, talking, speaker = null) {
    if (!this.busy && t > 0.6 && !this.dead) { const next = this.list.filter((c) => c.state === 'waiting').sort((a, b) => a.pos.distanceToSquared(hero) - b.pos.distanceToSquared(hero))[0]; if (next) this.#load(next); }
    for (const c of this.list) {
      const dx = hero.x - c.pos.x, dz = hero.z - c.pos.z, d = Math.hypot(dx, dz), here = c.state === 'here'; c.dist = d; c.wisp.material.opacity = damp(c.wisp.material.opacity, here ? 0 : 0.75 + 0.2 * Math.sin(t * 2 + c.pos.x), 3, dt); c.wisp.visible = c.wisp.material.opacity > 0.02; const show = c.hidden ? 0 : talking ? 0 : d < 7 ? 1 : d < 12 ? 0.4 : 0; c.tag.material.opacity = damp(c.tag.material.opacity, show, 6, dt); c.tag.visible = c.tag.material.opacity > 0.02;
      if (c.statue) continue; const want = d < 5.5 ? Math.atan2(dx, dz) : c.home; c.yaw = Math.abs(wrapAngle(want - c.yaw)) > 0.01 ? dampAngle(c.yaw, want, 3.5, dt) : c.yaw; c.root.rotation.y = c.yaw;
      if (c.anim) { const want = speaker === c.id && c.anim.has('talk') ? 'talk' : c.idle; if (c.clip !== want) c.anim.play((c.clip = want), { loop: true, fade: 0.35 }); if (d < 24) c.anim.update(dt); } else if (c.model) { const s = Math.sin(t * 1.5 + c.pos.x); c.model.scale.y = (c.sy ??= c.model.scale.y) * (1 + 0.005 * s); }
    }
  }
  /** Move someone (the Keeper steps up to the dais for the finale). */
  move(id, x, z, yaw, y = 0) { const c = this.get(id); if (!c) return; c.pos.set(x, 0, z); c.root.position.set(x, y, z); c.tag.position.set(x, y + c.tall + 0.32, z); c.home = c.yaw = yaw; }
  dispose() { this.dead = true; for (const c of this.list) c.anim?.dispose(); }
}
