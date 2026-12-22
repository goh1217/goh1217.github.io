// Height fog with sun glow for every material, procedural skies with image-based light, and a player-following sun.
import * as THREE from 'three';
const C = THREE.ShaderChunk;
const U = { uFogH: { value: new THREE.Vector4(0, 0.1, 0, 0) }, uFogSunDir: { value: new THREE.Vector3(0, 1, 0) }, uFogSunCol: { value: new THREE.Color(0, 0, 0) } }; // x base height, y falloff, z enabled, w max opacity
let patched = false;
/** GLSL for custom ShaderMaterials: call pqFog(worldPos) -> vec4(color, amount). Add atmosphereUniforms and fog uniforms. */
export const FOG_GLSL = /* glsl */`
uniform vec4 uFogH; uniform vec3 uFogSunDir; uniform vec3 uFogSunCol;
vec4 pqFogAt(vec3 wp, vec3 col, float dens){ vec3 d = wp - cameraPosition; float L = length(d); vec3 v = d / max(L, 1e-4); float k = uFogH.y; float h0 = (cameraPosition.y - uFogH.x) * k; float t = v.y * L * k;
  float integ = abs(t) > 1e-3 ? (1.0 - exp(-clamp(t, -40.0, 40.0))) / t : 1.0; float a = (1.0 - exp(-dens * L * exp(-clamp(h0, -4.0, 30.0)) * integ)) * uFogH.w; float s = max(dot(v, uFogSunDir), 0.0); return vec4(col + uFogSunCol * (pow(s, 8.0) * 0.75 + pow(s, 64.0)), clamp(a, 0.0, 1.0)); }`;
export const atmosphereUniforms = U;
export function patchShaders() {
  if (patched) return; patched = true;
  C.fog_pars_vertex = '#ifdef USE_FOG\n varying float vFogDepth; varying vec3 vFogWorld;\n#endif';
  C.fog_vertex = '#ifdef USE_FOG\n vFogDepth = -mvPosition.z; vFogWorld = cameraPosition + mvPosition.xyz * mat3(viewMatrix);\n#endif';
  C.fog_pars_fragment = `#ifdef USE_FOG\n uniform vec3 fogColor; varying float vFogDepth; varying vec3 vFogWorld;\n #ifdef FOG_EXP2\n uniform float fogDensity;\n #else\n uniform float fogNear; uniform float fogFar;\n #endif\n ${FOG_GLSL}\n#endif`;
  C.fog_fragment = `#ifdef USE_FOG
  #ifdef FOG_EXP2
    if (uFogH.z > 0.5) { vec4 pqF = pqFogAt(vFogWorld, fogColor, fogDensity);
      #ifdef PQ_ADDITIVE
        gl_FragColor.rgb *= 1.0 - pqF.a;
      #else
        gl_FragColor.rgb = mix(gl_FragColor.rgb, pqF.rgb, pqF.a);
      #endif
    } else gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth));
  #else
    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, smoothstep(fogNear, fogFar, vFogDepth));
  #endif
#endif`;
  // Baked surfaces: no second helping of sky light, and reflections follow the bake.
  C.lights_fragment_maps = C.lights_fragment_maps.replace("#if defined( USE_ENVMAP ) && defined( STANDARD ) && defined( ENVMAP_TYPE_CUBE_UV )", "#if defined( USE_ENVMAP ) && defined( STANDARD ) && defined( ENVMAP_TYPE_CUBE_UV ) && ! defined( USE_LIGHTMAP )") + `
#if defined( USE_LIGHTMAP ) && defined( RE_IndirectSpecular ) && defined( RE_IndirectDiffuse )
  radiance *= clamp(dot(lightMapIrradiance, vec3(0.2126, 0.7152, 0.0722)) * 0.8, 0.0, 1.0);
#endif`;
  const hook = function (shader) { shader.uniforms.uFogH = U.uFogH; shader.uniforms.uFogSunDir = U.uFogSunDir; shader.uniforms.uFogSunCol = U.uFogSunCol; };
  THREE.Material.prototype.onBeforeCompile = hook;
}
/** Materials with their own onBeforeCompile must call this inside it to receive height fog. */
export const patchFog = (shader) => Object.assign(shader.uniforms, U);

