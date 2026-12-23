// CINDERFALL layout: pure data, no three.js. Metres, Y up, north = -Z, player starts in the south looking north.
// Collision and game logic read this file; env.js (or a future env.glb with the same origin) only draws it.
//
//   causeway (y0) -> gatehouse -> COURT (y0, shrine 1) -> street (y0) -> SQUARE (y1.6) -> west stair -> terrace (y4) -> CHAPEL (y4, Warden)
//   chapel -> vestry -> LIFT down to the court (shortcut 1);  chapel -> tower stair -> bridge over the street (y8) -> RAMPART (y8)
//   -> forecourt (y6, shrine 2, lever opens the great portcullis = shortcut 2 down to the square) -> ash veil -> THRONE HALL (y6)
//   optional: counting cellar off the street (flask shard), counting tower at the rampart's south end (weapon art, elite)

const solids = [], decor = [], lights = [];
let zone = '';
/** Axis box from min/max corners. mat: tiled PBR set, sf: footstep surface, vis:false = collider only. */
const box = (x0, x1, y0, y1, z0, z1, mat = 'stone_blocks', o = {}) => { solids.push({ kind: 'box', zone, min: [x0, y0, z0], max: [x1, y1, z1], mat, sf: 'stone', ...o }); };
const floor = (x0, x1, z0, z1, y, mat = 'flagstone', o = {}) => box(x0, x1, y - (o.t ?? 1), y, z0, z1, mat, { part: 'floor', ...o });
const wall = (x0, x1, z0, z1, y0, y1, mat, o) => box(x0, x1, y0, y1, z0, z1, mat, { part: 'wall', ...o });
/** Low wall the player cannot pass or fall over. */
const parapet = (x0, x1, z0, z1, y, h = 1.05, o = {}) => box(x0, x1, y - 0.4, y + h, z0, z1, 'stone_blocks', { part: 'parapet', ...o });
/** Solid steps climbing along dir ('n' -z, 's' +z, 'e' +x, 'w' -x) from y0 to y1. */
const stairs = (x0, x1, z0, z1, y0, y1, dir, base = y0 - 1, mat = 'stone_plain') => {
  const n = Math.round((y1 - y0) / 0.2), dy = (y1 - y0) / n, L = dir === 'n' || dir === 's' ? z1 - z0 : x1 - x0, d = L / n;
  for (let i = 0; i < n; i++) { const top = y0 + dy * (i + 1), a = i * d, b = L; const o = { part: 'step' };
    if (dir === 'n') box(x0, x1, base, top, z1 - Math.min(b, a + d), z1 - a, mat, o); else if (dir === 's') box(x0, x1, base, top, z0 + a, z0 + Math.min(b, a + d), mat, o);
    else if (dir === 'e') box(x0 + a, x0 + a + d, base, top, z0, z1, mat, o); else box(x1 - a - d, x1 - a, base, top, z0, z1, mat, o); }
};
const column = (x, z, y0, y1, r = 0.5, mat = 'stone_plain') => solids.push({ kind: 'cyl', zone, at: [x, y0, z], r, h: y1 - y0, mat, sf: 'stone', part: 'column' });
/** Decor with an optional collider box (size) */
const prop = (type, x, y, z, yaw = 0, o = {}) => { decor.push({ type, zone, at: [x, y, z], yaw, ...o }); };
const light = (type, x, y, z, o = {}) => lights.push({ type, zone, at: [x, y, z], color: 0xff8a3c, power: 26, range: 13, ...o });

// ------------------------------------------------------------------ causeway
zone = 'causeway';
floor(-3.5, 3.5, 44, 72, 0, 'ash_cobble', { t: 1.6 });
parapet(-4.1, -3.5, 44, 72.6, 0); parapet(3.5, 4.1, 44, 72.6, 0); parapet(-4.1, 4.1, 72, 72.6, 0, 0.75);
for (const z of [48, 54, 60, 66]) for (const s of [-1, 1]) prop('pier', s * 3.8, 0, z);
for (const z of [51, 63]) prop('lamp', -3.8, 1.05, z); prop('lamp', 3.8, 1.05, 57);
light('lamp', -3.4, 2.7, 63, { power: 12, range: 9 }); light('lamp', 3.4, 2.7, 57, { power: 12, range: 9 });
prop('banner', -2.6, 6.4, 44.02, 0, { w: 1.1, h: 3.8 }); prop('banner', 2.6, 6.4, 44.02, 0, { w: 1.1, h: 3.8 });
prop('rubble', -2.6, 0, 58.5, 0.4, { r: 0.9 }); prop('rubble', 2.7, 0, 49, 1.8, { r: 0.8 }); prop('corpse', 2.3, 0, 61.5, 0.8); prop('corpse', -2.2, 0, 47.2, 2.4); prop('ashdrift', -2.4, 0, 52, 0, { r: 2 });
box(-3.4, -1.9, 0, 0.8, 57.8, 59.2, 'stone_blocks', { vis: false, part: 'prop' });

// ------------------------------------------------------------------ gatehouse
zone = 'gate';
floor(-2, 2, 40, 44, 0, 'ash_cobble');
wall(-11, -2, 40, 44, -2, 13); wall(2, 11, 40, 44, -2, 13); wall(-2, 2, 40, 44, 4.4, 13);
prop('arch', 0, 0, 44.05, 0, { w: 4, h: 4.4 }); prop('arch', 0, 0, 39.95, Math.PI, { w: 4, h: 4.4 }); prop('portcullisUp', 0, 3.7, 42, 0, { w: 4 });
prop('towertop', -6.5, 13, 42, 0, { w: 9, d: 4.2 }); prop('towertop', 6.5, 13, 42, 0, { w: 9, d: 4.2 });

