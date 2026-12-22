# Engine quick reference
`import { ... } from '../../engine/index.js'`. Metres, seconds, radians, Y up. Working example of nearly everything: `src/realms/_testbed/index.js`.
Boot: `/play/?realm=<id>&debug=1&difficulty=standard&quality=high`. Without `debug=1` you get the title/difficulty screen. `src/realms/registry.js` finds `src/realms/<id>/index.js` by itself.

## Realm module
```js
export default {
  id: 'cinderfall', title: 'Cinderfall', genre: 'Soulslike', blurb: 'One sentence.', deathTitle: 'Extinguished', project: 'project:bizview',
  assets: ['/realms/cinderfall/env.glb', { url: '/x.webp', optional: true }],   // or (quality) => [...]; *lightmap* / *_lm* files load as lightmaps
  sounds: ['parry', 'slam'],            // rendered before play starts; everything else warms up in the background
  theme: { accent: '#e0a552', tint: '#2a2118' }, grade: { saturation: .9 }, far: 600,
  controls: { bindings: { dodge: ['Space'], jump: ['KeyF'] }, pad: { dodge: [1] }, labels: { heavy: 'Charged blow' },
              actions: ['attack', 'dodge', ...],               // listed in the pause menu
              touch: ['attack', 'dodge', 'parry', 'heavy', 'lock', 'heal', 'interact', 'map'] }, // first = big thumb button, max 8 in the arc; {action,label,icon,toggle,top}
  difficulties: [{ id: 'story', label, blurb }, { id: 'standard', ... }, { id: 'nightmare', ... }],
  async create(ctx) {
    return { update(dt, realDt) {}, fixedUpdate(dt) {}, frame(realDt) {}, start() {},   // only update + dispose are required
      respawn() {}, restartCheckpoint() {}, setDifficulty(id) {}, dispose() {}, debug: { state: () => ({}), god(b) {}, teleport(x, y, z) {} } };
  },
};
```
- `update(dt)`: variable step up to 1/30, scaled by hitstop/slowmo. Put the player and camera here (smooth on any monitor). `fixedUpdate`: exact 1/60, for heavy AI. `frame`: once per drawn frame, never during `__pq.step`.
- Set `ctx.player = { body, actor }` so `__pq.teleport/state` work. Define `respawn()`: without it death reloads the whole realm.
- The scene, assets, fx, audio and anything passed to `ctx.track(x)` are disposed for you (tracked objects with `update(dt)` are also ticked). Realm-made textures not in the scene: dispose yourself.
- Never use `setTimeout`/`Date`: use `ctx.time.after(s, fn)`, `.every`, `await ctx.time.wait(s)`, `ctx.time.now`. They respect pause, slowmo and `step`.
- Adding or removing lights during play recompiles all materials (big hitch). Create them up front and animate `intensity`; use `fx.light` for flashes.

## ctx
`scene camera renderer difficulty save saves time assets input audio fx ui settings events touch quality atmosphere debug{enabled,god}`
- `ctx.sky(opts, {visible=true, env=.6})` -> Sky: gradient, sun/moon, clouds, stars, and image-based light. opts `{top,horizon,ground,sunColor,sunDir(Vector3 to the sun),sunSize,sunIntensity,clouds 0..1,cloudColor,cloudDark,stars,speed}`. `sky.set({...})` live, `sky.flash(0..1)` lightning, `sky.bakeEnvironment(i)` refreshes reflections. Interiors: `{visible:false, env:.3}`. A dim neutral environment exists by default.
- `ctx.sun({dir:[x,y,z] to sun, color, intensity, extent:26})` -> call `sun.update(playerPos)` each tick; stable shadows.
- `ctx.atmosphere.set({color, density, height, falloff, sunDir, sunColor, sunAmount, max})`: height fog on every material. Materials with their own `onBeforeCompile` must call `patchFog(shader)` in it.
- `ctx.save.get(k, default)` / `.set(k, v)`; `ctx.saves.embers()`, `ctx.saves.records(id)` (hub).
- `ctx.complete({time, rank:'S'..'D', stats:{Deaths:3}})` results screen. `ctx.die({cause, hint, delay:.7, auto:2.6})` -> Promise after respawn; any key skips. `ctx.exit()`, `ctx.pause()`, `ctx.portfolio('project:safelah')`.
- `ctx.events.on('quality'|'settings'|'pause'|'resume'|'complete'|'start', fn)`.