export class Atmosphere {
  constructor(scene) { this.scene = scene; patchShaders(); this.set({ color: 0x0c0f14, density: 0 }); }
  /** density per metre at the base height (0.01 light haze, 0.05 thick), height = base y, falloff per metre (0.05 deep, 0.4 ground mist), sunDir points TO the sun, max caps opacity. All values are live and cheap to animate. */
  set({ color, density, height, falloff, sunDir, sunColor, sunAmount, max } = {}) {
    if (color !== undefined) { this.color = new THREE.Color(color); if (!this.scene.fog) this.scene.fog = new THREE.FogExp2(0, 0); this.scene.fog.color.copy(this.color); }
    if (density !== undefined) this.scene.fog.density = density;
    const h = U.uFogH.value; h.z = 1; if (height !== undefined) h.x = height; if (falloff !== undefined) h.y = Math.max(falloff, 1e-4); h.w = max ?? (h.w || 1);
    if (sunDir) U.uFogSunDir.value.copy(sunDir).normalize(); if (sunColor !== undefined || sunAmount !== undefined) { this.sunC = new THREE.Color(sunColor ?? this.sunC ?? 0xffffff); this.sunA = sunAmount ?? this.sunA ?? 0.5; U.uFogSunCol.value.copy(this.sunC).multiplyScalar(this.sunA); }
    return this;
  }
  get density() { return this.scene.fog.density; }
  dispose() { U.uFogH.value.set(0, 0.1, 0, 1); U.uFogSunCol.value.set(0, 0, 0); }
}