// ------------------------------------------------------------------ court (shrine 1)
zone = 'court';
floor(-10, 10, 22, 40, 0, 'flagstone');
wall(10, 11, 22, 40, -1, 8.5); wall(-11, -10, 32, 40, -1, 8.5); wall(-11, -10, 22, 28, -1, 8.5); wall(-11, -10, 28, 32, 3.2, 8.5);
wall(-11, -2.5, 21, 22, -1, 7.4); wall(2.5, 11, 21, 22, -1, 7.4); wall(-2.5, 2.5, 21, 22, 4.2, 7.4);
prop('arch', 0, 0, 22.05, 0, { w: 5, h: 4.2 }); prop('arch', 0, 0, 20.95, Math.PI, { w: 5, h: 4.2 }); prop('arch', -9.95, 0, 30, Math.PI / 2, { w: 4, h: 3.2 });
prop('shrine', -4.5, 0, 34, 0.5, { id: 'gate' }); box(-4.95, -4.05, 0, 1.1, 33.55, 34.45, 'stone_plain', { vis: false, part: 'prop' });
prop('desk', 6.4, 0, 33.6, -1.9); box(5.7, 7.1, 0, 0.9, 33, 34.2, 'planks_dark', { vis: false, part: 'prop', sf: 'wood' });
prop('ledgers', 8.6, 0, 35.2, -2.3); prop('ledgers', 8.8, 0, 32, -1.2); box(8, 10, 0, 1.6, 31.4, 36, 'wood_dark', { vis: false, part: 'prop' });
prop('brazier', -8, 0, 25, 0); box(-8.4, -7.6, 0, 1.1, 24.6, 25.4, 'iron_rusted', { vis: false, part: 'prop' }); light('brazier', -8, 1.7, 25);
prop('brazier', 8, 0, 25, 0); box(7.6, 8.4, 0, 1.1, 24.6, 25.4, 'iron_rusted', { vis: false, part: 'prop' }); light('brazier', 8, 1.7, 25);
light('shrine', -4.5, 1.6, 34, { color: 0xffc477, power: 18, range: 9 });
prop('deadtree', 5, 0, 27.5, 1); box(4.7, 5.3, 0, 3, 27.2, 27.8, 'bark', { vis: false, part: 'prop' }); prop('ashdrift', 7, 0, 38, 0, { r: 2.6 }); prop('strongbox', 8.8, 0, 38.4, -2.5); box(8.3, 9.4, 0, 0.7, 38, 38.9, 'wood_dark', { vis: false, part: 'prop' }); prop('ashdrift', -8, 0, 38.4, 0, { r: 2.2 });
prop('banner', -9.95, 7.2, 36, Math.PI / 2, { w: 1.6, h: 4 }); prop('banner', 9.95, 7.2, 29, -Math.PI / 2, { w: 1.6, h: 4 }); prop('rubble', -8.6, 0, 27.4, 2, { r: 0.7 });

// lift passage + shaft (shortcut 1)
zone = 'lift';
floor(-21, -10, 28, 32, 0, 'stone_blocks'); wall(-21, -11, 27, 28, -1, 4); wall(-21, -11, 32, 33, -1, 4); box(-21, -11, 3.2, 4, 28, 32, 'stone_plain', { part: 'ceiling' });
floor(-25, -21, 28, 32, 0, 'stone_plain', { t: 1.2 }); wall(-26, -25, 27, 33, -1, 13, 'brick_old'); wall(-25, -20, 32, 33, -1, 13, 'brick_old'); wall(-21, -20, 28, 32, 3.2, 13, 'brick_old');
wall(-20, -20, 27, 28, 0, 0.01, 'brick_old', { vis: false }); wall(-25, -24.5, 27, 28, -1, 13, 'brick_old'); wall(-21.5, -20, 27, 28, -1, 13, 'brick_old'); wall(-24.5, -21.5, 27, 28, 7.2, 13, 'brick_old'); wall(-24.5, -21.5, 27, 28, -1, 4, 'brick_old');
light('lamp', -16, 2.5, 30, { power: 9, range: 8 }); prop('walllamp', -16, 2.4, 31.95, Math.PI); prop('arch', -20.95, 0, 30, Math.PI / 2, { w: 4, h: 3.2 });

// ------------------------------------------------------------------ street of stalls
zone = 'street';
floor(-4.5, 4.5, 6, 22, 0, 'ash_cobble');
wall(4.5, 11, 1, 21, -1, 7.4, 'brick_old', { facade: 'w' }); wall(-10.5, -4.5, 1, 11.5, -1, 7.4, 'plaster_ruined', { facade: 'e', keep: 'cellar' }); wall(-10.5, -4.5, 14.5, 21, -1, 7.4, 'brick_old', { facade: 'e', keep: 'cellar' }); wall(-10.5, -4.5, 11.5, 14.5, 3, 7.4, 'brick_old');
floor(-10.5, -4.5, 11.5, 14.5, 0, 'ash_cobble');
prop('stall', 3.3, 0, 17.5, -Math.PI / 2, { cloth: 0x7a2f22 }); box(2.5, 4.3, 0, 1.05, 16.2, 18.8, 'planks_dark', { vis: false, part: 'prop', sf: 'wood' });
prop('stall', -3.3, 0, 17.8, Math.PI / 2, { cloth: 0x6a5a34 }); box(-4.3, -2.5, 0, 1.05, 16.5, 19.1, 'planks_dark', { vis: false, part: 'prop', sf: 'wood' });
prop('stall', 3.3, 0, 10, -Math.PI / 2, { cloth: 0x3d4a45, broken: true }); box(2.5, 4.3, 0, 1.05, 8.7, 11.3, 'planks_dark', { vis: false, part: 'prop', sf: 'wood' });
prop('crates', -3.7, 0, 8.4, 0.3); box(-4.4, -2.9, 0, 1.2, 7.6, 9.2, 'wood_dark', { vis: false, part: 'prop', sf: 'wood' });
prop('coins', 1.8, 0, 14.6, 0, { r: 0.5 }); prop('awning', -4.5, 3.6, 8, Math.PI / 2, { w: 3 }); prop('awning', 4.5, 3.6, 13.6, -Math.PI / 2, { w: 3 }); prop('signboard', 4.5, 4.4, 20, -Math.PI / 2); prop('signboard', -4.5, 4.3, 20, Math.PI / 2);
light('lamp', 4.0, 3.2, 14, { power: 14, range: 9 }); prop('walllamp', 4.48, 3.1, 14, -Math.PI / 2); light('lamp', -4.0, 3.2, 10, { power: 12, range: 9 }); prop('walllamp', -4.48, 3.1, 10, Math.PI / 2);
stairs(-3, 3, 2, 6, 0, 1.6, 'n'); wall(-4.5, -3, 1, 6, -1, 2.6, 'stone_blocks'); wall(3, 4.5, 1, 6, -1, 2.6, 'stone_blocks');

// counting cellar (optional: flask shard)
zone = 'cellar';
floor(-17, -10.5, 7, 17, 0, 'planks_dark', { sf: 'wood' }); wall(-18, -17, 6, 18, -1, 4, 'brick_old'); wall(-17, -10.5, 6, 7, -1, 4, 'brick_old'); wall(-17, -10.5, 17, 18, -1, 4, 'brick_old'); box(-17, -10.5, 3, 4, 7, 17, 'planks_dark', { part: 'ceiling' });
prop('shelf', -13, 0, 7.4, 0); prop('shelf', -15, 0, 7.4, 0); box(-16.2, -11.8, 0, 2, 7, 7.7, 'wood_dark', { vis: false, part: 'prop' }); prop('coins', -15.8, 0, 15.6, 0, { r: 1.1 }); prop('crates', -11.4, 0, 16.2, 1); box(-12.2, -10.6, 0, 1.2, 15.5, 17, 'wood_dark', { vis: false, part: 'prop' });
light('lamp', -14, 2.4, 12, { power: 11, range: 9, color: 0xffa04a }); prop('hanglamp', -14, 3, 12);

