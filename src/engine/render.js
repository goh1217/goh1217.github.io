// Render pipeline: HDR scene -> half-res ground-truth-style AO -> bloom -> one grade pass (tone map, look, grain) -> SMAA.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';


export const TIERS = {
  low: { tier: 'low', pixelRatio: 1, maxPixels: 1.0e6, shadows: 1, shadowSize: 1024, shadowEvery: 2, ao: false, bloom: true, aa: 'fxaa', foliage: 0.4, particles: 0.45 },
  medium: { tier: 'medium', pixelRatio: 1, maxPixels: 1.6e6, shadows: 1, shadowSize: 1536, shadowEvery: 1, ao: true, bloom: true, aa: 'smaa', foliage: 0.7, particles: 0.75 },
  high: { tier: 'high', pixelRatio: 1.5, maxPixels: 2.4e6, shadows: 2, shadowSize: 2048, shadowEvery: 1, ao: true, bloom: true, aa: 'smaa', foliage: 1, particles: 1 },
};
export function detectTier(renderer) {
  if (matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900) return 'low';
  let g = ''; try { const gl = renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); g = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); } catch { /* blocked */ }
  if (/swiftshader|llvmpipe|software|basic render/i.test(g)) return 'low';
  if (/nvidia|geforce|rtx|gtx|radeon (rx|pro)|arc\b.*a\d|apple m\d/i.test(g)) return 'high';
  if (/intel|uhd|iris|vega|radeon.*graphics|mali|adreno/i.test(g)) return 'low';
  return 'medium';
}
/** Watches frame times and steps quality down when p95 stays above 22 ms: first resolution, then tier. */
export class AdaptiveQuality {
  #t = []; #settle = 0; scale = 1;
  constructor(tier, onChange, locked = false) { this.tier = tier; this.onChange = onChange; this.locked = locked; }
  get quality() { return { ...TIERS[this.tier], scale: this.scale }; }
  setTier(t, locked = true) { this.tier = t; this.scale = 1; this.locked = locked; this.reset(); this.onChange(this.quality); }
  reset() { this.#t = []; this.#settle = 1.5; }
  sample(ms) {
    if (this.#settle > 0) { this.#settle -= ms / 1000; return; } if (ms > 250) return; this.#t.push(ms); if (this.#t.length < 150) return;
    const s = [...this.#t].sort((a, b) => a - b); this.p95 = s[(s.length * 0.95) | 0]; this.p50 = s[s.length >> 1]; this.#t = this.#t.slice(75); if (this.locked || this.p95 <= 22 || this.p50 < 17.2) return;
    if (this.scale > 0.72) this.scale = this.scale > 0.86 ? 0.85 : 0.7; else if (this.tier !== 'low') { this.tier = this.tier === 'high' ? 'medium' : 'low'; this.scale = 0.85; } else if (this.scale > 0.6) this.scale = 0.58; else return;
    this.reset(); this.onChange(this.quality);
  }
}
const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const mat = (uniforms, fragmentShader, defines = {}) => new THREE.ShaderMaterial({ uniforms, defines, vertexShader: VS, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, fog: false });
const u = (v) => ({ value: v });
const half = (o = {}) => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, ...o });

/** Default look. Realms change it with ctx.fx.grade({...}); every key can be animated each frame. */
export const DEFAULT_GRADE = { exposure: 1, tonemap: 'aces', contrast: 1.04, saturation: 1.02, temperature: 0, lift: [0, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1], vignette: 0.28, grain: 0.022, aberration: 0.0012, bloom: 0.55, bloomThreshold: 1.0, bloomRadius: 0.7, ao: 1, aoRadius: 0.7, sharpen: 0.12, desaturate: 0 };

export class RenderPipeline {
  info = { calls: 0, triangles: 0 };
  constructor(container) {
    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance' }));
    r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.info.autoReset = false; r.setClearColor(0x000000, 1);
    r.domElement.className = 'pq-canvas'; r.domElement.tabIndex = -1; this.container = container; container.prepend(r.domElement);
    this.scene = half({ depthBuffer: true, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) }); this.scene.texture.name = 'pq.hdr';
    this.aoRT = half({ type: THREE.UnsignedByteType }); this.aoRT2 = this.aoRT.clone(); this.ldr = half({ type: THREE.UnsignedByteType }); this.mips = Array.from({ length: 6 }, () => half()); this.quad = new FullScreenQuad(); this.smaa = new SMAAPass(1, 1); this.smaa.renderToScreen = true;
    this.grade = { ...DEFAULT_GRADE }; this.dyn = { flash: new THREE.Color(0, 0, 0), flashA: 0, vignette: 0, aberration: 0, vignetteCol: new THREE.Color(0, 0, 0) };
    this.m = {
      ao: mat({ tDepth: u(null), uInv: u(new THREE.Matrix4()), uProj: u(new THREE.Matrix4()), uRes: u(new THREE.Vector2()), uFull: u(new THREE.Vector2()), uRadius: u(0.7) }, AO, { STEPS: 4 }),
      aoBlur: mat({ tAO: u(null), tDepth: u(null), uDir: u(new THREE.Vector2()), uNF: u(new THREE.Vector2()) }, AO_BLUR),
      down: mat({ tSrc: u(null), uTexel: u(new THREE.Vector2()), uFirst: u(0), uThreshold: u(1) }, DOWN), up: mat({ tSrc: u(null), uTexel: u(new THREE.Vector2()), uK: u(1) }, UP),
      final: mat({ tHdr: u(null), tBloom: u(null), tAO: u(null), tDepth: u(null), uNF: u(new THREE.Vector2()), uAO: u(1), uBloom: u(0.5), uExp: u(1), uCon: u(1), uSat: u(1), uTemp: u(0), uLift: u(new THREE.Vector3()), uGamma: u(new THREE.Vector3(1, 1, 1)), uGain: u(new THREE.Vector3(1, 1, 1)), uVig: u(0.3), uVigCol: u(new THREE.Color(0, 0, 0)), uGrain: u(0.03), uAb: u(0.001), uFlash: u(new THREE.Color()), uFlashA: u(0), uTime: u(0), uRes: u(new THREE.Vector2()), uSharp: u(0), uAgx: u(0) }, FINAL),
      fxaa: mat({ tSrc: u(null), uTexel: u(new THREE.Vector2()) }, FXAA),
    };
    this.m.up.blending = THREE.CustomBlending; this.m.up.blendSrc = THREE.OneFactor; this.m.up.blendDst = THREE.OneFactor; this.m.up.transparent = true;
    this.frame = 0; this.setQuality(TIERS.medium);
    this.ro = new ResizeObserver(() => { this.dirty = true; }); this.ro.observe(container);
  }
  setQuality(q) { this.q = q; const t = q.shadows > 1 ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap; if (this.renderer.shadowMap.type !== t && !this.warm) this.renderer.shadowMap.type = t; this.dirty = true; }
  #resize(camera) {
    this.dirty = false; const w = Math.max(this.container.clientWidth, 2), h = Math.max(this.container.clientHeight, 2); let pr = Math.min(devicePixelRatio || 1, this.q.pixelRatio); pr = Math.min(pr, Math.sqrt(this.q.maxPixels / (w * h))) * (this.q.scale ?? 1); this.pr = pr;
    const W = (this.W = Math.max(2, Math.round(w * pr))), H = (this.H = Math.max(2, Math.round(h * pr))); this.renderer.setPixelRatio(1); this.renderer.setSize(W, H, false); this.scene.setSize(W, H); this.ldr.setSize(W, H); const aw = Math.ceil(W / 2), ah = Math.ceil(H / 2); this.aoRT.setSize(aw, ah); this.aoRT2.setSize(aw, ah); let mw = W, mh = H; for (const m of this.mips) { mw = Math.max(2, mw >> 1); mh = Math.max(2, mh >> 1); m.setSize(mw, mh); } this.smaa.setSize(W, H); this.aspect = w / h; camera.aspect = this.aspect; camera.updateProjectionMatrix();
  }
  #pass(material, target) { this.quad.material = material; this.renderer.setRenderTarget(target); this.quad.render(this.renderer); }
  render(scene, camera, dt = 0) {
    const r = this.renderer, g = this.grade, q = this.q, d = this.dyn, m = this.m; if (this.dirty) this.#resize(camera); if (Math.abs(camera.aspect - this.aspect) > 1e-3) { camera.aspect = this.aspect; camera.updateProjectionMatrix(); }
    r.info.reset(); this.time = ((this.time || 0) + dt) % 64; this.frame++; r.setRenderTarget(this.scene); r.clear(); r.render(scene, camera); this.info = { calls: r.info.render.calls, triangles: r.info.render.triangles, geometries: r.info.memory.geometries, textures: r.info.memory.textures, programs: r.info.programs?.length };
    const nf = m.final.uniforms.uNF.value.set(camera.near, camera.far), depth = this.scene.depthTexture, f = m.final.uniforms, useAO = q.ao && g.ao > 0;
    if (useAO) { const a = m.ao.uniforms; a.tDepth.value = depth; a.uInv.value.copy(camera.projectionMatrixInverse); a.uProj.value.copy(camera.projectionMatrix); a.uRes.value.set(this.aoRT.width, this.aoRT.height); a.uRadius.value = g.aoRadius; a.uFull.value.set(this.W, this.H); this.#pass(m.ao, this.aoRT); const b = m.aoBlur.uniforms; b.tDepth.value = depth; b.uNF.value.copy(nf); b.tAO.value = this.aoRT.texture; b.uDir.value.set(1 / this.aoRT.width, 0); this.#pass(m.aoBlur, this.aoRT2); b.tAO.value = this.aoRT2.texture; b.uDir.value.set(0, 1 / this.aoRT.height); this.#pass(m.aoBlur, this.aoRT); }
    if (q.bloom && g.bloom > 0) { const n = q.tier === 'low' ? 4 : 6, D = m.down.uniforms, Up = m.up.uniforms; let src = this.scene; for (let i = 0; i < n; i++) { D.tSrc.value = src.texture; D.uTexel.value.set(1 / src.width, 1 / src.height); D.uFirst.value = i ? 0 : 1; D.uThreshold.value = g.bloomThreshold; this.#pass(m.down, this.mips[i]); src = this.mips[i]; } const ac = r.autoClear; r.autoClear = false; for (let i = n - 1; i > 0; i--) { Up.tSrc.value = this.mips[i].texture; Up.uTexel.value.set(1 / this.mips[i].width, 1 / this.mips[i].height); Up.uK.value = g.bloomRadius; this.#pass(m.up, this.mips[i - 1]); } r.autoClear = ac; f.tBloom.value = this.mips[0].texture; f.uBloom.value = g.bloom * 0.12; } else { f.uBloom.value = 0; f.tBloom.value = this.mips[5].texture; }
    f.tHdr.value = this.scene.texture; f.tAO.value = this.aoRT.texture; f.tDepth.value = depth; f.uAO.value = useAO ? g.ao : 0; f.uExp.value = g.exposure; f.uCon.value = g.contrast; f.uSat.value = g.saturation * (1 - g.desaturate); f.uTemp.value = g.temperature; f.uLift.value.set(...g.lift); f.uGamma.value.set(...g.gamma); f.uGain.value.set(...g.gain); f.uVig.value = g.vignette + d.vignette; f.uVigCol.value.copy(d.vignetteCol); f.uGrain.value = g.grain; f.uAb.value = g.aberration + d.aberration; f.uFlash.value.copy(d.flash); f.uFlashA.value = d.flashA; f.uTime.value = this.time; f.uRes.value.set(this.W, this.H); f.uSharp.value = g.sharpen + (this.pr < 0.9 ? 0.2 : 0); f.uAgx.value = g.tonemap === 'agx' ? 1 : 0;
    const aa = q.aa; this.#pass(m.final, aa === 'none' ? null : this.ldr);
    if (aa === 'smaa') this.smaa.render(r, null, this.ldr); else if (aa === 'fxaa') { m.fxaa.uniforms.tSrc.value = this.ldr.texture; m.fxaa.uniforms.uTexel.value.set(1 / this.W, 1 / this.H); this.#pass(m.fxaa, null); }
    r.setRenderTarget(null);
  }
  /** Compile every material and upload textures before the first visible frame. */
  async warmup(scene, camera) { this.warm = true; if (this.dirty) this.#resize(camera); this.renderer.setRenderTarget(this.scene); try { await this.renderer.compileAsync(scene, camera); } catch { /* render() will compile */ } const culled = []; scene.traverse((o) => { if (o.frustumCulled && o.isMesh) { o.frustumCulled = false; culled.push(o); } }); this.render(scene, camera, 0); for (const o of culled) o.frustumCulled = true; }
  resetLook() { this.warm = false; Object.assign(this.grade, structuredClone(DEFAULT_GRADE)); Object.assign(this.dyn, { flashA: 0, vignette: 0, aberration: 0 }); this.dyn.vignetteCol.set(0, 0, 0); }
  dispose() { this.ro.disconnect(); for (const t of [this.scene, this.aoRT, this.aoRT2, this.ldr, ...this.mips]) t.dispose(); this.smaa.dispose(); for (const k in this.m) this.m[k].dispose(); this.quad.dispose(); this.renderer.dispose(); this.renderer.forceContextLoss(); this.renderer.domElement.remove(); }
}
// Horizon-based AO from depth only (no extra geometry pass). Normals come from the smaller depth derivative.
const AO = /* glsl */`varying vec2 vUv; uniform sampler2D tDepth; uniform mat4 uInv, uProj; uniform vec2 uRes, uFull; uniform float uRadius;
vec3 P(vec2 uv){ uv = (floor(uv * uFull) + 0.5) / uFull; float d = texture2D(tDepth, uv).x; vec4 p = uInv * vec4(vec3(uv, d) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
void main(){ vec2 c0 = (floor(vUv * uFull - 0.25) + 0.5) / uFull; float dz = texture2D(tDepth, c0).x; if (dz >= 1.0) { gl_FragColor = vec4(1.0); return; } vec2 px = 1.0 / uFull; vec3 p = P(c0);
  vec3 l = p - P(c0 - vec2(px.x, 0.0)), r = P(c0 + vec2(px.x, 0.0)) - p, b = p - P(c0 - vec2(0.0, px.y)), t = P(c0 + vec2(0.0, px.y)) - p; vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(b.z) < abs(t.z) ? b : t)); vec3 v = normalize(-p);
  float rad = clamp(uRadius * uProj[1][1] * 0.5 / -p.z, 3.0 / uRes.y, 0.22); vec2 asp = vec2(uRes.y / uRes.x, 1.0); vec2 g = floor(vUv * uRes); float jit = fract(52.9829189 * fract(dot(g, vec2(0.06711056, 0.00583715)))); float jit2 = fract(jit * 7.13 + 0.37); float occ = 0.0;
  for (int i = 0; i < 6; i++) { float a = (float(i) + jit) * 1.0471976; vec2 dir = vec2(cos(a), sin(a)) * asp; float h = 0.12; for (int s = 0; s < STEPS; s++) { float k = (float(s) + 0.3 + jit2 * 0.7) / float(STEPS); vec3 q = P(c0 + dir * rad * k * k) - p; float L = length(q); float c = dot(q / max(L, 1e-4), n); float f = clamp(1.0 - L * L / (uRadius * uRadius), 0.0, 1.0); h = max(h, c * f + 0.12 * (1.0 - f)); } occ += h - 0.12; }
  float ao = clamp(1.0 - occ / 6.0 * 1.75, 0.0, 1.0); gl_FragColor = vec4(vec3(ao), 1.0); }`;
const LIN = 'uniform vec2 uNF; float lin(float d){ return uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x)); }';
const AO_BLUR = /* glsl */`varying vec2 vUv; uniform sampler2D tAO, tDepth; uniform vec2 uDir; ${LIN}
void main(){ float d0 = lin(texture2D(tDepth, vUv).x), s = 0.0, w = 0.0; for (int i = -3; i <= 3; i++) { vec2 u = vUv + uDir * float(i); float d = lin(texture2D(tDepth, u).x); float k = exp(-float(i * i) * 0.13) * exp(-abs(d - d0) / (d0 * 0.02 + 0.02)); s += texture2D(tAO, u).r * k; w += k; } gl_FragColor = vec4(vec3(s / w), 1.0); }`;
const DOWN = /* glsl */`varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uFirst, uThreshold;
vec3 S(float x, float y){ vec3 c = min(texture2D(tSrc, vUv + uTexel * vec2(x, y)).rgb, vec3(60.0)); return c; } float kw(vec3 c){ return 1.0 / (1.0 + dot(c, vec3(0.2126, 0.7152, 0.0722))); }
void main(){ vec3 a = S(-2.,2.), b = S(0.,2.), c = S(2.,2.), d = S(-2.,0.), e = S(0.,0.), f = S(2.,0.), g = S(-2.,-2.), h = S(0.,-2.), i = S(2.,-2.), j = S(-1.,1.), k = S(1.,1.), l = S(-1.,-1.), m = S(1.,-1.); vec3 o;
  if (uFirst > 0.5) { vec3 g0 = (a+b+d+e)*.25, g1 = (b+c+e+f)*.25, g2 = (d+e+g+h)*.25, g3 = (e+f+h+i)*.25, g4 = (j+k+l+m)*.25; float w0 = kw(g0)*.125, w1 = kw(g1)*.125, w2 = kw(g2)*.125, w3 = kw(g3)*.125, w4 = kw(g4)*.5; o = (g0*w0+g1*w1+g2*w2+g3*w3+g4*w4) / (w0+w1+w2+w3+w4); float br = max(o.r, max(o.g, o.b)), kn = 0.5 * uThreshold + 1e-4; float sf = clamp(br - uThreshold + kn, 0.0, 2.0 * kn); sf = sf * sf / (4.0 * kn); o *= max(sf, br - uThreshold) / max(br, 1e-4); }
  else o = e*.125 + (a+c+g+i)*.03125 + (b+d+f+h)*.0625 + (j+k+l+m)*.125; gl_FragColor = vec4(max(o, vec3(0.0)), 1.0); }`;
const UP = /* glsl */`varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uK; vec3 S(float x, float y){ return texture2D(tSrc, vUv + uTexel * vec2(x, y)).rgb; }
void main(){ vec3 c = S(0.,0.)*4. + (S(-1.,0.)+S(1.,0.)+S(0.,1.)+S(0.,-1.))*2. + S(-1.,1.)+S(1.,1.)+S(-1.,-1.)+S(1.,-1.); gl_FragColor = vec4(c / 16.0 * uK, 1.0); }`;
const FINAL = /* glsl */`varying vec2 vUv; uniform sampler2D tHdr, tBloom, tAO, tDepth; uniform float uAO, uBloom, uExp, uCon, uSat, uTemp, uVig, uGrain, uAb, uFlashA, uTime, uSharp, uAgx; uniform vec3 uLift, uGamma, uGain, uVigCol, uFlash; uniform vec2 uRes; ${LIN}
vec3 aces(vec3 c){ const mat3 A = mat3(0.59719,0.07600,0.02840, 0.35458,0.90834,0.13383, 0.04823,0.01566,0.83777); const mat3 B = mat3(1.60475,-0.10208,-0.00327, -0.53108,1.10813,-0.07276, -0.07367,-0.00605,1.07602); c = A * (c / 0.6); c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081); return clamp(B * c, 0.0, 1.0); }
vec3 agx(vec3 c){ const mat3 A = mat3(0.842479062253094,0.0423282422610123,0.0423756549057051, 0.0784335999999992,0.878468636469772,0.0784336, 0.0792237451477643,0.0791661274605434,0.879142973793104); const mat3 B = mat3(1.19687900512017,-0.0528968517574562,-0.0529716355144438, -0.0980208811401368,1.15190312990417,-0.0980434501171241, -0.0990297440797205,-0.0989611768448433,1.15107367264116); c = A * max(c, 1e-10); c = clamp((log2(c) + 12.47393) / 16.5, 0.0, 1.0); vec3 x2 = c * c, x4 = x2 * x2; c = 15.5 * x4 * x2 - 40.14 * x4 * c + 31.96 * x4 - 6.868 * x2 * c + 0.4298 * x2 + 0.1191 * c - 0.00232; c = B * c; return pow(max(c, 0.0), vec3(2.2)); }
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main(){ vec2 c0 = vUv - 0.5; float r2 = dot(c0, c0); vec2 ab = c0 * uAb * (0.3 + r2 * 5.0); vec3 c; c.r = texture2D(tHdr, vUv + ab).r; c.g = texture2D(tHdr, vUv).g; c.b = texture2D(tHdr, vUv - ab).b; vec2 t = 1.0 / uRes;
  if (uSharp > 0.0) { vec3 n = texture2D(tHdr, vUv + vec2(t.x, 0.)).rgb + texture2D(tHdr, vUv - vec2(t.x, 0.)).rgb + texture2D(tHdr, vUv + vec2(0., t.y)).rgb + texture2D(tHdr, vUv - vec2(0., t.y)).rgb; vec3 dl = c - n * 0.25; c = max(c + clamp(dl, -c * 0.5, c * 0.5) * uSharp * 2.0, 0.0); }
  if (uAO > 0.0) { // depth-aware upsample, fades with distance and on bright (emissive) pixels
    float d0 = lin(texture2D(tDepth, vUv).x), s = 0.0, w = 0.0; for (int i = 0; i < 4; i++) { vec2 o = vec2(i == 0 || i == 2 ? -1.0 : 1.0, i < 2 ? -1.0 : 1.0) * t; float d = lin(texture2D(tDepth, vUv + o).x); float k = 1.0 / (0.01 + abs(d - d0) / d0); s += texture2D(tAO, vUv + o).r * k; w += k; }
    float a = mix(1.0, s / w, uAO * (1.0 - smoothstep(30.0, 90.0, d0))); float lum = dot(c, vec3(0.2126, 0.7152, 0.0722)); a = mix(a, 1.0, smoothstep(0.8, 3.0, lum)); c *= mix(vec3(a), vec3(1.0), 0.0) * mix(vec3(1.0), vec3(1.02, 1.0, 0.98), 1.0 - a); }
  c += texture2D(tBloom, vUv).rgb * uBloom; c *= uExp; c *= vec3(1.0 + uTemp * 0.12, 1.0, 1.0 - uTemp * 0.12); float vig = smoothstep(0.12, 0.85, length(c0 * vec2(1.05, 1.0)) * 1.15); c = mix(c, uVigCol, clamp(vig * uVig * 1.6, 0.0, 1.0));
  c = uAgx > 0.5 ? agx(c) : aces(c); c = pow(max(c * uGain + uLift * (1.0 - c), 0.0), 1.0 / uGamma); float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(l), c, uSat); c = mix(c, uFlash, uFlashA);
  c = mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); c = (c - 0.5) * uCon + 0.5; float g = hash(gl_FragCoord.xy + fract(uTime) * 531.7) - 0.5; c += g * (uGrain * (1.0 - 0.6 * l) + 1.0 / 255.0); gl_FragColor = vec4(clamp(c, 0.0, 1.0), dot(c, vec3(0.299, 0.587, 0.114))); }`;
const FXAA = /* glsl */`varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uTexel; float L(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
void main(){ vec3 m = texture2D(tSrc, vUv).rgb; float nw = L(texture2D(tSrc, vUv + vec2(-1.,-1.) * uTexel).rgb), ne = L(texture2D(tSrc, vUv + vec2(1.,-1.) * uTexel).rgb), sw = L(texture2D(tSrc, vUv + vec2(-1.,1.) * uTexel).rgb), se = L(texture2D(tSrc, vUv + vec2(1.,1.) * uTexel).rgb), lm = L(m); float mn = min(lm, min(min(nw, ne), min(sw, se))), mx = max(lm, max(max(nw, ne), max(sw, se)));
  if (mx - mn < max(0.04, mx * 0.12)) { gl_FragColor = vec4(m, 1.0); return; } vec2 d = vec2(-((nw + ne) - (sw + se)), (nw + sw) - (ne + se)); float rd = max((nw + ne + sw + se) * 0.03125, 0.0078125); d = clamp(d / (min(abs(d.x), abs(d.y)) + rd), -8.0, 8.0) * uTexel;
  vec3 a = 0.5 * (texture2D(tSrc, vUv + d * -0.16667).rgb + texture2D(tSrc, vUv + d * 0.16667).rgb), b = a * 0.5 + 0.25 * (texture2D(tSrc, vUv - d * 0.5).rgb + texture2D(tSrc, vUv + d * 0.5).rgb); float lb = L(b); gl_FragColor = vec4(lb < mn || lb > mx ? a : b, 1.0); }`;
