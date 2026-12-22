// Asset cache with byte-accurate progress. One instance per realm; dispose() frees GPU memory.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { disposeTree } from './util.js';
import { builtCharacter } from '../characters/switch.js';

const ext = (u) => u.split('?')[0].split('.').pop().toLowerCase();
export class Assets {
  #cache = new Map(); #bytes = new Map(); #loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder); #ctrl = new AbortController();
  constructor(renderer) { this.renderer = renderer; this.anisotropy = Math.min(8, renderer?.capabilities.getMaxAnisotropy() ?? 1); }
  /** Preload a list of urls (glb, webp/png/jpg, json) or {url, optional, lightmap}. onProgress(0..1, label). Throws on the first missing non-optional file. */
  async preload(list, onProgress = () => {}) {
    const items = [...new Map(list.map((i) => (typeof i === 'string' ? { url: i } : i)).map((i) => [i.url, i])).values()]; if (!items.length) return onProgress(1, '');
    const part = items.map(() => ({ got: 0, total: 0, done: 0 })); const report = (l) => { let t = 0, g = 0; for (const p of part) { const w = p.total || 1.5e6; t += w; g += Math.min(p.got, w) * 0.85 + (p.done ? w * 0.15 : 0); } onProgress(Math.min(g / t, 1), l); };
    await Promise.all(items.map(async (it, i) => {
      try { if (!builtCharacter(it.url)) await this.#fetch(it.url, (got, total) => { part[i].got = got; part[i].total = total; report(it.url); }); const e = ext(it.url); await (e === 'glb' || e === 'gltf' ? this.gltf(it.url) : e === 'json' ? this.json(it.url) : it.lightmap || /lightmap|_lm\b/i.test(it.url) ? this.lightmap(it.url) : this.texture(it.url)); } catch (err) { if (!it.optional) throw err; console.warn('[assets] optional file missing', it.url); }
      part[i].done = 1; part[i].got = part[i].total || 1.5e6; report(it.url);
    }));
  }
  #fetch(url, onBytes) {
    if (!this.#bytes.has(url)) this.#bytes.set(url, (async () => {
      for (let attempt = 0; ; attempt++) try {
        const r = await fetch(url, { signal: this.#ctrl.signal }); if (!r.ok || (r.headers.get('content-type') || '').includes('text/html')) throw Object.assign(new Error(`Missing asset ${url} (${r.status})`), { fatal: r.status < 500 });
        const total = +r.headers.get('content-length') || 0; if (!onBytes || !r.body) return await r.arrayBuffer();
        const rd = r.body.getReader(), chunks = []; let got = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; chunks.push(value); got += value.length; onBytes(got, Math.max(total, got)); }
        const out = new Uint8Array(got); let o = 0; for (const c of chunks) { out.set(c, o); o += c.length; } return out.buffer;
      } catch (e) { if (e.fatal || e.name === 'AbortError' || attempt >= 2) throw e; await new Promise((r) => setTimeout(r, 400 * (attempt + 1))); }
    })());
    return this.#bytes.get(url);
  }
  #once(key, fn) { if (!this.#cache.has(key)) { const p = fn(); p.catch(() => this.#cache.delete(key)); this.#cache.set(key, p); } return this.#cache.get(key); }
  /** Parsed gltf, shared. Clone .scene if you need more than one (CharacterAnimator does). */
  gltf(url) { return this.#once(url, async () => { const js = builtCharacter(url); if (js) return (await import('../characters/build.js')).buildCharacter(this, js); const buf = await this.#fetch(url); this.#bytes.delete(url); const g = await this.#loader.parseAsync(buf, url.slice(0, url.lastIndexOf('/') + 1)); g.scene.traverse((o) => { if (o.isMesh) for (const m of [o.material].flat()) for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap']) if (m[k]) m[k].anisotropy = this.anisotropy; }); return g; }); }
  json(url) { return this.#once(url, async () => { const b = await this.#fetch(url); this.#bytes.delete(url); return JSON.parse(new TextDecoder().decode(b)); }); }
  /** opts: srgb (default true; false for normal/ORM), repeat [x,y] or true, flipY (default false = glTF convention) */
  texture(url, { srgb = true, repeat = false, flipY = false, channel = 0 } = {}) {
    return this.#once(`${url}|${srgb}|${repeat}|${flipY}|${channel}`, async () => {
      const b = await this.#fetch(url); const bmp = await createImageBitmap(new Blob([b]), { imageOrientation: flipY ? 'flipY' : 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
      const t = new THREE.Texture(bmp); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.channel = channel; t.anisotropy = this.anisotropy; if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; if (repeat !== true) t.repeat.set(...repeat); } t.needsUpdate = true; return t;
    });
  }
  /** sRGB-encoded lightmap sampled through uv1. Use with applyLightmap(). */
  lightmap(url) { return this.texture(url, { srgb: true, channel: 1 }); }
  async dispose() { this.#ctrl.abort(); const all = [...this.#cache.values()]; this.#cache.clear(); this.#bytes.clear(); for (const p of all) p.then((v) => { if (v?.isTexture) { v.dispose(); v.image?.close?.(); } else if (v?.scene) disposeTree(v.scene); }, () => {}); await Promise.allSettled(all); }
}
/**
 * Put a baked lightmap on every standard material below root that has uv1.
 * intensity 1 = the bake's own brightness (Cycles diffuse light without colour, divided by `range` before saving). Baked meshes stop
 * receiving diffuse environment light, and their reflections dim where the bake is dark, so interiors keep real blacks.
 */
export function applyLightmap(root, texture, { intensity = 1, range = 1, filter } = {}) {
  root.traverse((o) => { if (!o.isMesh || !o.geometry.attributes.uv1 || (filter && !filter(o))) return; for (const m of [o.material].flat()) { if (!m.isMeshStandardMaterial) continue; m.lightMap = texture; m.lightMapIntensity = Math.PI * intensity * range; m.needsUpdate = true; } });
}