// ------------------------------------------------------------------ tally square
zone = 'square';
floor(-12, 12, -16, 2, 1.6, 'flagstone', { t: 2 });
wall(-13, -4.5, 1, 2, 0, 9, 'plaster_ruined', { facade: 'n' }); wall(4.5, 13, 1, 2, 0, 9, 'brick_old', { facade: 'n' }); wall(-4.5, -3, 1, 2, 0, 5.8); wall(3, 4.5, 1, 2, 0, 5.8); wall(-4.5, 4.5, 1, 2, 5.8, 7.4); prop('arch', 0, 1.6, 0.95, Math.PI, { w: 6, h: 4.2 }); prop('arch', 0, 1.6, 2.05, 0, { w: 6, h: 4.2 });
wall(-13, -12, -5, 2, 0, 9, 'brick_old', { facade: 'e' }); wall(-13, -12, -16, -10, 0, 9, 'plaster_ruined', { facade: 'e' }); wall(-13, -12, -10, -5, 5.8, 9); prop('arch', -11.95, 1.6, -7.5, Math.PI / 2, { w: 5, h: 4.2 });
wall(12, 13, -16, 2, 0, 7.4, 'brick_old');
wall(-13, -3, -17, -16, 0, 9); wall(3, 11, -17, -16, 0, 9); wall(-3, 3, -17, -16, 6.4, 9); prop('arch', 0, 1.6, -15.95, 0, { w: 6, h: 4.8 });
prop('statue', 0, 1.6, -7, 0); column(0, -7, 1.6, 4.6, 1.9); solids[solids.length - 1].vis = false;
stairs(9.6, 12, -7.8, -1, 1.6, 5, 'n', 0, 'planks_dark'); solids.slice(-17).forEach((s) => { s.sf = 'wood'; });
floor(8, 12, -16, -7.8, 5, 'planks_dark', { t: 0.35, sf: 'wood' }); parapet(7.8, 8, -16, -7.8, 5, 0.95, { mat: 'wood_dark', sf: 'wood' }); parapet(8, 9.6, -7.9, -7.7, 5, 0.95, { mat: 'wood_dark', sf: 'wood' }); parapet(9.45, 9.6, -7.8, -3.4, 3.1, 2.0, { mat: 'wood_dark', vis: false }); prop('posts', 8.2, 1.6, -7.9, 0, { h: 3.1 }); prop('posts', 8.2, 1.6, -15.6, 0, { h: 3.1 }); prop('posts', 8.2, 1.6, -11.8, 0, { h: 3.1 });
prop('stall', -10.4, 1.6, -13, Math.PI / 2, { cloth: 0x7a2f22, broken: true }); box(-11.4, -9.5, 1.6, 2.65, -14.4, -11.6, 'planks_dark', { vis: false, part: 'prop', sf: 'wood' });
prop('crates', 6.2, 1.6, 0, 0.2); box(5.4, 7, 1.6, 2.8, -0.8, 0.8, 'wood_dark', { vis: false, part: 'prop' }); prop('brazier', -5.4, 1.6, -14.6); box(-5.8, -5, 1.6, 2.7, -15, -14.2, 'iron_rusted', { vis: false, part: 'prop' }); light('brazier', -5.4, 3.3, -14.6); prop('brazier', 5.4, 1.6, -14.6); box(5, 5.8, 1.6, 2.7, -15, -14.2, 'iron_rusted', { vis: false, part: 'prop' }); light('brazier', 5.4, 3.3, -14.6);
prop('corpse', -4.2, 1.6, -3, 1); prop('coins', 1.6, 1.6, -4.4, 0, { r: 0.7 }); prop('ashdrift', -9, 1.6, -1, 0, { r: 2.2 }); prop('banner', -11.95, 8.4, -2, Math.PI / 2, { w: 1.6, h: 4 }); prop('banner', -7, 8.6, -15.95, 0, { w: 1.8, h: 5 }); prop('banner', 7, 8.6, -15.95, 0, { w: 1.8, h: 5 });

// ------------------------------------------------------------------ west stair + terrace
zone = 'terrace';
floor(-13, -12, -10, -5, 1.6, 'flagstone', { t: 2 }); stairs(-19, -13, -10, -5, 1.6, 4, 'w', 0); wall(-19, -13, -11, -10, 0, 9); wall(-19, -13, -5, -4, 0, 9);
floor(-33, -19, -15, 0, 4, 'flagstone', { t: 4 }); parapet(-33.6, -33, -15.6, 0.6, 4); parapet(-33, -31, 0, 0.6, 4); parapet(-33.6, -18, -15.6, -15, 4); wall(-19, -18, -15.6, -10, 0, 9); wall(-19, -18, -5, 0, 0, 9);
prop('brazier', -31.5, 4, -13.5); box(-31.9, -31.1, 4, 5.1, -13.9, -13.1, 'iron_rusted', { vis: false, part: 'prop' }); light('brazier', -31.5, 5.7, -13.5); prop('graves', -29, 4, -5, 0.2); box(-31.4, -26.8, 4, 5, -5.5, -4.5, 'stone_plain', { vis: false, part: 'prop' }); prop('graves', -29, 4, -9.5, -0.1); box(-31.4, -26.8, 4, 5, -10, -9, 'stone_plain', { vis: false, part: 'prop' }); prop('deadtree', -21.2, 4, -13, 2.2); box(-21.5, -20.9, 4, 7, -13.3, -12.7, 'bark', { vis: false, part: 'prop' }); prop('ashdrift', -24, 4, -12.6, 0, { r: 2.4 }); prop('lamp', -18.98, 7, -7.5, -Math.PI / 2, { hang: true });

// ------------------------------------------------------------------ chapel of ledgers (Warden)
zone = 'chapel';
floor(-30, -16, 0, 22, 4, 'marble_tiles', { t: 4 });
wall(-31, -25, 0, 1, 3, 14); wall(-21, -15, 0, 1, 3, 14); wall(-25, -21, 0, 1, 8.6, 14); prop('arch', -23, 4, -0.05, Math.PI, { w: 4, h: 4.6 }); prop('arch', -23, 4, 1.05, 0, { w: 4, h: 4.6 });
wall(-31, -30, 0, 23, 3, 14, 'stone_blocks', { windows: 'e' }); wall(-16, -15, 0, 17.6, 3, 14, 'stone_blocks', { windows: 'w' }); wall(-16, -15, 20.4, 23, 3, 14); wall(-16, -15, 17.6, 20.4, 7.2, 14);
wall(-30, -24.5, 22, 23, 3, 14); wall(-21.5, -16, 22, 23, 3, 14); wall(-24.5, -21.5, 22, 23, 7.2, 14); prop('arch', -23, 4, 21.95, Math.PI, { w: 3, h: 3.2 }); prop('arch', -16.05, 4, 19, -Math.PI / 2, { w: 2.8, h: 3.2 });
box(-31, -15, 14, 14.8, 0, 23, 'planks_dark', { part: 'roof' });
for (const z of [5, 10.5, 16]) for (const x of [-28.2, -17.8]) { column(x, z, 4, 14, 0.55); } for (const z of [5, 10.5, 16]) prop('rib', -23, 11, z, 0, { w: 10.4 });
prop('altar', -23, 4, 20, Math.PI); box(-24.3, -21.7, 4, 5.1, 19.5, 20.5, 'marble_tiles', { vis: false, part: 'prop' }); for (const s of [-1, 1]) { prop('candles', -23 + s * 2.4, 4, 20.4); light('candle', -23 + s * 2.4, 5.4, 20.2, { power: 9, range: 9, color: 0xffb060 }); }
for (const [x, z, r] of [[-29, 3.2, 0.1], [-29, 13, -0.2], [-17, 7.8, 0.15]]) { prop('pew', x, 4, z, Math.PI / 2 + r); } box(-29.6, -28.5, 4, 5, 2, 4.4, 'wood_dark', { vis: false, part: 'prop', sf: 'wood' }); box(-29.6, -28.5, 4, 5, 11.8, 14.2, 'wood_dark', { vis: false, part: 'prop', sf: 'wood' }); box(-17.5, -16.5, 4, 5, 6.6, 9, 'wood_dark', { vis: false, part: 'prop', sf: 'wood' });
prop('brazier', -28.8, 4, 7.7); light('brazier', -28.8, 5.7, 7.7, { power: 22 }); box(-29.2, -28.4, 4, 5.1, 7.3, 8.1, 'iron_rusted', { vis: false, part: 'prop' }); prop('brazier', -17.2, 4, 13.2); light('brazier', -17.2, 5.7, 13.2, { power: 22 }); box(-17.6, -16.8, 4, 5.1, 12.8, 13.6, 'iron_rusted', { vis: false, part: 'prop' });
prop('chandelier', -23, 9.4, 8); prop('banner', -29.95, 12.6, 10.5, Math.PI / 2, { w: 1.8, h: 5 }); prop('banner', -16.05, 12.6, 10.5, -Math.PI / 2, { w: 1.8, h: 5 });

