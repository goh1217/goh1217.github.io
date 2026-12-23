// The Unlit Archive: walk, talk, choose a gate, bring embers home.
import * as THREE from 'three';
import { CollisionWorld, CharacterMotor, ThirdPersonCamera, moveToWorld, CharacterAnimator, damp, smoothstep, wrapAngle, lerp } from '../engine/index.js';
import { loadRealm } from '../realms/registry.js';
import { useGame, nodeOf } from '../store.js';
import { SPAWN, EMBERS, GATES, LANTERN, inward } from './layout.js';
import { gateFrom, bestOf, defaultPick, arrivals, countEmbers, objectiveFor } from './state.js';
import { envAssets, HERO, CLIPS, makeMaterials, refine, refineHero, buildRoom } from './env.js';
import { buildGates } from './gates.js';
import { buildLantern } from './lantern.js';
import { Cast } from './cast.js';
import { broken } from './mount.jsx';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), game = useGame.getState;

export default {
  id: 'hub', title: 'The Unlit Archive', genre: 'Portfolio Quest', blurb: 'Three embers fell. Three gates still open.',
  assets: () => [...envAssets, ...[HERO, CLIPS, '/realms/characters/anims.json'].map((url) => ({ url, optional: true }))],
  theme: { accent: '#d9b56a', tint: '#2a2438' }, far: 900, grade: { exposure: 1.2, saturation: 0.96, temperature: -0.3, vignette: 0.32, bloom: 0.6 },
  controls: { touch: ['interact', 'jump'], actions: ['interact', 'jump', 'sprint', 'pause'], labels: { interact: 'Talk / enter' } },
  async create(ctx) {
    const { scene, fx, audio, input, ui } = ctx, host = ui.host, opts = host.opts || {}, save = ctx.save, low = ctx.quality.tier === 'low'; let alive = true, time = 0;
    const world = ctx.track(new CollisionWorld()), M = await makeMaterials(ctx), sunDir = V(-0.82, 0.24, -0.42).normalize();
    const sky = ctx.sky({ top: 0x1a2a58, horizon: 0xc79488, ground: 0x46486a, sunColor: 0xffa564, sunDir, sunSize: 0.035, sunIntensity: 7, clouds: 0.45, cloudColor: 0xe6a88e, cloudDark: 0x47507c, stars: 0.5, speed: 0.006 }, { env: 1.15 });
    const sun = ctx.sun({ dir: sunDir, color: 0xffa068, intensity: 5.2, extent: 27, normalBias: 0.05 }); sun.light.shadow.camera.updateProjectionMatrix();
    ctx.atmosphere.set({ color: 0x7d7894, density: 0.0065, height: -6, falloff: 0.09, sunDir, sunColor: 0xff9a5c, sunAmount: 0.35 });
    const hemi = new THREE.HemisphereLight(0x93a9e0, 0x4a4250, 1.4), cold = new THREE.Color(0x93a9e0), warm = new THREE.Color(0xffd2a0), under = new THREE.Color(0x4a4250), glow = new THREE.Color(0x9a6238); scene.add(hemi);
    const room = buildRoom(ctx, M, world, sunDir), gates = buildGates(ctx, M, world, scene), lantern = buildLantern(ctx, M, scene, room.sockets), cast = new Cast(ctx, M, world, lantern); world.build();
    const wings = { west: new THREE.PointLight(0xffb068, 0, 24, 1.35), east: new THREE.PointLight(0xff9c50, 0, 24, 1.35) }; wings.west.position.set(-12.2, 4.6, 3.6); wings.east.position.set(12.2, 4.6, 3.6); scene.add(wings.west, wings.east);
    fx.ambient('dust', { count: low ? 60 : 160 }); const flies = fx.ambient('fireflies', { count: 90 }); flies.alpha?.(0); fx.fog({ center: [0, -1.4, 0], size: [70, 2, 70], count: low ? 14 : 30, color: 0xb48a94, alpha: 0.13, scale: 13 });
    const braziers = [-1, 1].map((k) => { const g = gates.cinderfall, s = V(g.out.z, 0, -g.out.x); return fx.emitter('embers', g.pos.clone().addScaledVector(s, k * 4.25).addScaledVector(g.out, 2.7).setY(1.6), { rate: 6 }); }); void braziers;
    audio.music('hub', { intensity: 0.25 }); audio.reverb('courtyard'); audio.loop('wind', { vol: 0.16 }); for (const id of EMBERS) audio.loop(GATES[id].loop, { pos: gates[id].pos.clone().setY(2), vol: 0.35 });

    // ---- hero
    const body = world.createBody({ radius: 0.34, height: 1.75 }), motor = new CharacterMotor(body, { accel: 40, decel: 52, turn: 13, jumpSpeed: 6.6 }), cam = new ThirdPersonCamera(ctx, world, { distance: 4.7, height: 1.6, shoulder: 0.42, fov: 60, recenter: 2 }); ctx.player = { body };
    let hero = null; const holder = new THREE.Group(); scene.add(holder);
    try { const [g, clips, meta] = await Promise.all([ctx.assets.gltf(HERO), ctx.assets.gltf(CLIPS), ctx.assets.json('/realms/characters/anims.json')]); hero = new CharacterAnimator(g, { clips: [clips], meta }); holder.add(hero.root); hero.onFootstep = (_, sp) => body.grounded && audio.play('step_stone', { pos: body.position, vol: 0.14 + sp * 0.04 }); } catch (e) { console.warn('[hub] no hero model', e.message); const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 1.1, 6, 14), new THREE.MeshStandardMaterial({ color: 0x3d4152, roughness: 0.9 })); m.position.y = 0.86; m.castShadow = true; holder.add(m); }
    const lamp = new THREE.PointLight(0xffb469, 7, 8, 1.7), cool = new THREE.PointLight(0x9fb6e6, 8, 5.5, 1.5), face = new THREE.PointLight(0xffcf9a, 0, 6, 1.4); scene.add(lamp, cool, face);
    const from = gates[opts.from]; if (from) { const p = from.stand; body.teleport(p.x, 0.4, p.z); motor.yaw = inward(GATES[opts.from].deg); } else { body.teleport(...SPAWN); motor.yaw = Math.PI; } cam.snapBehind(motor.yaw, -0.06);

    // ---- gates: look at each realm's module after we are up; anything wrong seals that gate only
    const info = {}; const refresh = (id) => gates[id].set(info[id], bestOf(ctx.saves.records(id))); for (const id of EMBERS) { info[id] = { ...gateFrom(id, null), status: 'stirring' }; refresh(id); }
    const probe = async () => { for (const id of EMBERS) { let g; if (broken[id]) g = gateFrom(id, null, broken[id]); else try { g = gateFrom(id, await loadRealm(id)); } catch (e) { g = gateFrom(id, null, e); } if (!alive) return; info[id] = g; refresh(id); if (near?.gate === id) near = null; } };
    let leaving = false, near = null;
    const enter = (difficulty) => { const id = near?.gate; if (!id || leaving || info[id].status !== 'open') return; leaving = true; save.set('last', { ...save.get('last', {}), [id]: difficulty }); audio.play('discover'); fx.flash(GATES[id].color, 700, 0.4); game().setGate(null); ui.prompt(null); ui.fade(1, 520); ctx.time.after(0.55, () => { host.next = { id, difficulty }; ctx.exit(); }); };

    // ---- embers and scenes
    const won = ctx.saves.embers(), lit = save.get('lit', {}), queue = arrivals({ won, lit, finaleSeen: save.get('finaleSeen', false), result: opts.result, seenPanel: host.seen?.has(GATES[opts.result?.id]?.project) }), owed = new Set(queue.filter((q) => q.type === 'ember').map((q) => q.id)); let scn = null, wave = -1, hold = 1.4;
    const shown = { hollowbrook: 0, cinderfall: 0, sunder: 0 }, home = {}; for (const id of EMBERS) if (won[id] && !owed.has(id)) { home[id] = true; shown[id] = 1; lantern.place(id, true); }
    let intro = !save.get('met', false) && !opts.from && !queue.length;
    const meet = () => { if (!intro) return; intro = false; save.set('met', true); push(); goal(); };
    /** Straight to a portal: the first-visit card and nobody else uses it. */
    const travel = (id) => { meet(); ui.fade(1, 220); ctx.time.after(0.25, () => { const p = gates[id].stand; body.teleport(p.x, 0.4, p.z); motor.yaw = inward(GATES[id].deg) + Math.PI; cam.snapBehind(motor.yaw, -0.06); ui.fade(0, 350); }); };
    const push = () => game().setHub({ embers: countEmbers(home), paused: host.paused, scene: !!scn, enter, intro, meet, travel, touch: input.device === 'touch' || matchMedia('(pointer: coarse)').matches }), goal = () => ui.objective(objectiveFor(countEmbers(home), save.get('finaleSeen', false)));
    const keeperUp = () => cast.move('keeper', 0, 5.9, 0, 0); if (countEmbers(home) === 3) save.get('finaleSeen', false) ? cast.move('keeper', -3.6, 5.6, 0.2, 0) : keeperUp(); // afterwards he keeps to one side, clear of the view north
    ctx.events.on('pause', () => { push(); for (const b of ui.cur?.querySelectorAll('nav button') || []) if (b.textContent === 'Exit to the Archive') b.textContent = 'Leave to the classic site'; }); ctx.events.on('resume', push);
    const startScene = (q) => {
      if (q.type === 'project') { queue.shift(); hold = 0.8; return ctx.portfolio(q.panel); }
      scn = { ...q, t: 0, a: body.position.clone().setY(body.position.y + 1.2) }; push(); ui.prompt(null); game().setGate(null); near = null; if (q.type === 'ember') { const o = lantern.orbs[q.id]; o.g.visible = true; o.g.position.copy(scn.a); audio.play('pickup'); ui.objective(null); } else { keeperUp(); lantern.target = 1; ui.objective(null); audio.setIntensity(1); }
    };
    const camTo = (p, look, k) => { const m = new THREE.Matrix4().lookAt(p, look, V(0, 1, 0)), q = new THREE.Quaternion().setFromRotationMatrix(m); ctx.camera.position.lerp(p, k); ctx.camera.quaternion.slerp(q, k); };
    const endScene = () => { scn = null; queue.shift(); hold = 0.9; push(); };
    const runScene = (dt) => {
      const s = scn, skip = input.pressed('interact') || input.pressed('jump'); s.t += dt;
      if (s.type === 'ember') { const o = lantern.orbs[s.id]; if (skip && s.t > 0.4 && s.t < 2.9) s.t = 2.9; const k = smoothstep(0.5, 2.9, s.t), p = s.a.clone().lerp(o.home, k); p.y += Math.sin(k * Math.PI) * 3.2; if (s.t < 2.9) { o.g.position.copy(p); if ((s.n = (s.n || 0) + dt) > 0.05) { s.n = 0; fx.particles('embers', p, { count: 2 }); } }
        else if (!s.done) { s.done = true; home[s.id] = true; lantern.place(s.id); save.set('lit', { ...save.get('lit', {}), [s.id]: true }); wave = 0; fx.flash(0xffd9a0, 500, 0.3); fx.shake(0.25); fx.particles('ring', o.home); audio.play('relay_on', { pos: o.home }); ui.title(`The ember of ${GATES[s.id].of}`, `${GATES[s.id].title} gives it back`); push(); }
        const a = Math.atan2(o.home.x, o.home.z); camTo(V(Math.sin(a + 2.7) * 9.5, 3.4, Math.cos(a + 2.7) * 9.5), V(0, 3.2, 0), 1 - Math.exp(-3 * dt)); if (s.t > 6.2 || (skip && s.t > 3.6)) { endScene(); cam.first = true; goal(); }
      } else { const a = 0.5 + s.t * 0.32, r = lerp(12.5, 8.5, smoothstep(0, 7, s.t)); if (s.t < 6.4) camTo(V(Math.sin(a) * r, 2.2 + s.t * 0.35, Math.cos(a) * r), V(0, 5.2, 0), 1 - Math.exp(-2.6 * dt)); else camTo(V(1.7, 2.1, 10.2), V(-0.3, 2.0, 5.9), 1 - Math.exp(-3.4 * dt));
        if (!s.b1 && s.t > 2.2) { s.b1 = true; wave = 0; fx.flash(0xffe2b0, 900, 0.5); fx.shake(0.45); audio.play('victory'); ui.title('The Archive is lit', 'Every shelf, every name'); } if (skip && s.t < 6.4 && s.t > 0.5) s.t = 6.4;
        if (!s.b2 && s.t > 8.2) { s.b2 = true; game().startDialogue('keeper', 'finale'); } if (s.b2 && !game().activeNpcId && !game().panel) { save.set('finaleSeen', true); endScene(); cam.first = true; body.teleport(0, 0.1, 9); motor.yaw = Math.PI; cam.snapBehind(Math.PI, -0.05); goal(); } }
    };
    // whoever is talking says the line on screen; the next lines load while this one plays
    let said = '', beside = null; const voice = (g) => {
      if (g.nearbyNpcId !== beside) { beside = g.nearbyNpcId; const first = beside && nodeOf(beside, 'start')?.lines; if (first) audio.warmTalk(beside, first.slice(0, 2)); }
      const node = g.activeNpcId && nodeOf(g.activeNpcId, g.nodeId), text = node?.lines?.[g.lineIndex], id = text ? `${g.activeNpcId}/${g.nodeId}/${g.lineIndex}` : ''; if (id === said) return; said = id; audio.talking.talk?.stop(0.1); if (!text) return;
      const who = cast.list?.find((c) => c.id === g.activeNpcId), h = audio.talk(g.activeNpcId, text, { pos: g.activeNpcId === 'keeper' && g.nodeId === 'finale' ? undefined : who?.pos?.clone().setY(1.6) }); if (h.voiced) audio.duck(0.35, h.duration * 1000); audio.warmTalk(g.activeNpcId, node.lines.slice(g.lineIndex + 1));
    }; const hush = useGame.subscribe(voice);
    const talkKeys = () => { const g = game(), send = (d) => window.dispatchEvent(new CustomEvent('dialogue', { detail: d })); if (!g.activeNpcId) return; if (input.pressed('interact')) send('advance'); const y = input.move.y; if (Math.abs(y) > 0.5 && !talkKeys.y) send(y > 0 ? 'up' : 'down'); talkKeys.y = Math.abs(y) > 0.5; };

    const card = (id) => { const g = info[id], rec = ctx.saves.records(id); game().setGate({ ...g, sel: defaultPick(g, save.get('last', {})[id]), difficulties: g.difficulties.map((d) => ({ ...d, best: rec[d.id] || null })) }); };
    // Whoever you face wins over whoever is merely closer.
    const findNear = () => {
      const p = body.position; let best = null; for (const id of EMBERS) { const g = gates[id], dx = p.x - g.pos.x, dz = p.z - g.pos.z, f = dx * g.out.x + dz * g.out.z, s = Math.abs(dx * g.out.z - dz * g.out.x); if (f > -0.5 && f < 5.4 && s < 3.4) best = { gate: id }; }
      if (!best) { let d = 1e9; for (const c of cast.list) { const to = Math.atan2(c.pos.x - p.x, c.pos.z - p.z), e = c.dist - 0.5 * Math.cos(to - motor.yaw) + 1.6 * Math.cos(to - cam.yaw); if (!c.hidden && c.dist < c.reach && e < d) { d = e; best = { who: c }; } } } return best;
    };
    const same = (a, b) => a?.gate === b?.gate && a?.who === b?.who;
    refineSoon(); function refineSoon() { ctx.time.after(0.5, () => { refine(ctx, M, () => alive).then(() => hero && refineHero(ctx, hero, () => alive)); probe(); }); }
    let air = 0;
    return {
      start() { push(); if (opts.failed) ui.toast(`${GATES[opts.from]?.title || 'That realm'} would not hold. Its gate has sealed.`); else if (!queue.length && !intro) { goal(); if (!opts.from) ui.title('The Unlit Archive', 'You are the last lamplighter'); } },
      update(dt) {
        time += dt; const g = game(), talking = !!g.activeNpcId, free = !scn && !talking && !leaving;
        if (free && queue.length && time > hold && body.grounded) { hold = time + 1; startScene(queue[0]); if (host.paused) return; }
        const wish = moveToWorld(free ? input.move : { x: 0, y: 0 }, cam.yaw).multiplyScalar(input.down('sprint') ? 6.9 : 4.3); if (leaving && near?.gate) { const q = gates[near.gate]; wish.copy(q.out).multiplyScalar(-3); }
        world.update(); const { jumped, landed } = motor.update(dt, wish, { jump: free && input.consume('jump', 120), holdJump: input.down('jump') }); if (body.position.y < -5) { body.teleport(...SPAWN); }
        holder.position.copy(body.position); holder.position.y += body.smoothY; holder.rotation.y = motor.yaw; if (hero) { if (jumped) { hero.play('jump', { fade: 0.06, force: true }); audio.play('jump', { vol: 0.4 }); } air = body.grounded ? 0 : air + dt; if (body.grounded && (!hero.playing('jump') || landed)) { const v = motor.speed ?? Math.hypot(body.velocity.x, body.velocity.z); hero.locomotion({ x: 0, z: v }, { walk: 1.9, run: 4.55, sprint: 7.2 }); } else if (air > 0.55) hero.play('fall', { fade: 0.2 }); hero.update(dt); } if (landed) audio.play('land', { vol: 0.35 });
        lamp.position.copy(holder.position).add(V(Math.sin(motor.yaw + 1.2) * 0.4, 1.1, Math.cos(motor.yaw + 1.2) * 0.4)); const who = near?.who; if (who && face.intensity < 0.3) face.position.set(who.pos.x, 2.5, who.pos.z).addScaledVector(V(body.position.x - who.pos.x, 0, body.position.z - who.pos.z).normalize(), 1.7); face.intensity = damp(face.intensity, who && face.position.distanceToSquared(who.pos) < 12 ? 9 : 0, 5, dt); cool.position.set(holder.position.x + Math.sin(cam.yaw) * 1.9 - Math.cos(cam.yaw) * 1.4, holder.position.y + 2.5, holder.position.z + Math.cos(cam.yaw) * 1.9 + Math.sin(cam.yaw) * 1.4); sun.update(V(0, 0, 0));
        if (scn) runScene(dt); else { const tall = ctx.camera.aspect < 0.9; cam.fov = tall ? 76 : 60; cam.distance = tall ? 5.4 : 4.7; cam.shoulder = tall ? 0.05 : 0.42; cam.update(dt, body.position, { velocity: body.velocity, speedFov: 5, smoothY: body.smoothY }); holder.visible = cam.dist > 0.9; }
        talkKeys(); if (scn) holder.visible = true;
        // embers: one wing, one glow, one sky each
        for (const id of EMBERS) shown[id] = damp(shown[id], home[id] ? 1 : 0, 0.9, dt); const all = lantern.level, { hollowbrook: tr, cinderfall: wo, sunder: li } = shown; room.wings.west.on.value = Math.max(tr, all > 0.9 ? 1 : 0); room.wings.east.on.value = wo; const fl = 1 + 0.04 * Math.sin(time * 7.3) * Math.sin(time * 3.1), heat = (tr + wo + li) / 3; const share = 1 - 0.3 * all; wings.west.intensity = tr * 105 * fl * share; wings.east.intensity = wo * 105 * fl * share; hemi.color.copy(cold).lerp(warm, heat * 0.45); hemi.groundColor.copy(under).lerp(glow, heat * 0.7); hemi.intensity = 1.4 + heat * 0.55; room.lift = tr; room.chart.u.uGlow.value = 0.13 + 0.12 * wo + 0.75 * li; room.sea.u.uWarm.value = all; sky.u.uStars.value = 0.5 + li * 1.1; sky.u.uCloud.value = 0.45 - li * 0.2; flies.alpha?.(all * 0.8);
        if (wave >= 0) { wave += dt * 9; room.chart.u.uWave.value = wave; if (wave > 24) { wave = -1; room.chart.u.uWave.value = -1; } }
        if (intro && Math.hypot(body.position.x - SPAWN[0], body.position.z - SPAWN[2]) > 4) meet(); room.chart.u.uCall.value = damp(room.chart.u.uCall.value, scn || countEmbers(home) === 3 ? 0 : near?.gate ? 0.2 : 1, 1.5, dt); room.update(dt, time); lantern.update(dt, time); cast.update(dt, time, body.position, talking || !!scn, g.activeNpcId); for (const id of EMBERS) gates[id].update(dt, time, near?.gate === id);
        if (scn || talking || leaving) { if (!leaving && near) { near = null; game().setGate(null); } ui.prompt(null); } else {
          const n = findNear(); if (!same(n, near)) { near = n; if (n?.gate) card(n.gate); else game().setGate(null); audio.setIntensity(n?.gate ? 0.6 : 0.25 + countEmbers(home) * 0.12); }
          if (near?.gate) { const gt = info[near.gate]; ui.prompt(gt.status === 'open' ? `{interact} Enter ${gt.title}` : null); const pick = game().gate; if (pick && input.device === 'pad') { if (input.pressed('item')) game().pickGate(pick.sel - 1); if (input.pressed('crouch')) game().pickGate(pick.sel + 1); } if (gt.status === 'open' && input.pressed('interact') && pick) enter(pick.difficulties[pick.sel].id); }
          else if (near?.who) { const c = near.who; ui.prompt(c.statue ? '{interact} About Goh Chang Zhe' : `{interact} Talk to ${c.npc.name}`); if (input.pressed('interact')) { audio.play('ui_open'); if (c.statue) ctx.portfolio(c.npc.panel); else { motor.yaw = Math.atan2(c.pos.x - body.position.x, c.pos.z - body.position.z); game().startDialogue(c.id); } } } else ui.prompt(null);
        }
      },
      dispose() { alive = false; hush(); cast.dispose(); lantern.dispose(); game().setGate(null); game().setHub(null); game().closeDialogue(); },
      debug: { castList: () => cast.list, state: () => ({ gates: Object.fromEntries(EMBERS.map((id) => [id, info[id].status])), reasons: EMBERS.map((id) => info[id].reason), cast: Object.fromEntries(cast.list.map((c) => [c.id, c.state])), castMs: Object.fromEntries(cast.list.map((c) => [c.id, c.ms])), near: near?.gate || near?.who?.id || null, scene: scn?.type || null, queue: queue.length, embers: countEmbers(home), lantern: +lantern.level.toFixed(2) }), cam, look: (yaw, pitch = -0.06) => { cam.yaw = yaw; cam.pitch = pitch; cam.first = true; }, lanternAt: LANTERN, wrapAngle },
    };
  },
};