## Assets
```js
const env = await ctx.assets.gltf('/realms/x/env.glb');  scene.add(env.scene);          // shared instance; meshopt ok
applyLightmap(env.scene, await ctx.assets.lightmap('/realms/x/lm.webp'), { intensity: 1, range: 1 }); // meshes with uv1; sRGB image = diffuse light / range
const t = await ctx.assets.texture(url, { srgb: false, repeat: [4, 4] });  const j = await ctx.assets.json(url);
```
Bakes made with `art/scripts/lib/bake.py` ship a manifest with directional maps; prefer `applyBaked(env.scene, await loadBaked(ctx.assets, '/realms/x/env_lm.json'))` and `ProbeGrid` for characters (header of `bakedlight.js`).
Lightmapped meshes ignore diffuse environment light and dim their reflections where the bake is dark.

## Input
`input.move {x,y}` (y forward), `input.look {dx,dy}` (radians, already scaled), `down pressed released held(a)` seconds, `buffered(a, ms=180)`, `consume(a, ms)`, `label(a)`, `rumble(strong, weak, ms)`, `device`, `enabled=false` for cutscenes.
Actions: attack heavy dodge jump sprint interact lock heal parry crouch light map pause item. Defaults: LMB/J, R/K, X, Space, Shift, E, Q/MMB/Tab, 1/H, RMB/L, C, F, M, Esc/P, 2/G. Avoid Ctrl (Ctrl+W closes the tab).
Use `consume` for attack, dodge, jump; `pressed` for interact.

## Collision and movement
```js
const world = ctx.track(new CollisionWorld());
world.addObject(env.scene, { surface: (m) => m.userData.surface || 'stone', filter: (m) => /^COL_/.test(m.name) }); // visual or collider meshes
world.addBox([x,y,z], [w,h,d], yaw, 'wood');  world.addCylinder([x,y0,z], r, h);  world.setHeightfield({ heights, nx, nz, size:[420,420], surfaceAt:(x,z,ny)=>'grass' });
world.build();                                                    // once, after static geometry
const door = world.addMover({ size:[1,2,.1], offset:[.5,1,0] }, { position:[..], surface:'wood' });  door.setYaw(a); door.enabled = false;
// each tick: move movers -> world.update() -> move bodies. Riders are carried.
const body = world.createBody({ radius:.35, height:1.75, step:.35, slope:48, gravity:22 }), motor = new CharacterMotor(body, { jumpSpeed: 7.4 });
const wish = moveToWorld(input.move, cam.yaw).multiplyScalar(4.6);
const { jumped, landed } = motor.update(dt, wish, { jump: input.consume('jump', 120), holdJump: input.down('jump'), face: yawOrNull });
model.position.copy(body.position); model.position.y += body.smoothY; model.rotation.y = motor.yaw;
```
Body: `position` (feet) `velocity grounded surface groundNormal airTime fallSpeed touchingWall wallNormal`; `teleport(x,y,z)`, `jump(v)`, `move(dt,{gravity})` for direct control (climb, glide), `solid`, `mass`. `motor.impulse` adds one-off velocity. When knockback is mixed into `wish`, pass `face: motor.yaw` or the character turns.
Queries: `raycast(o, dirUnit, max, {ignore: mover})`, `sphereCast(o, dir, max, r)` -> `{point, normal, distance, surface, mover}|null`; `lineOfSight(a,b)`, `groundAt(x,z,fromY)`, `heightAt`, `overlaps(feet,r,h)`, `debugMesh()`.
Surfaces: stone wood dirt grass sand metal water carpet ash gravel snow -> `audio.play('step_' + body.surface, {pos: body.position})`.

## Navigation
```js
const nav = NavGrid.fromWorld(world, { bounds:{minX,maxX,minZ,maxZ,minY,maxY}, cell:.4, radius:.32 }); // all storeys and stairs; about 0.2 s for 40x30 m, do it in create()
nav.setBlocked(box3, true);  nav.path(a, b, { costAt: (node) => 0 });  nav.randomNear(p, 4, 12, r);
const f = new PathFollower(nav);  const dir = f.update(dt, pos, goal);  // f.arrived, f.failed
```
Movers are ignored when building; block closed doors with `setBlocked`.