zone = 'vestry';
floor(-28, -18, 23, 27, 4, 'planks_dark', { sf: 'wood', t: 0.8 }); floor(-24.5, -21.5, 27, 28, 4, 'planks_dark', { sf: 'wood', t: 0.8 }); floor(-24.5, -21.5, 22, 23, 4, 'marble_tiles', { t: 0.8 }); wall(-29, -28, 22, 28, 3, 8.5, 'brick_old'); wall(-18, -17, 22, 28, 3, 8.5, 'brick_old'); wall(-28, -25, 27, 28, 3, 8.5, 'brick_old'); wall(-20, -18, 27, 28, 3, 8.5, 'brick_old'); box(-29, -17, 7.7, 8.5, 23, 27, 'planks_dark', { part: 'ceiling' });
prop('shelf', -27.6, 4, 25, Math.PI / 2); prop('candles', -19, 4, 23.6); light('candle', -19.2, 5.3, 23.9, { power: 8, range: 7, color: 0xffb060 }); box(-28, -27.2, 4, 6, 23.8, 26.2, 'wood_dark', { vis: false, part: 'prop' });

// ------------------------------------------------------------------ tower stair up to the bridge
zone = 'tower';
floor(-15, -12.1, 17.5, 21, 4, 'stone_blocks'); box(-16, -15, 3, 4, 17.6, 20.4, 'stone_blocks', { part: 'floor' }); stairs(-15, -12.1, 13.5, 17.5, 4, 6, 'n', 3); floor(-15, -9, 10.5, 13.5, 6, 'stone_blocks'); stairs(-11.9, -9, 13.5, 17.5, 6, 8, 's', 3); floor(-11.9, -9, 17.5, 21, 8, 'stone_blocks', { t: 5 });
wall(-12.1, -11.9, 13.5, 21, 3, 9, 'stone_blocks'); wall(-15, -8, 21, 22, 3, 12.5); wall(-15, -8, 9.5, 10.5, 3, 12.5); wall(-9, -8, 10.5, 17.6, 3, 12.5); wall(-9, -8, 20.4, 21, 3, 12.5); wall(-9, -8, 17.6, 20.4, 11, 12.5); box(-16, -8, 12.5, 13.2, 9.5, 22, 'planks_dark', { part: 'roof' });
light('lamp', -12, 8.2, 12, { power: 13, range: 9 }); prop('walllamp', -12, 8, 10.55, 0); prop('arch', -7.95, 8, 19, Math.PI / 2, { w: 2.8, h: 3 });

// ------------------------------------------------------------------ bridge + rampart
zone = 'rampart';
floor(-9, 12, 17.6, 20.4, 8, 'flagstone', { t: 0.6 }); parapet(-8, 12, 17, 17.6, 8); parapet(-8, 12, 20.4, 21, 8); for (const x of [-4.2, 4.2]) box(x - 0.3, x + 0.3, 6.6, 7.4, 17, 21, 'stone_blocks', { part: 'corbel' });
floor(12, 17, -18, 21, 8, 'flagstone', { t: 9 }); parapet(12, 12.6, -18, 17, 8); parapet(17, 17.6, -22, 13, 8); parapet(12, 17.6, 21, 21.6, 8);
for (let z = -15; z <= 12; z += 4.5) prop('merlon', 17.3, 9.05, z, 0); prop('barricade', 13.6, 8, 5.4, 0.15); box(12.6, 14.7, 8, 9.2, 5, 5.8, 'wood_dark', { vis: false, part: 'prop', sf: 'wood' }); prop('barricade', 15.8, 8, -3.2, -0.1); box(14.8, 17, 8, 9.2, -3.6, -2.8, 'wood_dark', { vis: false, part: 'prop', sf: 'wood' }); prop('barricade', 13.7, 8, -11, 0.1); box(12.6, 14.8, 8, 9.2, -11.4, -10.6, 'wood_dark', { vis: false, part: 'prop', sf: 'wood' });
prop('brazier', 16.2, 8, 10); box(15.8, 16.6, 8, 9.1, 9.6, 10.4, 'iron_rusted', { vis: false, part: 'prop' }); light('brazier', 16.2, 9.7, 10); prop('brazier', 13.4, 8, -16.8); box(13, 13.8, 8, 9.1, -17.2, -16.4, 'iron_rusted', { vis: false, part: 'prop' }); light('brazier', 13.4, 9.7, -16.8); prop('rubble', 13.2, 8, 0.5, 1, { r: 0.6 }); prop('corpse', 15.9, 8, 1.6, 2.6);

zone = 'counting';
floor(17, 26, 13, 21, 8, 'parquet', { sf: 'wood', t: 9 }); wall(17, 17.6, 13, 15.6, 8, 12.5); wall(17, 17.6, 18.4, 21.6, 8, 12.5); wall(17, 17.6, 15.6, 18.4, 11, 12.5); wall(17.6, 27, 12, 13, 7, 12.5); wall(17.6, 27, 21, 22, 7, 12.5); wall(26, 27, 13, 21, 7, 12.5); box(17, 27, 12.5, 13.2, 12, 22, 'planks_dark', { part: 'roof' });
prop('arch', 16.95, 8, 17, -Math.PI / 2, { w: 2.8, h: 3 }); prop('coins', 24.6, 8, 14.4, 0, { r: 1 }); prop('coins', 24.8, 8, 19.8, 0, { r: 0.8 }); prop('ledgers', 25.2, 8, 17, -Math.PI / 2); box(24.6, 26, 8, 9.6, 16, 18, 'wood_dark', { vis: false, part: 'prop' }); light('lamp', 22, 10.8, 17, { power: 16, range: 10, color: 0xffa04a }); prop('hanglamp', 22, 12.5, 17);

