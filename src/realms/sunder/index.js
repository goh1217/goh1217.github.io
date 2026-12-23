// SUNDER ISLE: an island to run, climb and fly across. Rules live in game.js; this wires them to the engine and the picture.
import { characterAssets } from '../../engine/index.js';
import { Game } from './game.js';
import { View, viewAssets } from './view.js';
import { Hud } from './hud.js';
export default {
  id: 'sunder', title: 'Sunder Isle', genre: 'Open world', blurb: 'Climb anything. Fly from everything. Give a drowned island back its sun.', deathTitle: 'Storm-taken', project: 'project:solar',
  assets: [...characterAssets('wayfarer'), ...viewAssets], sounds: ['jump', 'land', 'sail_open', 'step_grass', 'step_stone', 'sword_whoosh', 'pickup', 'cloth'], theme: { accent: '#ffc064', tint: '#1b2733' }, far: 1100, grade: { exposure: 1.3, saturation: 1.12, contrast: 1.06 },
  controls: { bindings: { jump: ['Space'], dodge: ['Mouse2', 'KeyC', 'KeyX'], sprint: ['ShiftLeft', 'ShiftRight'] }, labels: { jump: 'Jump, sail', dodge: 'Dodge, let go' }, actions: ['attack', 'dodge', 'jump', 'sprint', 'interact', 'lock', 'map'], touch: ['jump', 'attack', 'dodge', 'interact', 'lock', 'map'] },
  difficulties: [{ id: 'story', label: 'Breeze', blurb: 'Long tides, soft claws.' }, { id: 'standard', label: 'Gale', blurb: 'The storm means it.' }, { id: 'nightmare', label: 'Tempest', blurb: 'It has your name.' }],
  async create(ctx) {
    const g = new Game(ctx); ctx.track(g.world); ctx.player = { body: g.player.body, actor: g.player.actor, camera: g.player.cam }; const view = (g.view = await View.create(ctx, g)), hud = new Hud(ctx, g);
    ctx.audio.reverb('outdoor'); const wind = ctx.audio.loop('wind', { bus: 'amb', vol: 0.5 }), rain = ctx.audio.loop('rain', { bus: 'amb', vol: 0.5 }), glide = ctx.audio.loop('glider', { vol: 0 }), lift = ctx.audio.loop('updraft', { bus: 'amb', vol: 0 }); ctx.audio.loop('sea', { bus: 'amb', vol: 0.22 }); ctx.audio.music(g.run.heart ? 'dawn' : 'isle', { intensity: 0.25 }); let mus = 0;
    return {
      update(dt, rdt) { if (hud.mapOpen) { g.frozen = true; hud.update(rdt); view.update(0); return; } g.frozen = false; g.update(dt); view.update(dt); hud.update(rdt); if ((mus -= rdt) < 0) { mus = 0.2; const P = g.player; wind?.vol(0.25 + g.storm * 0.4 + (P.mode === 'glide' ? 0.15 : 0), 0.4); rain?.vol(g.storm * 0.5, 0.4); const gl = P.mode === 'glide', rush = gl ? Math.min(1, P.air / 24) : Math.min(1, Math.max(0, -P.body.velocity.y - 6) / 22); glide?.vol(gl ? 0.18 + rush * 0.55 : rush * 0.4, 0.25); glide?.rate(0.78 + rush * 0.6); lift?.vol(g.liftNear() * (gl ? 0.6 : 0.4), 0.4); ctx.audio.setIntensity(g.heart.active ? 1 : g.foes.some((f) => f.st !== 'idle' && f.actor.distanceTo(P.actor) < 20) ? 0.75 : P.mode === 'glide' ? 0.45 : 0.2); } },
      async start() { if (g.run.done) { const i = await ctx.ui.choice({ text: 'The isle is at peace.', options: ['Walk in the dawn', 'Call back the storm'] }); if (i === 1) { g.newStorm(); view.reset(); } } else if (!g.run.relays || g.run.way === 'start') ctx.ui.title('Sunder Isle', 'Four relays. One spire'); },
      respawn() { g.respawn(); }, restartCheckpoint() { g.respawn(); }, setDifficulty(id) { g.setDifficulty(id); }, dispose() { view.dispose(); },
      debug: { state: () => g.state(), g, view, hud, teleport: (x, y, z) => g.player.place(x, y, z) },
    };
  },
};