## Cameras
```js
const cam = new ThirdPersonCamera(ctx, world, { distance:4.4, height:1.55, shoulder:.32, fov:58, recenter:1.6 });
cam.snapBehind(charYaw);  cam.update(dt, body.position, { velocity: body.velocity, lockTarget: vec3OrNull, speedFov: 6, smoothY: body.smoothY });  cam.kick(4); cam.aim = 0..1; // cam.dist < .9: hide the hero
const fp = new FirstPersonCamera(ctx, world, { height:1.62, crouchHeight:.95, fov:66 });  fp.onStep = (foot, speed) => {};
fp.update(dt, body.position, { speed: motor.speed, grounded, crouch, lean: -1..1, smoothY });  fp.land(body.fallSpeed);  fp.sway.x // lag for held items
```
`cam.yaw` 0 looks down -Z; characters at yaw 0 face +Z, so character yaw = cam.yaw + PI. `forwardFrom(yaw, pitch)`. ctx.camera is in the scene, so held items can be its children.

## Combat
```js
const hero = new CombatActor({ team:'player', hp:100, stamina:100, poise:30, ctx }), foe = new CombatActor({ team:'enemy', hp:80, armor:.1, ctx });
hero.pos.copy(body.position); hero.yaw = motor.yaw; hero.update(dt);           // every tick; add actor.knock to the wish velocity
if (hero.spend(18)) ...; hero.drain(9, dt); hero.iframes(.3, .05); hero.parry(.18); hero.blocking = true; hero.heal(40); hero.revive();
const blade = new WeaponSweep(hero, { node: anim.bone('weaponR'), from:[0,0,0], to:[0,1.1,0], radius:.12, world });
blade.begin({ damage:24, poise:20, knock:3, parryable:true, blockable:true, stamina:20, hitstop:60 });
for (const { target, result, point } of blade.update(enemies)) {}  blade.end();   // update after animation; blade.onWall = first wall hit
foe.events.on('hit', ({ damage, point, dir, part, result, attacker }) => fx.impact('armor', point, dir));
```
Results: ignored evaded parried blocked guardbreak hit stagger kill. Events: hit blocked parried evaded stagger guardbreak death heal; on attackers dealt wasBlocked wasParried. `actor.staggered` counts down. Hitstop is automatic when `ctx` is given.
Bone hurtboxes: `hurt:[{ bone, a:[0,0,0], b:[0,.3,0], r:.18, part:'head', mult:1.5 }]`. Also `arcHit(owner, targets, attack, {range, angle})`, `new Projectiles({scene, world, mesh, onImpact}).fire({pos, vel, attack, owner, gravity})` + `.update(dt, targets)`.

## Characters
```js
assets: [...characterAssets('wayfarer', 'hollow')]                      // glb files + shared anims
const a = await loadCharacter(ctx, 'hollow');  scene.add(a.root);          // new instance each call
await loadCharacter(ctx, 'hollow', { variant: 'hood' });                  // hollow looks: 'helmet' (kettle hat, padded coif) | 'hood' (cowl, mantle) | 'broken' (half cuirass, split mask); omit = as sculpted
// same thing as a url: ctx.assets.gltf(characterUrl('hollow', 'hood')); preload: characterAssets('hollow', 'hollow:hood')
a.locomotion({ x, z }, { walk:1.9, run:5, sprint:7.2 });                   // every tick with character-space velocity; feet match ground speed
a.play('attack1', { fade:.1, speed:1, onEnd });  a.play('drink', { layer:'upper', hold:false });  a.stopUpper();
const [s, e] = a.window('attack1');  a.onEvent('attack1', s, () => blade.begin(atk));  a.onFootstep = (foot, speed) => {};
a.attach('weaponR', sword);  a.time; a.playing('roll'); a.uniqueMaterials().tint(0xffffff, .6); a.update(dt);
```
Calling `locomotion` takes the body back from a one-shot, so skip it while one plays. Any glTF works: `new CharacterAnimator(gltf, { clips:[anims], meta })`.