// ------------------------------------------------------------------ forecourt (shrine 2) + great stair (shortcut 2)
zone = 'forecourt';
stairs(12, 17, -22, -18, 6, 8, 's', 0); floor(11, 17, -26, -22, 6, 'flagstone', { t: 6 }); parapet(17, 17.6, -38, -22, 6); wall(10, 11, -26, -17, 0, 11); wall(11, 12, -22, -16, 0, 9.2);
floor(-10, 17, -38, -26, 6, 'flagstone', { t: 6 }); parapet(-10.6, -10, -38, -26, 6); parapet(-10.6, -3.6, -26, -25.4, 6); parapet(3.6, 10, -26, -25.4, 6);
floor(-3, 3, -17, -16, 1.6, 'flagstone', { t: 2 }); stairs(-3, 3, -26, -17, 1.6, 6, 'n', 0); wall(-4, -3, -26, -17, 0, 7.05); wall(3, 4, -26, -17, 0, 7.05);
prop('shrine', 7.5, 6, -31.5, -0.6, { id: 'hall' }); box(7.05, 7.95, 6, 7.1, -31.95, -31.05, 'stone_plain', { vis: false, part: 'prop' }); light('shrine', 7.5, 7.6, -31.5, { color: 0xffc477, power: 18, range: 9 });
prop('brazier', -4.6, 6, -36.6); box(-5, -4.2, 6, 7.1, -37, -36.2, 'iron_rusted', { vis: false, part: 'prop' }); light('brazier', -4.6, 7.7, -36.6, { power: 34 }); prop('brazier', 4.6, 6, -36.6); box(4.2, 5, 6, 7.1, -37, -36.2, 'iron_rusted', { vis: false, part: 'prop' }); light('brazier', 4.6, 7.7, -36.6, { power: 34 });
prop('coins', -6.8, 6, -36.4, 0, { r: 1.3 }); prop('coins', 9.8, 6, -36.8, 0, { r: 1 }); prop('corpse', -5.5, 6, -30, 0.4); prop('ashdrift', 13, 6, -36, 0, { r: 2.4 }); prop('ashdrift', -8, 6, -29, 0, { r: 2 });

// ------------------------------------------------------------------ throne hall
zone = 'hall';
floor(-2.5, 2.5, -40, -38, 6, 'marble_tiles', { t: 6 }); wall(-15, -2.5, -40, -38, 0, 22); wall(2.5, 18, -40, -38, 0, 22); wall(-2.5, 2.5, -40, -38, 11.5, 22); prop('arch', 0, 6, -37.95, 0, { w: 5, h: 5.5, grand: true }); prop('arch', 0, 6, -40.05, Math.PI, { w: 5, h: 5.5 }); prop('banner', -7, 17.5, -37.95, 0, { w: 2.4, h: 8 }); prop('banner', 7, 17.5, -37.95, 0, { w: 2.4, h: 8 });
floor(-14, 14, -72, -40, 6, 'marble_tiles', { t: 6 }); wall(-15, -14, -73, -40, 5, 22, 'stone_blocks', { windows: 'e' }); wall(14, 15, -73, -40, 5, 22, 'stone_blocks', { windows: 'w' }); wall(-14, 14, -73, -72, 5, 22); box(-15, 15, 22, 23, -73, -38, 'planks_dark', { part: 'roof' });
for (const z of [-46, -52, -58, -64]) for (const s of [-1, 1]) { column(s * 11.6, z, 6, 22, 0.8, 'marble_tiles'); } for (const z of [-46, -52, -58, -64]) prop('rib', 0, 17.5, z, 0, { w: 23.2 });
box(-5, 5, 6, 6.2, -72, -66, 'marble_tiles', { part: 'step' }); box(-4.5, 4.5, 6, 6.4, -72, -66.5, 'marble_tiles', { part: 'step' }); box(-4, 4, 6, 6.6, -72, -67, 'marble_tiles', { part: 'step' });
prop('throne', 0, 6.6, -70.4, 0); box(-1.3, 1.3, 6.6, 9, -71.6, -69.6, 'gold_tarnished', { vis: false, part: 'prop', sf: 'metal' });
for (const [x, z, r] of [[-12.6, -69, 2.2], [12.6, -69, 2.4], [-12.9, -49, 1.2], [12.9, -55, 1.4], [-12.9, -61, 1.3], [12.9, -43, 1.2], [-7.2, -71, 1.3], [7.2, -71, 1.4]]) { prop('coins', x, 6, z, 0, { r }); box(x - r * 0.62, x + r * 0.62, 6, 6.7, z - r * 0.62, z + r * 0.62, 'gold_tarnished', { vis: false, part: 'prop', sf: 'metal' }); }
for (const [x, z] of [[-9.4, -43], [9.4, -43], [-9.4, -67.5], [9.4, -67.5]]) { prop('brazier', x, 6, z, 0, { big: true }); box(x - 0.5, x + 0.5, 6, 7.2, z - 0.5, z + 0.5, 'iron_rusted', { vis: false, part: 'prop' }); light('brazier', x, 7.9, z, { power: 44, range: 18 }); }
for (const s of [-1, 1]) for (const z of [-49, -61]) prop('banner', s * 13.95, 17, z, -s * Math.PI / 2, { w: 2.4, h: 7 });

