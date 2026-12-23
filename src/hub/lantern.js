// The great lantern over the dais, the embers that belong in it, and how the whole room answers when they come home.
import * as THREE from 'three';
import { damp, clamp, smoothstep, patchFog, rng } from '../engine/index.js';
import { bevelBox, lathe, cyl, M4, Buckets, flat } from './geo.js';
import { LANTERN, GATES, EMBERS } from './layout.js';
const PI = Math.PI;
const glowTex = () => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64); for (const [s, a] of [[0, 1], [0.12, 0.62], [0.35, 0.2], [0.7, 0.045], [1, 0]]) r.addColorStop(s, `rgba(255,255,255,${a})`); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); };

export function buildLantern(ctx, M, group, sockets) {
  const { scene, fx } = ctx, B = new Buckets(), c0 = new THREE.Vector3(...LANTERN), root = new THREE.Group(); root.position.copy(c0); group.add(root); const R = rng(31);
  const add = (m, g, x, y, z, yaw = 0, rx = 0, rz = 0, t = 1) => B.add(m, g, M4(x, y, z, yaw, rx, rz), { tint: t });
  // cage: two crowns, eight bars (one bent out where it broke), a finial
  add('gold_tarnished', lathe([[0, 1.75], [0.16, 1.75], [0.2, 1.95], [0.1, 2.1], [0.26, 2.3], [0.1, 2.5], [0, 2.52]], 20), 0, 0, 0); add('gold_tarnished', lathe([[0.18, 1.78], [0.55, 1.6], [1.0, 1.28], [1.22, 1.2], [1.24, 1.05], [1.12, 1.02], [1.05, 1.12], [0.5, 1.45], [0.18, 1.6]], 32), 0, 0, 0); add('gold_tarnished', lathe([[0, -1.62], [0.12, -1.6], [0.2, -1.42], [0.62, -1.3], [1.02, -1.18], [1.14, -1.04], [1.08, -0.96], [0.9, -1.04], [0, -1.12]], 32), 0, 0, 0);
  for (let i = 0; i < 8; i++) { const a = (i * PI) / 4 + 0.2, bent = i === 1; add('gold_tarnished', bevelBox(0.075, bent ? 1.3 : 2.2, 0.11, 0.02), Math.cos(a) * (bent ? 1.45 : 1.12), bent ? -0.35 : 0.02, Math.sin(a) * (bent ? 1.45 : 1.12), -a + PI / 2, bent ? -0.5 : 0, 0); }
  for (let i = 0; i < 8; i++) if (i % 3) { const a = ((i + 0.5) * PI) / 4 + 0.2; add('gold_tarnished', lathe([[0, 0], [0.05, 0], [0.09, -0.12], [0, -0.42]], 8), Math.cos(a) * 1.16, -0.98, Math.sin(a) * 1.16); }
  B.build(M, root);
  // panes: some whole, some gone
  const glass = new THREE.MeshStandardMaterial({ color: 0x8d7a5a, roughness: 0.18, metalness: 0, transparent: true, opacity: 0.32, side: THREE.DoubleSide, emissive: 0xffa040, emissiveIntensity: 0, depthWrite: false }); glass.onBeforeCompile = patchFog;
  const pane = new Buckets(); for (let i = 0; i < 8; i++) { if ([1, 0, 4].includes(i)) continue; const a = ((i + 0.5) * PI) / 4 + 0.2, g = new THREE.PlaneGeometry(0.8, 2.05).toNonIndexed(); pane.add('glass', g, M4(Math.cos(a) * 1.04, 0, Math.sin(a) * 1.04, -a + PI / 2)); } pane.build({ glass }, root); root.children.at(-1).castShadow = false;
  // astrolabe rings that wake up with the embers
  const rings = [1.75, 2.05, 2.35].map((r, i) => { const RB = new Buckets(); RB.add('gold_tarnished', lathe([[r - 0.05, -0.05], [r + 0.05, -0.05], [r + 0.05, 0.05], [r - 0.05, 0.05], [r - 0.05, -0.05]], 64), M4(0, 0, 0)); for (let k = 0; k < 24; k++) { const a = (k * PI) / 12; RB.add('gold_tarnished', bevelBox(0.03, k % 6 ? 0.16 : 0.3, 0.05, 0.008), M4(Math.cos(a) * r, 0, Math.sin(a) * r, -a)); } const g = new THREE.Group(); RB.build(M, g); g.children.forEach((m) => { m.matrixAutoUpdate = true; }); g.rotation.set([0.5, -0.9, 1.35][i], 0, [0.35, 0.6, -0.3][i]); root.add(g); return g; });
  const light = new THREE.PointLight(0xffb45e, 0, 42, 1.35); light.position.copy(c0).setY(c0.y - 0.3); scene.add(light);
  const tex = glowTex(), halo = (color, s) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false })); m.scale.setScalar(s); m.renderOrder = 22; return m; };
  const heart = new THREE.Mesh(new THREE.IcosahedronGeometry(0.34, 3), new THREE.MeshBasicMaterial({ color: 0x000000 })), hh = halo(new THREE.Color(1.8, 1.0, 0.4), 5); root.add(heart, hh);
  const shaft = fx.shaft({ from: new THREE.Vector3(0, 20.5, 0), to: new THREE.Vector3(0, 0.5, 0), r0: 2.6, r1: 5.6, color: 0xffc27a, intensity: 0 });
  // embers: a hot core, a halo, a home in the sockets
  const orbs = {}; for (const id of EMBERS) { const col = new THREE.Color(...GATES[id].ember), core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 3), new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(2.2) })), g = new THREE.Group(), h = halo(col, 1.7); g.add(core, h); g.visible = false; g.position.copy(sockets[id]); scene.add(g); orbs[id] = { g, core, h, home: sockets[id].clone(), placed: false, k: 0 }; }
  let level = 0, target = 0, n = 0;
  return { root, light, rings, orbs, tex, get level() { return level; },
    /** Show an ember resting in its socket. */
    place(id, now = false) { const o = orbs[id]; o.placed = true; o.g.visible = true; o.g.position.copy(o.home); n = EMBERS.filter((e) => orbs[e].placed).length; target = [0, 0.3, 0.6, 1][n]; if (now) level = target; }, set target(v) { target = v; },
    update(dt, t) {
      level = damp(level, target, 1.6, dt); const flick = 1 + 0.05 * Math.sin(t * 6.1) + 0.04 * Math.sin(t * 13.7), full = smoothstep(0.75, 1, level);
      light.intensity = (level * 150 + full * 40) * flick; heart.material.color.setRGB(0.05 + level * 5 * flick, 0.03 + level * 2.9 * flick, 0.02 + level * 1.15 * flick); heart.scale.setScalar(0.6 + level * 0.9); hh.material.opacity = level * 0.8 * flick; hh.scale.setScalar(2.5 + level * 6); glass.emissiveIntensity = level * 1.3 * flick; shaft.u.uI.value = full * 0.2; shaft.visible = full > 0.01;
      rings.forEach((r, i) => { const w = clamp(level * 3 - i * 0.55, 0, 1); r.rotation.y += dt * w * [0.35, -0.27, 0.2][i]; r.rotation.x += dt * w * [0.1, 0.13, -0.09][i]; });
      for (const id of EMBERS) { const o = orbs[id]; if (!o.g.visible) continue; o.core.rotation.y += dt; if (o.placed) o.g.position.y = o.home.y + Math.sin(t * 1.4 + o.home.x) * 0.05; o.h.scale.setScalar(1.6 + 0.18 * Math.sin(t * 5 + o.home.x * 3)); }
    },
    dispose() { tex.dispose(); } };
}