## FX
`fx.shake(.15 light|.35 heavy|.7 slam)`, `shove(x,y)`, `flash(color, ms, alpha)`, `vignette(v, color)` (persistent), `pulse(v)`, `aberrate(v)`, `grain(v)`, `grade({exposure, saturation, contrast, temperature, lift, gamma, gain, vignette, bloom, bloomThreshold, ao, aoRadius, desaturate, tonemap:'aces'|'agx'}, ms)`.
`fx.impact('flesh'|'armor'|'stone'|'block'|'parry', point, dir, power)` = particles + light + shake + sound + rumble.
`fx.particles(preset, pos, {count, scale, power, dir, color})`, `const e = fx.emitter(preset, pos, {rate}); e.pos; e.stop()`. Presets: embers sparks parry flash ash cinders puff dust smoke fire chips splash heal motes pickup ring shock storm glint. A preset object also works (see PRESETS).
`fx.ambient('dust'|'embers'|'ash'|'snow'|'rain'|'fireflies', {count, box, vel})` -> `.wind(x,y,z) .alpha(v)`. `fx.trail(node, {from, to, color})` -> `.start() .stop()`. `fx.decal('scorch'|'ash'|'crack'|'dust', pos, normal, size)`.
`fx.shaft({from, to, r0, r1, color, intensity})`, `fx.fog({center, size, count, color, alpha, scale})`, `fx.light(pos, color, intensity, ms)`, `fx.sys.tint(color)` = light level for smoke and ash.

## Audio
`audio.play(name, {pos, vol, rate, delay, wet, hrtf, bus:'amb'})`, `const h = audio.loop(name, {pos: object3DorVector3, vol, fade}); h.vol(v, s); h.rate(v); h.occlude(0..1); h.stop(fade)`. `audio.reverb('none'|room corridor manor hall chapel cave courtyard outdoor)`, `duck(amount, ms)`, `lowpass(0..1)`, `audio.occluder = (pos) => 0..1` (checked for loops).
`audio.music('hub'|hollow cinder boss isle storm dawn, {intensity})`, `setIntensity(0..1)`, `music(null)`. `audio.speak({text, pitch:120, seed, phone:true, menace:0..1, scale, pos}).duration`: wordless voice to go with `ui.subtitle`.
Sounds: step_* land cloth armor_rattle roll jump sword_whoosh heavy_whoosh sword_draw hit_flesh hit_armor hit_stone hit_wood parry block guard_break critical slam explosion bow arrow_hit coin_burst boss_roar shrine pickup cinders flask level_up door_creak door_open door_close door_locked unlock drawer paper gate lever chest ui_move ui_select ui_back ui_open objective error phone_pickup phone_hangup phone_dial line_static gasp hurt heartbeat stalker_step stalker_click stalker_scream whisper sting_scare thunder house_creak drip sail_open relay_on zap victory death boss_intro discover warning.
Loops: lift phone_ring line_hum line_hum_low dial_tone breath breath_scared stalker_drone wind rain fire sea forest night room_tone glider updraft beam.

## UI
`ui.root` (your HUD div; pointer-events off, set `auto` on buttons), `toast(text)`, `subtitle(speaker, text, ms)`, `prompt('{interact} Answer')` / `prompt(null)`, `objective(text)`, `title(big, small)`, `await ui.fade(0|1, ms)`, `ui.meter(ui.root, {fill, width, height}).set(0..1)`.
`const i = await ui.choice({ text, options:['Hang up', 'Stay'], ms: 8000 })` -> index or -1. Live, works with the mouse captured (1-9, arrows + E, pad, tap); `ui.cancelChoice()`. Restyle with CSS variables --accent --paper --serif.

## Debug hooks (debug=1)
`__pq.ready`, `.ctx`, `.realm`, `.step(seconds)` (about 100x real time, returns state), `.manual(true)` stops the real-time sim, `.render()` draws once after stepping, `.god(b)`, `.teleport(x,y,z)`, `.state()`, `.input.press(action, ms, delayMs) .move(x,y) .move(null) .look(dx,dy) .release()`.
Bot presses run on sim time. Pattern: `manual(true)`, act, `step(.5)`, `render()`, then `p.shot()`. Budgets: `state().calls / triangles / p95`.

## Tests
`node tools/verify-realms.mjs [area]` runs `tools/verify/<area>.mjs`: `export default async ({ test, assert, near }) => { test('name', () => {...}) }`. Import engine files directly (`src/engine/combat.js`), not `index.js`, which needs a browser.