// ------------------------------------------------------------------ dressing: big walls get buttresses, windows and tracery. face: the way the wall looks ('n' -z, 's' +z, 'e' +x, 'w' -x)
const FACE = { s: 0, e: Math.PI / 2, n: Math.PI, w: -Math.PI / 2 };
/** Along a wall at plane `p`: at(t) puts something at coordinate t. */
const on = (face, p, t, y) => (face === 'n' || face === 's' ? [t, y, p] : [p, y, t]);
const buttress = (z, face, p, t, y0, h, o = {}) => { zone = z; const { w = 0.9, d = 0.5, solid = true } = o, [x, y, zz] = on(face, p, t, y0); prop('buttress', x, y, zz, FACE[face], { w, d, h }); if (solid) { const s = face === 's' || face === 'e' ? 1 : -1, ns = face === 'n' || face === 's', a = p + s * d * 1.1, lo = Math.min(p, a), hi = Math.max(p, a), hw = w * 0.56; box(ns ? t - hw : lo, ns ? t + hw : hi, y0, y0 + Math.min(h, 3), ns ? lo : t - hw, ns ? hi : t + hw, 'stone_blocks', { vis: false, part: 'prop' }); } };
const lancet = (z, face, p, t, y, w, h, lit = 0) => { zone = z; prop('lancet', ...on(face, p, t, y), FACE[face], { w, h, lit }); };
const rose = (z, face, p, t, y, r, lit = 1) => { zone = z; prop('rose', ...on(face, p, t, y), FACE[face], { r, lit }); };
const course = (z, face, p, a, b, y, o = {}) => { zone = z; prop('course', ...on(face, p, (a + b) / 2, y), FACE[face], { len: b - a, ...o }); };
const heap = (z, x, y, zz, r, yaw = 0) => { zone = z; prop('rubble', x, y, zz, yaw, { r }); };
// the gate, seen from the first step: two paupers in stone holding fire, a wheel window, lit slits, corbels
for (const s of [-1, 1]) { zone = 'causeway'; prop('colossus', s * 6.3, -3.2, 46.4, -s * 0.16, {}); light('brazier', s * 5.9, 4.6, 49.2, { power: 62, range: 17, always: true }); buttress('gate', 's', 44, s * 3.75, -2, 13.6, { w: 1.1, d: 0.8, solid: false }); buttress('gate', 's', 44, s * 10.2, -6, 18, { w: 1.5, d: 1.1, solid: false }); lancet('gate', 's', 44, s * 8.3, 6.9, 0.95, 3.4, 0.6); lancet('gate', 's', 44, s * 5.3, 7.4, 0.7, 2.6, 0); lancet('gate', 's', 44, s * 8.3, 1.2, 0.5, 1.8, 0); }
rose('gate', 's', 44, 0, 8.6, 1.35, 1); course('gate', 's', 44, -11, 11, 5.15); course('gate', 's', 44, -11, 11, 11.1, { corbel: true });
zone = 'causeway'; for (const [x, z, r] of [[-3, 68, 0.5], [3.05, 53.2, 0.55], [-3.05, 46, 0.6]]) heap('causeway', x, 0, z, r, z);
// toll court
for (const t of [24.4, 28.7, 33.4, 38.2]) buttress('court', 'w', 10, t, 0, 7.4); for (const t of [24.2, 27.4, 32.7, 38.6]) buttress('court', 'e', -10, t, 0, 7.4);
for (const [t, l] of [[26.5, 0.5], [31, 0], [35.8, 0.6]]) lancet('court', 'w', 10, t, 4.9, 0.95, 2.8, l); for (const [t, l] of [[25.8, 0], [35.7, 0.5]]) lancet('court', 'e', -10, t, 4.9, 0.95, 2.8, l);
for (const s of [-1, 1]) { buttress('court', 's', 22, s * 3.9, 0, 6.6); buttress('court', 's', 22, s * 9.2, 0, 6.6); lancet('court', 's', 22, s * 6.5, 3.9, 0.95, 2.6, s > 0 ? 0.6 : 0); buttress('court', 'n', 40, s * 3.2, 0, 10); buttress('court', 'n', 40, s * 8.8, 0, 10); lancet('court', 'n', 40, s * 6, 5.6, 1.1, 3.6, 0.45); }
course('court', 'w', 10, 22, 40, 2.9); course('court', 'e', -10, 32.2, 40, 2.9); course('court', 's', 22, 3.2, 10, 5.9); course('court', 's', 22, -10, -3.2, 5.9); course('court', 'n', 40, -10, 10, 9.4, { corbel: true }); rose('court', 'n', 40, 0, 7.4, 1.1, 0.7);
heap('court', 9.2, 0, 26.6, 0.7); heap('court', -9.2, 0, 34.4, 0.6, 1); heap('court', 4.9, 0, 22.7, 0.5, 2);
// tally square, north side: the gate you cannot open yet
for (const s of [-1, 1]) { buttress('square', 's', -16, s * 4.1, 1.6, 7.6, { w: 1.1, d: 0.6 }); buttress('square', 's', -16, -9.9, 1.6, 7.2); lancet('square', 's', -16, s * 5.5, 6.4, 0.7, 2.6, 0.5); } lancet('square', 's', -16, -8.6, 6.2, 0.8, 2.8, 0); lancet('square', 's', -16, -11.2, 6.2, 0.7, 2.6, 0.5); course('square', 's', -16, -12, 12, 8.3, { corbel: true });
for (const [t, l] of [[-13, 0], [-9.6, 0.5], [0.4, 0.4]]) lancet('square', 'w', 12, t, 6.2 - (t > 0 ? 1.4 : 0), 0.8, 1.7, l); heap('square', -11.2, 1.6, -4, 0.7); heap('square', 11, 1.6, 0.9, 0.7, 2); heap('square', -3.4, 1.6, -15.2, 0.5, 1);
zone = 'square'; for (const [x, z] of [[11.4, -5.5], [-11.4, -6.5]]) { light('lamp', x, 4.3, z, { power: 26, range: 13, color: 0xffa04a }); prop('walllamp', x > 0 ? 11.98 : -11.98, 4.2, z, x > 0 ? -Math.PI / 2 : Math.PI / 2); } zone = 'street'; light('lamp', -3.9, 3.2, 8.5, { power: 18, range: 10, color: 0xffa04a }); prop('walllamp', -4.48, 3.1, 8.5, Math.PI / 2);
// chapel front and terrace
for (const s of [-1, 1]) { buttress('terrace', 'n', 0, -23 + s * 2.9, 4, 9.2, { w: 1, d: 0.6 }); buttress('terrace', 'n', 0, -23 + s * 7.3, 4, 8.6, { w: 1.1, d: 0.7 }); lancet('terrace', 'n', 0, -23 + s * 5.1, 7.6, 1.2, 4.6, 0.55); } rose('terrace', 'n', 0, -23, 11.2, 1.5, 1); course('terrace', 'n', 0, -31, -15, 12.7, { corbel: true });
buttress('terrace', 'w', -19, -14.4, 4, 4.6); buttress('terrace', 'w', -19, -10.7, 4, 4.6); buttress('terrace', 'w', -19, -4.3, 4, 4.6); buttress('terrace', 'w', -19, -0.7, 4, 4.6); lancet('terrace', 'w', -19, -12.5, 6.5, 0.9, 2.2, 0); lancet('terrace', 'w', -19, -2.5, 6.5, 0.9, 2.2, 0.5); heap('terrace', -32.2, 4, -9, 0.6); heap('terrace', -19.8, 4, -9.6, 0.5, 2);
for (const s of [-1, 1]) lancet('chapel', 'n', 22, -23 + s * 4.6, 9.4, 1.3, 5, 0.9); rose('chapel', 'n', 22, -23, 11.4, 1.7, 1); for (const s of [-1, 1]) buttress('chapel', 'n', 22, -23 + s * 6.5, 4, 9.6, { solid: false, w: 0.7, d: 0.3 });
// rampart and bridge ends
for (const t of [14.2, 19.9]) buttress('rampart', 'w', 17, t, 8, 4.2, { w: 0.8, d: 0.4 }); for (const t of [17, 21.2]) buttress('rampart', 'e', -8, t, 3, 9, { w: 0.8, d: 0.4, solid: false }); lancet('rampart', 'n', 9.5, -11.5, 10, 0.9, 2.6, 0.5); lancet('rampart', 'n', 12, 22, 9.8, 1, 2.6, 0.5);
// forecourt: the hall front is the tallest thing you walk up to
for (const s of [-1, 1]) { buttress('forecourt', 's', -38, s * 3.55, 6, 12.6, { w: 1.1, d: 0.8, solid: false }); buttress('forecourt', 's', -38, s * 9.4, 6, 14.6, { w: 1.4, d: 0.9 }); lancet('forecourt', 's', -38, s * 5.05, 13, 1.0, 5.4, 0.5); } buttress('forecourt', 's', -38, 14.6, 6, 14.6, { w: 1.4, d: 0.9 }); lancet('forecourt', 's', -38, 12, 12.6, 1.5, 6.4, 0.6); rose('forecourt', 's', -38, 0, 17.6, 2.2, 1); course('forecourt', 's', -38, -15, 18, 20.8, { corbel: true }); course('forecourt', 's', -38, 4, 18, 8.6);
heap('forecourt', -9, 6, -35, 0.8); heap('forecourt', 16, 6, -30, 0.8, 1); heap('forecourt', 11.6, 6, -27, 0.6, 2);
// throne hall: a wheel of light behind the crown
rose('hall', 's', -72, 0, 15.6, 3, 1.25); for (const s of [-1, 1]) { buttress('hall', 's', -72, s * 4.4, 6, 13, { solid: false, w: 0.9, d: 0.5 }); buttress('hall', 's', -72, s * 9.2, 6, 13, { solid: false, w: 0.9, d: 0.5 }); lancet('hall', 's', -72, s * 6.8, 13, 1.5, 7, 0.55); prop('banner', s * 11.6, 17.5, -71.95, 0, { w: 2.4, h: 8 }); lancet('hall', 'n', -40, s * 6, 14, 1.4, 6, 0); lancet('hall', 'n', -40, s * 10.4, 14, 1.4, 6, 0); buttress('hall', 'n', -40, s * 3.7, 6, 13, { solid: false, w: 0.9, d: 0.4 }); buttress('hall', 'n', -40, s * 8.2, 6, 13, { solid: false, w: 0.9, d: 0.4 }); }
light('candle', 0, 13.4, -68.6, { power: 95, range: 30, color: 0xffb468 }); zone = 'cellar'; box(-16, -15.94, 0, 3, 7, 17, 'brick_old', { part: 'panel' });

