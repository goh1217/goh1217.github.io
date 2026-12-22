// Runtime half of art/scripts/lib/bake.py: Cycles lightmaps on uv1 with a directional map (normal maps react to baked light, baked
// highlights on glossy surfaces) and irradiance probe grids for characters / moving props.
//   const lm = await loadBaked(ctx.assets, '/realms/x/env_lm.json');  applyBaked(gltf.scene, lm);          // needs userData.lightmap (exported)
//   const probes = new ProbeGrid(await ctx.assets.json('/realms/x/env_probes.json')); probes.attach(hero.object); // then probes.update(dt) per frame
import * as THREE from 'three';

export async function loadBaked(assets, manifestUrl) {
  const base = manifestUrl.slice(0, manifestUrl.lastIndexOf('/') + 1), man = await assets.json(manifestUrl), atlases = {};
  await Promise.all(man.atlases.map(async (a, i) => { atlases[`${man.name}_lm${i}`] = { range: a.range, map: await assets.lightmap(base + a.file), dir: a.dir ? await assets.texture(base + a.dir, { srgb: false, channel: 1 }) : null }; }));
  return { ...man, atlases, uniforms: { pqBakeSpec: { value: 1 }, pqBakeGain: { value: new THREE.Color(1, 1, 1) } } };
}
/** intensity multiplies the bake. baked.uniforms.pqBakeGain (Color) can be animated at run time, e.g. lights out = (.1,.1,.12). */
export function applyBaked(root, baked, { intensity = 1, ao = 0.55, filter } = {}) {
  const cache = new Map(); let n = 0;
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry.attributes.uv1 || (filter && !filter(o))) return;
    let p = o, key; while (p && !(key = p.userData.lightmap)) p = p.parent; const at = key && baked.atlases[key]; if (!at) return;
    const conv = (m) => {
      if (!m.isMeshStandardMaterial) return m; const id = m.uuid + key; if (cache.has(id)) return cache.get(id);
      const c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; c.lightMap = at.map; c.lightMapIntensity = Math.PI * at.range * intensity; c.aoMapIntensity = m.aoMapIntensity * ao; patch(c, at.dir, baked.uniforms); cache.set(id, c); return c;
    };
    o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material); n++;
  });
  return n;
}
const IRR = 'vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapIntensity;';
function patch(m, dir, uniforms) {
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey?.bind(m);
  m.onBeforeCompile = (s, r) => {
    prev?.call(m, s, r); Object.assign(s.uniforms, uniforms, { pqDirMap: { value: dir } });
    const chunk = THREE.ShaderChunk.lights_fragment_maps.replace(IRR, `${IRR}
      lightMapIrradiance *= pqBakeGain;
      ${dir ? `#ifdef USE_NORMALMAP_TANGENTSPACE
        vec3 pqG = (texture2D(pqDirMap, vLightMapUv).rgb - 0.5) * 4.0;
        lightMapIrradiance *= clamp(1.0 + dot(pqG, normalize(mapN) - vec3(0.0, 0.0, 1.0)), 0.12, 2.6);
        #ifdef RE_IndirectSpecular
        { vec3 pqL = normalize(tbn * vec3(pqG.xy, max(pqG.z, 0.35))); PhysicalMaterial pqM = material; pqM.roughness = max(pqM.roughness, 0.24);
          vec3 pqS = BRDF_GGX(pqL, geometryViewDir, geometryNormal, pqM) * saturate(dot(geometryNormal, pqL) * 4.0);
          reflectedLight.directSpecular += lightMapIrradiance * pqBakeSpec * smoothstep(0.6, 1.25, length(pqG)) * min(pqS, vec3(1.5)); }
        #endif
      #endif` : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D pqDirMap; uniform float pqBakeSpec; uniform vec3 pqBakeGain;').replace('#include <lights_fragment_maps>', chunk);
  };
  m.customProgramCacheKey = () => `${prevKey?.() ?? ''}|pqbake${dir ? 1 : 0}`; m.needsUpdate = true;
}

/** Ambient-cube grid from bake_probes(). Replaces scene.environment's diffuse on attached objects so they sit in the baked light. */
export class ProbeGrid {
  constructor(j) { this.j = j; this.items = []; }
  /** six linear colours [+x,-x,+y,-y,+z,-z] (irradiance / pi) at a world position, trilinear; black probes inside walls are ignored */
  sample(pos, out = new Float32Array(18)) {
    const { origin: o, step, nx, nz, heights: H, data: D } = this.j, fx = THREE.MathUtils.clamp((pos.x - o[0]) / step, 0, nx - 1.001), fz = THREE.MathUtils.clamp((o[2] - pos.z) / step, 0, nz - 1.001);
    let h = 0; while (h < H.length - 2 && pos.y > H[h + 1]) h++; const fy = H.length > 1 ? THREE.MathUtils.clamp((pos.y - H[h]) / (H[h + 1] - H[h]), 0, 1) : 0, ix = Math.max(0, fx | 0), iz = Math.max(0, fz | 0), tx = fx - ix, tz = fz - iz; out.fill(0); let W = 0;
    for (let c = 0; c < 8; c++) {
      const a = c & 1, b = (c >> 1) & 1, d = c >> 2; const w0 = (a ? tx : 1 - tx) * (b ? tz : 1 - tz) * (d ? fy : 1 - fy); if (w0 < 1e-4) continue;
      const i = (Math.min(h + d, H.length - 1) * nz * nx + Math.min(iz + b, nz - 1) * nx + Math.min(ix + a, nx - 1)) * 18; let s = 0; for (let k = 0; k < 18; k++) s += D[i + k]; const w = s < 1e-3 ? w0 * 1e-3 : w0; W += w; for (let k = 0; k < 18; k++) out[k] += D[i + k] * w;
    }
    for (let k = 0; k < 18; k++) out[k] /= W || 1; return out;
  }
  attach(object, { offset = 1, gain = 1 } = {}) {
    const it = { object, offset, gain, u: { value: Array.from({ length: 6 }, () => new THREE.Vector3()) }, first: true };
    object.traverse((o) => { if (!o.isMesh) return; const f = (m) => { if (!m.isMeshStandardMaterial) return m; const c = m.clone(), prev = m.onBeforeCompile, pk = m.customProgramCacheKey?.bind(m); c.onBeforeCompile = (s, r) => { prev?.call(m, s, r); s.uniforms.pqProbe = it.u; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 pqProbe[6];').replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      #ifdef RE_IndirectDiffuse
      { vec3 n = inverseTransformDirection(geometryNormal, viewMatrix), q = n * n; iblIrradiance = vec3(0.0);
        vec3 e = q.x * (n.x > 0.0 ? pqProbe[0] : pqProbe[1]) + q.y * (n.y > 0.0 ? pqProbe[2] : pqProbe[3]) + q.z * (n.z > 0.0 ? pqProbe[4] : pqProbe[5]); irradiance += e * PI;
        #ifdef RE_IndirectSpecular
        radiance *= clamp(dot(e, vec3(0.7)) * 3.0, 0.0, 1.0);
        #endif
      }
      #endif`); }; c.customProgramCacheKey = () => `${pk?.() ?? ''}|pqprobe`; return c; }; o.material = Array.isArray(o.material) ? o.material.map(f) : f(o.material); });
    this.items.push(it); return it;
  }
  update(dt = 0.016) {
    for (const it of this.items) { it.object.getWorldPosition(P); P.y += it.offset; const a = this.sample(P, S), k = it.first ? 1 : 1 - Math.exp(-dt * 8); it.first = false; for (let i = 0; i < 6; i++) it.u.value[i].lerp(V.fromArray(a, i * 3).multiplyScalar(it.gain), k); }
  }
}
const P = new THREE.Vector3(), V = new THREE.Vector3(), S = new Float32Array(18);