/** Procedural sky dome: gradient, sun or moon, layered clouds, stars, lightning. Also produces the environment map. */
export class Sky {
  /** opts colours are hex; sunSize radians; clouds 0..1 cover; cloudDark 0..1; stars 0..1 */
  constructor(ctx, opts = {}) {
    this.ctx = ctx; const c = (x) => new THREE.Color(x);
    this.u = { uTop: { value: c(0x24384f) }, uHor: { value: c(0x9aa9b5) }, uGround: { value: c(0x2a2a28) }, uSunCol: { value: c(0xffe2b8) }, uSunDir: { value: new THREE.Vector3(0.4, 0.5, 0.3).normalize() }, uSunSize: { value: 0.03 }, uSunI: { value: 8 }, uCloud: { value: 0.4 }, uCloudCol: { value: c(0xc8ced4) }, uCloudDark: { value: c(0x4b535c) }, uStars: { value: 0 }, uTime: { value: 0 }, uFlash: { value: 0 }, uSpeed: { value: 0.01 }, uEnv: { value: 0 } };
    this.material = new THREE.ShaderMaterial({ uniforms: this.u, side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false, vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }', fragmentShader: SKY });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), this.material); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1000; this.mesh.name = 'sky'; // drawn last, behind everything
    this.set(opts);
  }
  set({ top, horizon, ground, sunColor, sunDir, sunSize, sunIntensity, clouds, cloudColor, cloudDark, stars, speed } = {}) {
    const u = this.u; for (const [k, v] of [['uTop', top], ['uHor', horizon], ['uGround', ground], ['uSunCol', sunColor], ['uCloudCol', cloudColor], ['uCloudDark', cloudDark]]) if (v !== undefined) u[k].value.set(v);
    if (sunDir) u.uSunDir.value.copy(sunDir).normalize(); for (const [k, v] of [['uSunSize', sunSize], ['uSunI', sunIntensity], ['uCloud', clouds], ['uStars', stars], ['uSpeed', speed]]) if (v !== undefined) u[k].value = v; return this;
  }
  /** Render this sky into scene.environment. Call again after big changes (a few ms). */
  bakeEnvironment(intensity = 1) {
    const { renderer, scene } = this.ctx; const pm = new THREE.PMREMGenerator(renderer), s = new THREE.Scene(), m = new THREE.Mesh(this.mesh.geometry, this.material); m.scale.setScalar(50); s.add(m); this.u.uEnv.value = 1; const rt = pm.fromScene(s, 0.02, 0.1, 100); this.u.uEnv.value = 0; pm.dispose(); this.rt?.dispose(); this.rt = rt; scene.environment = rt.texture; scene.environmentIntensity = intensity; return rt.texture;
  }
  flash(v) { this.u.uFlash.value = v; }
  update(dt) { this.u.uTime.value += dt; }
  dispose() { this.rt?.dispose(); this.material.dispose(); this.mesh.geometry.dispose(); this.mesh.removeFromParent(); if (this.ctx.scene.environment === this.rt?.texture) this.ctx.scene.environment = null; }
}
const SKY = /* glsl */`varying vec3 vD; uniform vec3 uTop,uHor,uGround,uSunCol,uSunDir,uCloudCol,uCloudDark; uniform float uSunSize,uSunI,uCloud,uStars,uTime,uFlash,uSpeed,uEnv;
float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float h3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * vn(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; } return s; }
void main(){ vec3 d = normalize(vD); float y = d.y; vec3 c = mix(uHor, uTop, pow(clamp(y, 0.0, 1.0), 0.55)); c = mix(c, uGround, smoothstep(0.0, -0.22, y));
  float s = max(dot(d, uSunDir), 0.0); float disc = smoothstep(cos(uSunSize * 1.15), cos(uSunSize), s); vec3 glow = uSunCol * (pow(s, 6.0) * 0.18 + pow(s, 48.0) * 0.55);
  float cov = 0.0;
  if (y > 0.0) {
    if (uStars > 0.0 && uEnv < 0.5) { vec3 g = floor(d * 190.0); float r = h3(g); float tw = 0.7 + 0.3 * sin(uTime * 2.0 + r * 900.0); float pt = smoothstep(0.55, 0.0, length(fract(d * 190.0) - 0.5)); c += step(0.9965, r) * pt * uStars * tw * vec3(0.9, 0.95, 1.1) * 1.6 * smoothstep(0.02, 0.3, y); }
    if (uCloud > 0.0) { vec2 p = d.xz / (y + 0.12) * 0.9; float t = uTime * uSpeed; vec2 w = vec2(fbm(p * 1.1 + t), fbm(p * 1.1 - t + 7.0)); float n = fbm(p + w * 0.9 + vec2(t * 2.0, t)); cov = smoothstep(1.0 - uCloud * 0.85, 1.25 - uCloud * 0.6, n + 0.25) * smoothstep(0.0, 0.14, y);
      float lit = clamp(n - fbm(p + w * 0.9 + vec2(t * 2.0, t) + uSunDir.xz * 0.18) + 0.45, 0.0, 1.0); vec3 cc = mix(uCloudDark, uCloudCol, lit); cc += uSunCol * pow(s, 10.0) * 0.5 * (1.0 - cov * 0.6); cc += vec3(0.65, 0.75, 1.0) * uFlash * (0.4 + 1.6 * lit) * smoothstep(0.2, 0.9, fbm(p * 0.6 + 3.0)); cc = mix(cc, uHor, smoothstep(0.35, 0.02, y) * 0.75); c = mix(c + glow, cc, cov * 0.96); } else c += glow;
  } else c += glow * smoothstep(-0.25, 0.0, y);
  c += uSunCol * disc * uSunI * (1.0 - cov) * step(0.0, y + 0.02) * (uEnv > 0.5 ? 0.6 : 1.0); c += uFlash * vec3(0.10, 0.12, 0.18); gl_FragColor = vec4(c, 1.0); }`;

/** Directional light whose shadow box follows a point in whole-texel steps, so shadows never shimmer. */
export class FollowSun {
  autoUpdate = false;
  /** dir points TO the sun. extent = half width of the shadow box in metres. every = update shadows each n frames */
  constructor(ctx, { dir = [0.4, 0.8, 0.3], color = 0xffffff, intensity = 3, extent = 26, depth = 90, bias = -0.0003, normalBias = 0.02, every = 1, castShadow = true } = {}) {
    this.ctx = ctx; this.dir = (dir.isVector3 ? dir.clone() : new THREE.Vector3(...dir)).normalize(); const l = (this.light = new THREE.DirectionalLight(color, intensity)); Object.assign(this, { extent, depth, every, n: 0 });
    l.castShadow = castShadow && ctx.quality.shadows > 0; l.shadow.mapSize.setScalar(ctx.quality.shadowSize); const c = l.shadow.camera; c.left = c.bottom = -extent; c.right = c.top = extent; c.near = 1; c.far = depth * 2; l.shadow.bias = bias; l.shadow.normalBias = normalBias; l.shadow.autoUpdate = false; l.shadow.needsUpdate = true; ctx.scene.add(l, l.target); this.#off = ctx.events?.on('quality', (q) => { l.shadow.mapSize.setScalar(q.shadowSize); l.shadow.map?.dispose(); l.shadow.map = null; l.shadow.needsUpdate = true; });
  }
  #off; #m = new THREE.Matrix4(); #p = new THREE.Vector3();
  update(focus) {
    const l = this.light, texel = (this.extent * 2) / l.shadow.mapSize.x; if (this.n++ % Math.max(this.every, this.ctx.quality.shadowEvery || 1)) return;
    this.#m.lookAt(this.dir, new THREE.Vector3(), Math.abs(this.dir.y) > 0.98 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)); const inv = this.#m.clone().transpose(); this.#p.copy(focus).applyMatrix4(inv); this.#p.x = Math.round(this.#p.x / texel) * texel; this.#p.y = Math.round(this.#p.y / texel) * texel; this.#p.applyMatrix4(this.#m);
    l.target.position.copy(this.#p); l.position.copy(this.#p).addScaledVector(this.dir, this.depth); l.target.updateMatrixWorld(); l.updateMatrixWorld(); l.shadow.needsUpdate = true;
  }
  dispose() { this.#off?.(); this.light.shadow.map?.dispose(); this.light.dispose(); this.light.removeFromParent(); this.light.target.removeFromParent(); }
}