/** Moving solids. The game owns their state; env may supply prettier meshes keyed by id. */
export const MOVERS = {
  lift: { size: [3.9, 0.3, 3.9], offset: [0, -0.15, 0], at: [-23, 4, 30], bottom: 0, top: 4, surface: 'metal' },
  liftGateLow: { size: [0.25, 3.2, 4], offset: [0, 1.6, 0], at: [-20.9, 0, 30], open: 3, surface: 'metal' },     // closed unless the lift is down
  liftGateHigh: { size: [3, 3.2, 0.25], offset: [0, 1.6, 0], at: [-23, 4, 27.9], open: 3, surface: 'metal' },    // closed unless the lift is up
  portcullis: { size: [6, 4.8, 0.3], offset: [0, 2.4, 0], at: [0, 1.6, -16.5], open: 4.5, surface: 'metal' },   // shortcut 2
  wardenDoorA: { size: [4, 4.6, 0.3], offset: [0, 2.3, 0], at: [-23, 4, 0.5], open: 4.4, surface: 'metal' },     // drops during the Warden fight
  wardenDoorB: { size: [3, 3.2, 0.3], offset: [0, 1.6, 0], at: [-23, 4, 22.5], open: 3, surface: 'metal' },
  wardenDoorC: { size: [0.3, 3.2, 2.8], offset: [0, 1.6, 0], at: [-15.5, 4, 19], open: 3, surface: 'metal' },
  veil: { size: [5, 5.5, 0.4], offset: [0, 2.75, 0], at: [0, 6, -39], surface: 'ash' },                          // ash veil: solid, passed by interacting
};

