// Skinned character playback: crossfades, a masked upper-body layer, clip events and stride-synced locomotion.
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { characterUrl } from '../characters/switch.js';
import { approachAngle, clamp, smoothstep, disposeTree } from './util.js';
const LOWER = /^(root|hips|thigh|shin|foot|toe|cloak|robe)/i;

export class CharacterAnimator {
  /** gltf: {scene, animations} (cloned unless opts.clone === false). opts.clips: extra gltfs or clip arrays (e.g. anims.glb). opts.meta: anims.json */
  constructor(gltf, { clone = true, clips = [], meta = {}, shadows = true } = {}) {
    this.root = new THREE.Group(); this.model = clone ? cloneSkinned(gltf.scene) : gltf.scene; this.root.add(this.model); this.owns = !clone; this.mixer = new THREE.AnimationMixer(this.model); this.meta = meta.clips || meta;
    this.bones = {}; this.clips = {}; this.base = []; this.upper = []; this.events = []; this.loco = null; this.current = null; this.phase = 0;
    this.model.traverse((o) => { if (o.name) this.bones[o.name] ??= o; if (o.isMesh) { o.castShadow = o.receiveShadow = shadows; if (o.isSkinnedMesh) o.frustumCulled = false; } });
    // gltf.rig comes from JS-built characters: stride = body scale, own = brings all its clips, adapt/alias = retarget shared clips
    const rig = gltf.rig || {}; this.strideScale = rig.stride || 1; this.weapon = rig.weapon || null; this.post = rig.post?.(this) || null; if (rig.meta) this.meta = rig.own ? rig.meta : { ...this.meta, ...rig.meta };
    for (const src of rig.own ? [gltf] : [gltf, ...clips]) for (const c of src.animations || src) this.addClip(rig.adapt ? rig.adapt(c) : c);
    if (rig.alias) { this.meta = { ...this.meta }; for (const [a, b] of Object.entries(rig.alias)) if (this.clips[b]) { this.clips[a] = new THREE.AnimationClip(a, this.clips[b].duration, this.clips[b].tracks); this.meta[a] = this.meta[b]; } }
  }
  addClip(c) { const tracks = c.tracks.filter((t) => this.bones[THREE.PropertyBinding.parseTrackName(t.name).nodeName]); this.clips[c.name] = tracks.length === c.tracks.length ? c : new THREE.AnimationClip(c.name, c.duration, tracks); }
  has(name) { return !!this.clips[name]; }
  duration(name) { return this.clips[name]?.duration ?? 0; }
  bone(name) { return this.bones[name] || null; }
  attach(boneName, obj) { (this.bones[boneName] || this.model).add(obj); return obj; }
  /** Hit window from anims.json as [start,end] seconds, or a fallback fraction of the clip. */
  window(name, fallback = [0.35, 0.5]) { const m = this.meta[name], w = m?.hit || m?.hitWindow || m?.window; return w ? [...w] : fallback.map((f) => f * this.duration(name)); }
  /** Play a one-shot or loop. opts: fade (s), speed, loop, layer:'base'|'upper', from (s), force (restart), hold (keep last pose), onEnd */
  play(name, { fade = 0.14, speed = 1, loop, layer = 'base', from = 0, force = false, hold = true, onEnd = null } = {}) {
    const list = layer === 'upper' ? this.upper : this.base, clip = this.clips[name]; if (!clip) { if (!this.warned?.[name]) { (this.warned ||= {})[name] = 1; console.warn('[animator] no clip', name); } onEnd && queueMicrotask(onEnd); return null; }
    loop ??= this.meta[name]?.loop ?? /idle|walk|run|sprint|strafe|glide|climb|fall|block$|lurk/.test(name);
    let e = list.find((x) => x.name === name && !x.loco); if (layer === 'base') { this.loco = null; }
    if (e && e.target === 1 && !force && (loop || !e.ended)) { e.speed = speed; return e; }
    if (e && e.w > 0.4 && !loop) { list.splice(list.indexOf(e), 1); const ghost = this.#entry(name, layer, true); ghost.action.time = e.time; Object.assign(ghost, { w: e.w, time: e.time, target: 0, rate: 1 / fade, speed: 0 }); list.push(ghost); this.#free(e); e = null; } // restart: fade from the old pose
    if (!e) { e = this.#entry(name, layer); list.push(e); }
    Object.assign(e, { time: from, prev: from - 1e-4, speed, loop, onEnd, hold, ended: false, target: 1, rate: fade > 0 ? 1 / fade : 1e6, fired: 0 });
    for (const x of list) if (x !== e) { x.target = 0; x.rate = fade > 0 ? 1 / fade : 1e6; }
    if (layer === 'base') this.current = e; else this.currentUpper = e; return e;
  }
  /** Fade the upper layer out. */
  stopUpper(fade = 0.18) { for (const x of this.upper) { x.target = 0; x.rate = 1 / fade; } this.currentUpper = null; }
  /** True while a one-shot is still running. */
  playing(name) { const c = this.current, u = this.currentUpper; return (c?.name === name && !c.ended) || (u?.name === name && !u.ended) || false; }
  get time() { return this.current?.time ?? 0; }
  /** fn runs when `clip` passes t seconds (or 'end') on any play. Returns off(). */
  onEvent(clip, t, fn) { const e = { clip, t: t === 'end' ? Infinity : t, fn }; this.events.push(e); return () => { this.events = this.events.filter((x) => x !== e); }; }
  /**
   * Blend idle/walk/run/sprint/strafe by speed with feet locked to the ground speed. Call every tick while no one-shot owns the body.
   * local: {x,z} velocity in character space (z forward) or a number. names maps roles to clips.
   */
  locomotion(local, { names = {}, fade = 0.16, walk = 1.9, run = 5, sprint = 7.2 } = {}) {
    const v = typeof local === 'number' ? { x: 0, z: local } : local, N = { idle: 'idle', walk: 'walk', run: 'run', sprint: 'sprint', strafeL: 'strafeL', strafeR: 'strafeR', ...names };
    if (!this.loco) { this.loco = { set: {} }; this.current = null; for (const x of this.base) { x.target = 0; x.rate = 1 / fade; } }
    const sp = Math.hypot(v.x, v.z), side = sp > 0.1 ? Math.min(1, Math.abs(v.x) / sp) ** 1.5 : 0, w = {}; this.loco.dir = v.z < -0.3 * sp ? -1 : 1; this.loco.speed = sp;
    const mv = smoothstep(0.1, walk * 0.6, sp); w.idle = 1 - mv; const r = smoothstep(walk * 1.05, run * 0.92, sp), s = this.clips[N.sprint] ? smoothstep(run * 1.08, sprint * 0.96, sp) : 0; const hasSide = this.clips[N.strafeL]; const f = hasSide ? 1 - side : 1;
    w.walk = mv * (1 - r) * f; w.run = mv * r * (1 - s) * f; w.sprint = mv * s * f; if (hasSide) w[v.x > 0 ? 'strafeL' : 'strafeR'] = mv * side; // +x is the character's left when facing +Z
    for (const k in N) { let e = this.loco.set[k]; const t = w[k] || 0; if (!e) { if (t < 0.001 || !this.clips[N[k]]) continue; e = this.base.find((x) => x.loco === k) || this.#entry(N[k], 'base'); e.loco = k; if (!this.base.includes(e)) this.base.push(e); this.loco.set[k] = e; e.loop = true; } e.target = t; e.rate = 1 / fade; }
  }
  #entry(name, layer, ghost = false) {
    let clip = this.clips[name]; if (layer === 'upper') clip = (this.masked ||= {})[name] ||= new THREE.AnimationClip(name + ':upper', clip.duration, clip.tracks.filter((t) => !LOWER.test(THREE.PropertyBinding.parseTrackName(t.name).nodeName)));
    if (ghost) clip = clip.clone(); const action = this.mixer.clipAction(clip); action.enabled = true; action.setLoop(THREE.LoopRepeat, Infinity); action.zeroSlopeAtStart = action.zeroSlopeAtEnd = false; action.play(); action.timeScale = 0; action.weight = 0; return { name, action, w: 0, target: 1, rate: 8, time: 0, prev: 0, speed: 1, layer, ghost };
  }
  #free(e) { e.action.stop(); if (e.ghost) this.mixer.uncacheClip(e.action.getClip()); }
  update(dt) {
    // locomotion phase: advance by distance over stride so feet never skate
    if (this.loco) {
      let stride = 0, tot = 0; for (const [k, e] of Object.entries(this.loco.set)) if (k !== 'idle' && e.w > 0) { const d = this.meta[e.name]?.stride || { walk: 1.5, run: 2.6, sprint: 3.4, strafeL: 1.4, strafeR: 1.4 }[k]; stride += d * e.w; tot += e.w; }
      if (tot > 0.01) { const p0 = this.phase; this.phase += clamp((this.loco.speed * dt) / ((stride / tot) * this.strideScale), 0, 0.2) * this.loco.dir; if (Math.floor(p0 * 2) !== Math.floor(this.phase * 2) && this.loco.speed > 0.4) this.onFootstep?.(Math.floor(this.phase * 2) & 1, this.loco.speed); }
    }
    for (const list of [this.base, this.upper]) {
      for (let i = list.length - 1; i >= 0; i--) {
        const e = list[i], d = this.clips[e.name].duration, st = e.rate * dt; e.w = e.w < e.target ? Math.min(e.target, e.w + st) : Math.max(e.target, e.w - st);
        if (e.w <= 0 && e.target <= 0 && !(e.loco && this.loco)) { this.#free(e); list.splice(i, 1); continue; }
        if (e.loco && e.loco !== 'idle') e.time = (((this.phase % 1) + 1) % 1) * d; else {
          e.prev = e.time; e.time += e.speed * dt; let wrapped = false;
          if (e.loop) { if (e.time >= d) { e.time %= d; wrapped = true; } } else if (e.time >= d) e.time = d - 1e-4;
          if (e.target > 0) { for (const v of this.events) if (v.clip === e.name && v.t !== Infinity && (wrapped ? v.t > e.prev || v.t <= e.time : v.t > e.prev && v.t <= e.time)) v.fn(e); }
          if (!e.loop && e.time >= d - 2e-4 && !e.ended) { e.ended = true; for (const v of this.events) if (v.clip === e.name && v.t === Infinity) v.fn(e); const cb = e.onEnd; e.onEnd = null; if (e.layer === 'upper' && e.target > 0 && !e.hold) this.stopUpper(); if (e.target > 0) cb?.(); }
        }
        e.action.time = Math.min(e.time, d - 1e-4);
      }
    }
    const sum = this.base.reduce((s, e) => s + e.w, 0) || 1; for (const e of this.base) e.action.weight = e.w / sum;
    for (const e of this.upper) { const b = Math.min(smoothstep(0, 1, e.w), 0.9995); e.action.weight = b / (1 - b); } // mixer averages by weight, so this gives a true override
    this.post?.before(); this.mixer.update(0); this.post?.after(dt); // soles, fallen bodies, cloth and chain lag
  }
  /** Turn the root towards a yaw at up to `rate` rad/s. */
  face(yaw, dt, rate = 12) { this.root.rotation.y = approachAngle(this.root.rotation.y, yaw, rate * dt); }
  /** Brief white-hot or tinted flash on hit: call flash(0xffffff, 0.12) then update handles nothing else. */
  tint(color, amount) { this.model.traverse((o) => { if (!o.isMesh) return; for (const m of Array.isArray(o.material) ? o.material : [o.material]) { if (!m.emissive) continue; m.userData.e0 ??= m.emissive.clone(); m.userData.i0 ??= m.emissiveIntensity; if (amount > 0) { m.emissive.set(color); m.emissiveIntensity = amount; } else { m.emissive.copy(m.userData.e0); m.emissiveIntensity = m.userData.i0; } } }); }
  /** Give this instance its own materials (needed before tint() or dissolves on shared characters). */
  uniqueMaterials() { this.model.traverse((o) => { if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone(); }); return this; }
  /** Leaves the scene, so it frees what the scene's own clean-up will no longer find: bone textures, and the whole model unless it is a clone sharing one. */
  dispose() { this.mixer.stopAllAction(); this.mixer.uncacheRoot(this.model); if (this.owns) disposeTree(this.root); else this.model.traverse((o) => o.skeleton?.dispose()); this.root.removeFromParent(); }
}
/** Loads /realms/characters/<id>.glb with the shared clip set. Resolves to a new CharacterAnimator. Add characterAssets(id) to realm.assets to preload. */
export async function loadCharacter(ctx, id, { variant = null, ...opts } = {}) {
  const [g, a, m] = await Promise.all([ctx.assets.gltf(characterUrl(id, variant)), ctx.assets.gltf('/realms/characters/anims.glb').catch(() => null), ctx.assets.json('/realms/characters/anims.json').catch(() => ({}))]);
  return new CharacterAnimator(g, { clips: a ? [a] : [], meta: m, ...opts });
}
export const characterAssets = (...ids) => [...ids.map((i) => characterUrl(i)), '/realms/characters/anims.glb', '/realms/characters/anims.json'];