export const MARKERS = {
  start: { at: [0, 0, 69], yaw: Math.PI },
  shrineGate: { at: [-4.5, 0, 34], stand: [-3.3, 0, 32.9], yaw: Math.PI }, shrineHall: { at: [7.5, 6, -31.5], stand: [6.2, 6, -32.6], yaw: Math.PI },
  clerk: { at: [7.3, 0, 33.9], yaw: -1.75, talk: [5.1, 0, 33.2] },
  leverLiftLow: { at: [-19.8, 1.2, 28.3], use: [-19.2, 0, 29.2] }, leverLiftHigh: { at: [-20.6, 5.2, 26.7], use: [-21, 4, 25.8] },
  leverGate: { at: [4.6, 7.1, -26.6], use: [4.6, 6, -27.4] },
  veil: { at: [0, 6, -37.2], exit: [0, 6, -41.4], yaw: Math.PI },
  warden: { at: [-23, 4, 15.5], yaw: Math.PI }, king: { at: [0, 6.6, -68.2], yaw: 0 },
  wardenTrigger: { at: [-23, 4, 5.2], r: 4.5 }, volley: { z0: 61, z1: 47 },
};
/** Pickups. big: shows an item card. */
export const ITEMS = [
  { id: 'cache1', kind: 'cinders', n: 90, at: [2.3, 0, 60.6] }, { id: 'flask', kind: 'flask', at: [-15.4, 0, 14.4], big: true }, { id: 'cache2', kind: 'cinders', n: 150, at: [10.4, 5, -14.8] },
  { id: 'cache3', kind: 'cinders', n: 150, at: [-31.8, 4, -1.4] }, { id: 'cache4', kind: 'cinders', n: 200, at: [15.9, 8, 0.9] }, { id: 'art', kind: 'art', at: [23.6, 8, 17], big: true }, { id: 'cache5', kind: 'cinders', n: 120, at: [-11.6, 0, 9.2] },
  { id: 'box', kind: 'cinders', n: 260, at: [8.5, 0, 37.7], trap: 'box', label: 'Take the King’s strongbox' }, { id: 'cache6', kind: 'cinders', n: 200, at: [-8.4, 6, -31.5] },
];
/** kind: blade | shield | cleaver | archer | elite. pose: idle | kneel | patrol(path). aggro: other ids that wake together */
export const SPAWNS = [
  { id: 'c1', kind: 'blade', at: [0, 0, 63], yaw: 0, sight: 5.5, tutorial: true }, { id: 'c3', kind: 'blade', at: [-1.5, 0, 53.2], yaw: 2.2, sight: 2.7, corpse: true }, { id: 'c2', kind: 'shield', at: [0.4, 0, 41.6], yaw: 0, sight: 8 },
  { id: 'x1', kind: 'blade', at: [4.4, 0, 37.4], yaw: 1.1, corpse: true, trap: 'box' }, { id: 'x2', kind: 'shield', at: [7.6, 0, 29.4], yaw: 0.3, corpse: true, trap: 'box' }, { id: 'x3', kind: 'blade', at: [1.4, 0, 30.4], yaw: 4.2, corpse: true, trap: 'box' },
  { id: 'm1', kind: 'runner', at: [1.7, 0, 13.4], yaw: 0.2, sight: 7.5, route: [[-2.6, 0, 13], [-8, 0, 13], [-12.6, 0, 13], [-14.8, 0, 11.6]] }, { id: 's3', kind: 'blade', at: [-1.7, 0, 9.4], yaw: 2.2, sight: 2.6, corpse: true },
  { id: 's1', kind: 'shield', at: [-0.6, 0, 11.5], yaw: 0, patrol: [[-0.6, 0, 9], [0.8, 0, 19]] }, { id: 's2', kind: 'blade', at: [-3.4, 0, 15.4], yaw: 1.3, sight: 4.5, ambush: true },
  { id: 'v1', kind: 'cleaver', at: [-14, 0, 9.6], yaw: 1.0, sight: 8 },
  { id: 'q1', kind: 'blade', at: [-6, 1.6, -4], yaw: 0.4, patrol: [[-6, 1.6, -3], [-6, 1.6, -12]] }, { id: 'q2', kind: 'cleaver', at: [4.6, 1.6, -11], yaw: 0.2 }, { id: 'q3', kind: 'archer', at: [9, 5, -10], yaw: -0.6, sight: 20, still: true },
  { id: 't1', kind: 'shield', at: [-23, 4, -7.5], yaw: 1.57 }, { id: 't2', kind: 'blade', at: [-28, 4, -12.5], yaw: 1.9, sight: 9 }, { id: 't3', kind: 'archer', at: [-31.4, 4, -7.2], yaw: 1.57, sight: 18 },
  { id: 'w1', kind: 'blade', at: [-14, 6, 11.6], yaw: 0.4, sight: 5, ambush: true }, { id: 'r1', kind: 'shield', at: [6.5, 8, 19], yaw: -1.57, patrol: [[8, 8, 19], [-3, 8, 19]] },
  { id: 'r2', kind: 'cleaver', at: [15.2, 8, 1.4], yaw: 0 }, { id: 'r3', kind: 'blade', at: [15, 8, -7.5], yaw: 0, patrol: [[15.6, 8, -5], [13.6, 8, -9]] }, { id: 'r4', kind: 'archer', at: [15.6, 8, -16], yaw: 0, sight: 24, still: true },
  { id: 'e1', kind: 'elite', at: [22.6, 8, 17], yaw: -1.57, sight: 5.5 },
];
/** Zones: {min,max} volumes, first match wins. env: 0..1 sky light reaching the inside; music base set by the game. */
export const ZONES = [
  { id: 'hall', min: [-15, 4, -73], max: [15, 24, -39.5], name: 'Hall of the Tithe', env: 0.32, reverb: 'hall', inside: 1 },
  { id: 'chapel', min: [-31, 3, 0.4], max: [-15.2, 15, 22.6], name: 'Chapel of Ledgers', env: 0.36, reverb: 'chapel', inside: 1 },
  { id: 'vestry', min: [-29, 3, 22.6], max: [-17, 9, 28], env: 0.3, reverb: 'room', inside: 1 },
  { id: 'lift', min: [-26, -1, 27], max: [-10.6, 13, 33], env: 0.3, reverb: 'corridor', inside: 1 },
  { id: 'cellar', min: [-18, -1, 6], max: [-10.6, 3.2, 18], name: 'Counting Cellar', env: 0.22, reverb: 'room', inside: 1 },
  { id: 'tower', min: [-15.2, 3, 9.5], max: [-8.4, 13, 22], env: 0.34, reverb: 'corridor', inside: 1 },
  { id: 'counting', min: [17.4, 7, 12], max: [27, 13, 22], name: "Assessor's Tower", env: 0.3, reverb: 'room', inside: 1 },
  { id: 'gate', min: [-2, -1, 40], max: [2, 4.4, 44], env: 0.45, reverb: 'corridor', inside: 0.6 },
  { id: 'causeway', min: [-5, -2, 44], max: [5, 9, 74], name: 'Cinderfall Causeway', env: 1, reverb: 'outdoor' },
  { id: 'court', min: [-11, -1, 21], max: [11, 6, 40], name: 'Toll Court', env: 0.85, reverb: 'courtyard' },
  { id: 'rampart', min: [-9, 7, -22], max: [18, 14, 22], name: 'The Rampart', env: 1, reverb: 'outdoor' },
  { id: 'forecourt', min: [-11, 5.5, -39.5], max: [18, 14, -17], name: 'Forecourt of the Tithe', env: 1, reverb: 'outdoor' },
  { id: 'stair', min: [-3.5, 1, -26], max: [3.5, 9, -16], env: 0.8, reverb: 'courtyard' },
  { id: 'street', min: [-5, -1, 1], max: [5, 6, 21], name: 'Street of Stalls', env: 0.75, reverb: 'courtyard' },
  { id: 'square', min: [-13, 1, -17], max: [13, 7, 2], name: 'Tally Square', env: 0.9, reverb: 'courtyard' },
  { id: 'terrace', min: [-34, 1, -16], max: [-12, 9, 0.4], name: 'Cloister Terrace', env: 1, reverb: 'outdoor' },
];
export const ARENA = { king: { min: [-13.4, -71.4], max: [13.4, -40.6], y: 6, centre: [0, 6, -55] }, warden: { min: [-29.6, 1.4], max: [-16.4, 21.6], y: 4, centre: [-23, 4, 10.5] } };
export const NAV_BOUNDS = { minX: -34.07, maxX: 27, minZ: -73.13, maxZ: 73, minY: -0.6, maxY: 12 };
export const NAV_AGENT = { cell: 0.4, radius: 0.34 }; // coarser grids disconnect the tower stair
export const SOLIDS = solids, DECOR = decor, LIGHTS = lights;
export const zoneAt = (p) => ZONES.find((z) => p.x >= z.min[0] && p.x <= z.max[0] && p.y >= z.min[1] - 0.2 && p.y <= z.max[1] && p.z >= z.min[2] && p.z <= z.max[2]) || null;
// house fronts are left out: their shutters and frames would hang in front of a lens sunk behind them
const MASS = solids.filter((s) => s.kind === 'box' && s.part === 'wall' && s.vis !== false && !s.facade && s.max[0] - s.min[0] > 0.9 && s.max[2] - s.min[2] > 0.9);
/** Is this point inside a thick wall, at least `m` from its faces? */
export const inMasonry = (p, m = 0) => MASS.some((s) => p.x > s.min[0] + m && p.x < s.max[0] - m && p.y > s.min[1] && p.y < s.max[1] - m && p.z > s.min[2] + m && p.z < s.max[2] - m);
/** Build static collision. world: CollisionWorld (build() is called here). */
export function buildCollision(world) {
  for (const s of solids) {
    if (s.kind === 'cyl') world.addCylinder(s.at, s.r, s.h, s.sf, 14);
    else { const w = s.max[0] - s.min[0], h = s.max[1] - s.min[1], d = s.max[2] - s.min[2]; if (w > 0.02 && h > 0.02 && d > 0.02) world.addBox([(s.min[0] + s.max[0]) / 2, (s.min[1] + s.max[1]) / 2, (s.min[2] + s.max[2]) / 2], [w, h, d], 0, s.sf); }
  }
  world.build(); return world;
}
export function buildMovers(world) { const out = {}; for (const [id, m] of Object.entries(MOVERS)) { out[id] = world.addMover({ size: m.size, offset: m.offset }, { position: m.at, surface: m.surface }); out[id].def = m; } return out; }
export default { SOLIDS, DECOR, LIGHTS, MOVERS, MARKERS, ITEMS, SPAWNS, ZONES, ARENA };
