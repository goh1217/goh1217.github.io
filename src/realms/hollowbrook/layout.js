// Hollowbrook Manor: single source of truth for space. Metres, Y up, +X east, +Z south. No DOM or renderer here: runs in node.
// Rooms are centre-line rectangles: each room owns the inner 0.15 m half of every wall, so two neighbours make one 0.3 m wall.
// The environment artist consumes ROOMS, OPENINGS, PLATFORMS, RAMPS, RAILS, FURNITURE, LIGHTS and the marker lists; collision and
// logic never read art. Keep names and positions if you rebuild the visuals.
export const T = 0.15;            // half wall
export const G = 0, U = 3.8, C = -3.2; // floor heights: ground, upper, cellar
const D2R = Math.PI / 180;

/** surface feeds footsteps; wall/floor/ceil/trim name sets in public/realms/materials; wainscot = height of panelling (0 none) */
export const ROOMS = {
  foyer: { name: 'the foyer', label: 'Foyer', x0: -4, x1: 4, z0: 1, z1: 9, y: G, h: 6.8, wall: 'wallpaper', wainscot: 1.15, floor: 'marble_tiles', ceil: 'plaster', surface: 'stone', reverb: 'hall' },
  hall: { name: 'the long hall', label: 'Long Hall', x0: -12, x1: 12, z0: -2, z1: 1, y: G, h: 3.4, wall: 'wallpaper_torn', wainscot: 1.15, floor: 'parquet', ceil: 'plaster_ruined', surface: 'wood', reverb: 'corridor' },
  dining: { name: 'the dining room', label: 'Dining Room', x0: -12, x1: -4, z0: 1, z1: 9, y: G, h: 3.4, wall: 'wallpaper', wainscot: 1.0, floor: 'parquet', ceil: 'plaster', surface: 'wood', reverb: 'room' },
  library: { name: 'the library', label: 'Library', x0: 4, x1: 12, z0: 1, z1: 9, y: G, h: 3.4, wall: 'wood_carved', wainscot: 0, floor: 'planks_dark', ceil: 'plaster', surface: 'carpet', reverb: 'room' },
  kitchen: { name: 'the kitchen', label: 'Kitchen', x0: -12, x1: -5.4, z0: -10, z1: -2, y: G, h: 3.4, wall: 'plaster_ruined', wainscot: 0, floor: 'flagstone', ceil: 'plaster_ruined', surface: 'stone', reverb: 'room' },
  service: { name: 'the servants\' stair', label: 'Servants\' Stair', x0: -5.4, x1: -2, z0: -10, z1: -2, y: C, h: 10, wall: 'plaster_ruined', wainscot: 0, floor: 'flagstone', ceil: 'planks_dark', surface: 'wood', reverb: 'corridor' },
  conservatory: { name: 'the conservatory', label: 'Conservatory', x0: -2, x1: 5, z0: -10, z1: -2, y: G, h: 4.2, wall: 'brick_old', wainscot: 0, floor: 'flagstone', ceil: 'glass', surface: 'stone', reverb: 'courtyard' },
  study: { name: 'the study', label: 'Study', x0: 5, x1: 10.3, z0: -10, z1: -2, y: G, h: 3.4, wall: 'wallpaper', wainscot: 1.2, floor: 'planks_dark', ceil: 'plaster', surface: 'carpet', reverb: 'room' },
  coalstair: { name: 'the coal stair', label: 'Coal Stair', x0: 10.3, x1: 12, z0: -10, z1: -2, y: C, h: 6.6, wall: 'brick_old', wainscot: 0, floor: 'flagstone', ceil: 'planks_dark', surface: 'stone', reverb: 'corridor' },
  vault: { name: 'the wine vault', label: 'Wine Vault', x0: -2, x1: 5, z0: -10, z1: -2, y: C, h: 2.8, wall: 'stone_blocks', wainscot: 0, floor: 'dirt', ceil: 'brick_old', surface: 'dirt', reverb: 'cave' },
  boiler: { name: 'the boiler room', label: 'Boiler Room', x0: 5, x1: 10.3, z0: -10, z1: -2, y: C, h: 2.8, wall: 'brick_old', wainscot: 0, floor: 'flagstone', ceil: 'brick_old', surface: 'stone', reverb: 'cave' },
  landing: { name: 'the upstairs corridor', label: 'Upstairs Corridor', x0: -12, x1: 12, z0: -2, z1: 1, y: U, h: 3.0, wall: 'wallpaper_torn', wainscot: 0.95, floor: 'planks_dark', ceil: 'plaster_ruined', surface: 'wood', reverb: 'corridor' },
  nursery: { name: 'the nursery', label: 'Nursery', x0: -12, x1: -4, z0: 1, z1: 9, y: U, h: 3.0, wall: 'wallpaper_torn', wainscot: 0.9, floor: 'planks_dark', ceil: 'plaster_ruined', surface: 'wood', reverb: 'room' },
  bedroom: { name: 'the bedroom', label: 'Bedroom', x0: 4, x1: 12, z0: 1, z1: 9, y: U, h: 3.0, wall: 'wallpaper', wainscot: 0.95, floor: 'parquet', ceil: 'plaster', surface: 'carpet', reverb: 'room' },
  exchange: { name: 'the exchange', label: 'The Exchange', x0: 5, x1: 12, z0: -10, z1: -2, y: U, h: 3.0, wall: 'wood_carved', wainscot: 0, floor: 'planks_dark', ceil: 'planks_dark', surface: 'wood', reverb: 'room' },
};
export const ROOM_IDS = Object.keys(ROOMS);

/** axis 'x': wall plane x = line, opening centred at z = at. axis 'z': wall plane z = line, centred at x = at.
 *  kind: door (hinged leaf) | arch (always open) | window (glass; solid for collision). y = sill/floor height. */
const door = (id, axis, line, at, y, o = {}) => ({ id, kind: 'door', axis, line, at, y, w: 1.0, h: 2.25, ...o });
const win = (axis, line, at, y, o = {}) => ({ id: `win_${axis}${line}_${at}_${y}`, kind: 'window', axis, line, at, y: y + 0.85, w: 1.3, h: 1.95, ...o });
export const OPENINGS = [
  door('front', 'z', 9, 0, G, { w: 1.7, h: 2.7, locked: true, style: 'front', name: 'the front door' }),
  { id: 'foyer_hall', kind: 'arch', axis: 'z', line: 1, at: -0.6, y: G, w: 3.0, h: 2.8 },
  door('foyer_dining', 'x', -4, 4.5, G), door('foyer_library', 'x', 4, 1.9, G),
  door('dining_hall', 'z', 1, -10, G), door('library_hall', 'z', 1, 10, G), door('kitchen_hall', 'z', -2, -9, G), door('service_hall', 'z', -2, -4.5, G),
  door('kitchen_service', 'x', -5.4, -2.78, G, { w: 0.95 }), door('conservatory_hall', 'z', -2, 1.5, G, { w: 1.5, style: 'glass' }),
  door('conservatory_study', 'x', 5, -7.2, G, { style: 'glass' }), door('study_hall', 'z', -2, 7.5, G), door('study_coal', 'x', 10.3, -2.85, G, { w: 0.95, style: 'plank' }),
  door('service_landing', 'z', -2, -2.85, U), door('nursery_landing', 'z', 1, -10, U), door('nursery_gallery', 'x', -4, 7, U), door('bedroom_landing', 'z', 1, 10, U), door('bedroom_gallery', 'x', 4, 1.85, U),
  door('exchange_landing', 'z', -2, 8.5, U, { w: 1.2, locked: true, style: 'seal', name: 'the exchange' }),
  { id: 'landing_gallery', kind: 'arch', axis: 'z', line: 1, at: 0, y: U, w: 7.6, h: 2.6 },
  door('service_vault', 'x', -2, -9.2, C, { h: 2.1, style: 'plank' }), door('boiler_coal', 'x', 10.3, -9.2, C, { h: 2.1, style: 'plank' }),
  { id: 'vault_boiler_s', kind: 'arch', axis: 'x', line: 5, at: -3.6, y: C, w: 1.5, h: 2.1 }, { id: 'vault_boiler_n', kind: 'arch', axis: 'x', line: 5, at: -8.4, y: C, w: 1.5, h: 2.1 },
  // windows (outer walls only)
  win('x', -12, -0.5, G), win('x', 12, -0.5, G), win('x', -12, 2.6, G), win('x', -12, 7.4, G), win('z', 9, -8.6, G), win('x', -12, -4.4, G), win('x', -12, -8.2, G), win('z', 9, 7.2, G), win('z', 9, 9.4, G), win('x', 12, 2.2, G), win('x', 12, 7.8, G),
  win('z', -10, 6.1, G, { w: 1 }), win('z', 9, -2.4, G, { w: 0.9 }), win('z', 9, 2.4, G, { w: 0.9 }), win('z', 9, 0, U + 0.35, { w: 2.2, h: 1.9, style: 'rose' }),
  win('z', -10, 0, G, { w: 1.6, h: 2.4 }), win('z', -10, 2.9, G, { w: 1.6, h: 2.4 }),
  win('x', -12, -0.5, U), win('x', 12, -0.5, U), win('z', -2, -10.2, U), win('z', -2, 1.4, U), win('x', -12, 5.6, U), win('z', 9, -9.6, U), win('z', 9, -5.6, U), win('x', 12, 2.6, U), win('x', 12, 7.4, U), win('z', 9, 5.6, U, { w: 1.1 }), win('x', 12, -6, U, { w: 1 }), win('z', -10, -4.6, U, { w: 0.8, h: 1.5 }),
];
export const DOORS = OPENINGS.filter((o) => o.kind === 'door');

/** Solid slabs inside two-storey rooms: [x0,x1,z0,z1, top y, thickness, surface] */
export const PLATFORMS = [
  { id: 'gallery_n', room: 'foyer', x0: -4, x1: 4, z0: 1, z1: 2.6, y: U, t: 0.28, surface: 'wood' }, { id: 'gallery_w', room: 'foyer', x0: -4, x1: -2.6, z0: 2.6, z1: 9, y: U, t: 0.28, surface: 'wood' },
  { id: 'service_lobby', room: 'service', x0: -5.4, x1: -2, z0: -3.4, z1: -2, y: G, t: 0.25, surface: 'wood' },
  { id: 'service_top', room: 'service', x0: -5.4, x1: -2, z0: -10, z1: -8.6, y: U, t: 0.25, surface: 'wood' }, { id: 'service_pass', room: 'service', x0: -3.6, x1: -2, z0: -8.6, z1: -2, y: U, t: 0.25, surface: 'wood' },
  { id: 'coal_lobby', room: 'coalstair', x0: 10.3, x1: 12, z0: -3.55, z1: -2, y: G, t: 0.25, surface: 'wood' },
];
/** Straight stairs along Z. Collision is a smooth ramp; steps are visual. zLow/yLow = foot, zHigh/yHigh = head. open: visible underside */
export const RAMPS = [
  { id: 'grand', room: 'foyer', x0: 2.3, x1: 3.85, zLow: 7.4, yLow: G, zHigh: 2.6, yHigh: U, surface: 'carpet', solidBelow: true, style: 'grand' },
  { id: 'service_up', room: 'service', x0: -5.25, x1: -3.8, zLow: -3.4, yLow: G, zHigh: -8.6, yHigh: U, surface: 'wood', style: 'plain' },
  { id: 'service_down', room: 'service', x0: -3.6, x1: -2.15, zLow: -8.6, yLow: C, zHigh: -3.4, yHigh: G, surface: 'wood', style: 'plain' },
  { id: 'coal', room: 'coalstair', x0: 10.45, x1: 11.85, zLow: -8.7, yLow: C, zHigh: -3.55, yHigh: G, surface: 'stone', style: 'stone' },
];
/** Rails and thin partitions: axis-aligned boxes [cx, yBottom, cz, w, h, d]; kind rail (see over) or wall */
export const RAILS = [
  { kind: 'rail', box: [-0.15, U, 2.6, 4.9, 1.0, 0.1] }, { kind: 'rail', box: [-2.6, U, 5.75, 0.1, 1.0, 6.2] },
  { kind: 'wall', box: [-3.7, C, -6, 0.2, 7.0, 5.2] }, { kind: 'rail', box: [-3.7, U, -6, 0.1, 1.0, 5.2] }, { kind: 'rail', box: [-3.65, U, -2.75, 0.1, 1.0, 1.35] },
  { kind: 'wall', box: [-4.5, C, -8.68, 1.5, 3.0, 0.16] },
];

/** Default sizes [w, h, d] in the piece's own frame (front faces +Z at rot 0). solid:false = no collider. */
export const TYPES = {
  console: [1.0, 0.82, 0.4], roundtable: [1.15, 0.76, 1.15], coatstand: [0.4, 1.8, 0.4], bench: [1.4, 0.48, 0.42], plinth: [0.45, 1.1, 0.45],
  diningtable: [3.8, 0.78, 1.25], chair: [0.46, 1.0, 0.46], sideboard: [1.7, 0.95, 0.5], fireplace: [2.0, 1.35, 0.5], armoire: [1.3, 2.15, 0.65], cupboard: [1.1, 2.1, 0.6], stairdoor: [0.9, 1.5, 0.12], curtain: [1.5, 2.7, 0.42],
  worktable: [2.2, 0.86, 1.0], range: [1.9, 1.5, 0.75], counter: [3.4, 0.92, 0.6], shelf: [1.4, 2.0, 0.35], fountain: [1.9, 0.6, 1.9], planter: [3.0, 0.6, 0.6], desk: [1.9, 0.8, 0.95], bookcase: [3.6, 2.5, 0.42], globe: [0.6, 1.1, 0.6], armchair: [0.85, 1.05, 0.85], sheeted: [0.85, 1.05, 0.85],
  smalltable: [0.8, 0.72, 0.5], bed: [1.05, 1.0, 2.0], fourposter: [1.9, 2.3, 2.15], rockinghorse: [0.4, 0.9, 1.0], dollhouse: [0.9, 1.1, 0.5], vanity: [1.1, 1.5, 0.45], switchboard: [3.8, 2.3, 0.8], cablerack: [4.0, 2.4, 0.45], stool: [0.42, 0.55, 0.42],
  winerack: [4.0, 1.9, 0.55], barrel: [0.75, 1.0, 0.75], cask: [1.5, 1.6, 1.1], boiler: [1.9, 2.2, 1.7], coalbin: [1.7, 1.25, 0.95], crate: [0.8, 0.7, 0.8], pillar: [0.5, 2.8, 0.5], post: [0.24, 3.55, 0.24], candlestand: [0.4, 1.15, 0.4], bust: [0.45, 1.6, 0.45],
  clock: [0.62, 2.25, 0.42], bellboard: [1.7, 0.7, 0.14], dolltable: [1.7, 0.72, 0.7], wallphone: [0.34, 0.6, 0.2],
};
const F = (type, room, x, z, rot = 0, o = {}) => ({ type, room, x, z, rot, y: ROOMS[room].y, ...o });
export const FURNITURE = [
  F('console', 'foyer', -3.62, 6.9, 90), F('roundtable', 'foyer', -0.4, 5.0), F('coatstand', 'foyer', -3.4, 8.35), F('bench', 'foyer', -1.75, 8.58, 180), F('post', 'foyer', -2.6, 2.6), F('post', 'foyer', -2.6, 5.7), F('post', 'foyer', 1.6, 2.6), F('stairdoor', 'foyer', 2.26, 4.7, 270),
  F('console', 'hall', 4.3, -1.62), F('curtain', 'hall', -11.55, -0.5, 90), F('bust', 'hall', -6.6, 0.55, 180), F('bust', 'hall', 3.4, 0.55, 180), F('chair', 'hall', -0.2, -1.55), F('bench', 'hall', 11.5, -0.5, 270),
  F('diningtable', 'dining', -8.1, 5.0, 90), F('chair', 'dining', -6.95, 3.9, 270), F('chair', 'dining', -6.95, 5.4, 270), F('chair', 'dining', -9.25, 4.2, 90), F('chair', 'dining', -9.3, 5.7, 90), F('chair', 'dining', -8.1, 7.45, 180), F('sideboard', 'dining', -6.6, 1.44), F('fireplace', 'dining', -11.6, 5.0, 90), F('armoire', 'dining', -5.5, 8.48, 180), F('candlestand', 'dining', -11.3, 8.4),
  F('worktable', 'kitchen', -8.7, -6.0), F('range', 'kitchen', -9.0, -9.45), F('counter', 'kitchen', -11.52, -6.3, 90), F('cupboard', 'kitchen', -6.2, -9.5), F('shelf', 'kitchen', -5.75, -7.4, 270), F('barrel', 'kitchen', -11.35, -9.35), F('stool', 'kitchen', -7.2, -6.3),
  F('fountain', 'conservatory', 1.3, -6.1), F('planter', 'conservatory', -1.5, -5.2, 90), F('planter', 'conservatory', 1.45, -9.5, 0, { size: [5.2, 0.6, 0.6] }), F('smalltable', 'conservatory', 3.9, -2.5, 180), F('candlestand', 'conservatory', -1.4, -8.3),
  F('desk', 'study', 7.9, -6.7), F('bookcase', 'study', 8.0, -9.6), F('globe', 'study', 5.75, -9.2), F('armchair', 'study', 9.45, -4.9, 300), F('smalltable', 'study', 9.75, -7.9, 270),
  F('bookcase', 'library', 8.0, 4.0), F('bookcase', 'library', 8.0, 6.1), F('bookcase', 'library', 11.62, 5.0, 270, { size: [3.6, 2.5, 0.42] }), F('smalltable', 'library', 4.45, 6.3, 90), F('sheeted', 'library', 5.0, 3.6, 60), F('curtain', 'library', 7.2, 8.58, 180), F('globe', 'library', 4.75, 8.3),
  F('console', 'landing', 3.4, -1.62), F('cupboard', 'landing', -6.9, -1.52), F('bench', 'landing', 11.5, -0.5, 270), F('plinth', 'landing', -11.4, -0.5, 90), F('chair', 'landing', 5.9, 0.5, 180),
  F('bed', 'nursery', -10.8, 6.9, 90), F('bed', 'nursery', -10.8, 4.3, 90), F('armoire', 'nursery', -6.6, 1.5), F('smalltable', 'nursery', -4.45, 3.4, 270), F('rockinghorse', 'nursery', -7.9, 4.9, 210), F('dollhouse', 'nursery', -8.6, 8.55, 180), F('stool', 'nursery', -8.6, 2.1),
  F('fourposter', 'bedroom', 8.0, 7.7, 180), F('armoire', 'bedroom', 11.48, 5.1, 270), F('smalltable', 'bedroom', 9.6, 8.55, 180, { size: [0.7, 0.72, 0.5] }), F('candlestand', 'bedroom', 4.6, 8.3), F('vanity', 'bedroom', 7.3, 1.45), F('sheeted', 'bedroom', 6.0, 4.3, 40),
  F('switchboard', 'exchange', 8.5, -9.35), F('cablerack', 'exchange', 5.45, -6.2, 90), F('cablerack', 'exchange', 11.55, -5.2, 270, { size: [2.6, 2.4, 0.45] }), F('stool', 'exchange', 6.9, -8.1),
  F('winerack', 'vault', 1.6, -6.1, 90), F('winerack', 'vault', -1.52, -6.0, 90, { size: [3.4, 1.9, 0.5] }), F('cask', 'vault', -0.95, -2.8, 90, { size: [1.1, 1.6, 1.6] }), F('barrel', 'vault', 4.35, -5.9), F('barrel', 'vault', 4.4, -6.75), F('crate', 'vault', 3.9, -9.35), F('pillar', 'vault', 3.2, -4.3),
  F('boiler', 'boiler', 7.6, -3.15, 180), F('coalbin', 'boiler', 9.6, -5.4, 270), F('candlestand', 'boiler', 5.5, -6.0), F('crate', 'boiler', 9.7, -7.2), F('pillar', 'boiler', 7.6, -6.4),
];
/** Seal devices: each kind exists in exactly one of its spots per run. alt = piece shown there when unused. */
export const SEAL_SPOTS = {
  clock: [{ id: 'clock_dining', room: 'dining', x: -4.4, z: 6.7, rot: 270, alt: 'bust' }, { id: 'clock_library', room: 'library', x: 10.9, z: 8.6, rot: 180, alt: 'globe' }, { id: 'clock_bedroom', room: 'bedroom', x: 4.4, z: 5.6, rot: 90, alt: 'plinth' }],
  bells: [{ id: 'bells_kitchen', room: 'kitchen', x: -7.1, z: -2.24, rot: 180, alt: null }, { id: 'bells_hall', room: 'hall', x: 6.2, z: 0.76, rot: 180, alt: null }, { id: 'bells_boiler', room: 'boiler', x: 7.5, z: -9.76, rot: 0, alt: null }],
  dolls: [{ id: 'dolls_nursery', room: 'nursery', x: -6.4, z: 8.4, rot: 180, alt: 'bench' }, { id: 'dolls_study', room: 'study', x: 5.6, z: -4.4, rot: 90, alt: 'bench' }, { id: 'dolls_conservatory', room: 'conservatory', x: 4.4, z: -4.7, rot: 270, alt: 'bench' }],
};
/** top: height of the surface it stands on; wall: hangs on the wall */
export const PHONES = [
  { id: 'foyer', room: 'foyer', x: -3.6, z: 6.9, rot: 90, top: 0.82 }, { id: 'dining', room: 'dining', x: -6.6, z: 1.44, rot: 0, top: 0.95 }, { id: 'kitchen', room: 'kitchen', x: -5.64, z: -5.2, rot: 270, wall: true, top: 1.35 },
  { id: 'library', room: 'library', x: 4.45, z: 6.3, rot: 90, top: 0.72 }, { id: 'study', room: 'study', x: 8.35, z: -6.5, rot: 0, top: 0.8 }, { id: 'conservatory', room: 'conservatory', x: 3.9, z: -2.5, rot: 180, top: 0.72 },
  { id: 'landing', room: 'landing', x: 3.4, z: -1.62, rot: 0, top: 0.82 }, { id: 'nursery', room: 'nursery', x: -4.45, z: 3.4, rot: 270, top: 0.72 }, { id: 'bedroom', room: 'bedroom', x: 9.6, z: 8.55, rot: 180, top: 0.72 }, { id: 'vault', room: 'vault', x: 3.6, z: -2.24, rot: 180, wall: true, top: 1.35 },
];
/** Hiding places. enter: where you stand to climb in; eye: camera inside; look: yaw you face (camera yaw, 0 = -Z) */
const hide = (id, room, kind, name, enter, eye, face) => ({ id, room, kind, name, y: ROOMS[room].y, enter, eye, face });
export const HIDES = [
  hide('foyer', 'foyer', 'cupboard', 'the cupboard under the stairs', [1.8, 4.7], [2.75, 1.15, 4.7], 'w'), hide('hall', 'hall', 'curtain', 'the curtains', [-10.95, -0.5], [-11.6, 1.45, -0.5], 'e'),
  hide('dining', 'dining', 'armoire', 'the armoire', [-5.5, 7.75], [-5.5, 1.45, 8.5], 'n'), hide('kitchen', 'kitchen', 'cupboard', 'the larder', [-6.2, -8.8], [-6.2, 1.45, -9.5], 's'),
  hide('study', 'study', 'desk', 'the desk', [7.6, -7.65], [7.6, 0.62, -6.75], 'n'), hide('library', 'library', 'curtain', 'the curtains', [7.2, 7.95], [7.2, 1.45, 8.62], 'n'),
  hide('landing', 'landing', 'cupboard', 'the linen cupboard', [-6.9, -0.8], [-6.9, 1.45, -1.52], 's'), hide('nursery', 'nursery', 'armoire', 'the wardrobe', [-6.6, 2.25], [-6.6, 1.45, 1.5], 's'),
  hide('bedroom', 'bedroom', 'armoire', 'the wardrobe', [10.75, 5.1], [11.48, 1.45, 5.1], 'w'), hide('bed', 'bedroom', 'bed', 'the space under the bed', [6.65, 7.3], [7.45, 0.3, 7.4], 'w'),
  hide('vault', 'vault', 'cask', 'the empty cask', [0.15, -2.8], [-0.9, 1.0, -2.8], 'e'), hide('boiler', 'boiler', 'coalbin', 'the coal bunker', [8.8, -5.4], [9.6, 1.0, -5.4], 'w'),
];
export const FACE_YAW = { n: 0, s: Math.PI, w: Math.PI / 2, e: -Math.PI / 2 };
/** Candle stands: light one to save. */
export const CANDLES = [{ id: 'dining', room: 'dining', x: -11.3, z: 8.4 }, { id: 'conservatory', room: 'conservatory', x: -1.4, z: -8.3 }, { id: 'bedroom', room: 'bedroom', x: 4.6, z: 8.3 }, { id: 'boiler', room: 'boiler', x: 5.5, z: -6.0 }];
/** Pickup spots, y = height above the room floor. Runs choose a subset. */
const P = (room, x, h, z) => ({ room, x, y: ROOMS[room].y + h, z });
export const OIL_SPOTS = [P('foyer', -3.35, 0.0, 3.2), P('hall', 4.6, 0.82, -1.62), P('dining', -8.1, 0.78, 4.2), P('kitchen', -9.3, 0.86, -5.9), P('kitchen', -11.5, 0.92, -5.4), P('library', 11.35, 0.0, 1.6), P('study', 9.75, 0.72, -7.9), P('conservatory', 3.95, 0.0, -9.0), P('landing', -11.4, 1.1, -0.5), P('nursery', -8.6, 0.55, 2.1), P('bedroom', 7.1, 0.8, 1.45), P('vault', 3.9, 0.7, -9.35), P('boiler', 9.7, 0.7, -7.2), P('coalstair', 11.5, 0, -9.4)];
export const NOTE_SPOTS = [P('foyer', -0.4, 0.77, 5.0), P('dining', -8.1, 0.79, 5.9), P('kitchen', -8.1, 0.87, -6.1), P('library', 4.95, 0.62, 3.65), P('study', 7.3, 0.81, -6.55), P('conservatory', 1.3, 0.62, -5.3), P('landing', 5.9, 0.5, 0.5), P('nursery', -8.6, 1.12, 8.5), P('bedroom', 7.6, 0.8, 1.45), P('vault', 4.35, 1.0, -5.9)];
/** Where the Caller walks: at least one stop per room, with more in long rooms */
export const PATROL = [
  P('foyer', 0.6, 0, 6.6), P('foyer', -3.2, 0, 2.2), P('hall', -9.5, 0, -0.5), P('hall', 0, 0, -0.6), P('hall', 9.8, 0, -0.6), P('dining', -10.4, 0, 3.0), P('dining', -6.6, 0, 7.2), P('kitchen', -10.2, 0, -4.0), P('kitchen', -7.4, 0, -8.2),
  P('conservatory', -0.6, 0, -3.2), P('conservatory', 3.6, 0, -8.1), P('study', 9.0, 0, -3.4), P('study', 6.4, 0, -8.0), P('library', 5.4, 0, 5.2), P('library', 10.4, 0, 6.2), P('landing', -10.2, 0, -0.5), P('landing', 0, 0, -0.5), P('landing', 9.6, 0, -0.4),
  P('nursery', -8.2, 0, 6.6), P('nursery', -5.6, 0, 3.0), P('bedroom', 6.0, 0, 6.0), P('bedroom', 10.0, 0, 3.4), P('vault', 0.0, 0, -8.8), P('vault', 3.4, 0, -7.6), P('boiler', 7.4, 0, -8.6), P('boiler', 6.3, 0, -4.6), P('service', -4.6, 3.2, -2.8),
];
/** Practical lights for the current room set; kind drives flicker. The view animates a small pool of real lights through these. */
const L = (room, x, h, z, kind, k = 1, o = {}) => ({ room, x, y: ROOMS[room].y + h, z, kind, k, ...o });
export const LIGHTS = [
  L('foyer', 0, 4.9, 5.2, 'chandelier', 1.2, { r: 11 }), L('foyer', -3.6, 1.95, 5.8, 'sconce', 0.7), L('foyer', 0, 5.4, 8.2, 'moon', 0.8, { r: 10 }), L('hall', -11.2, 2.2, -0.5, 'moon', 0.9), L('hall', -5.6, 2.0, -1.68, 'sconce', 0.8), L('hall', 3.0, 2.0, 0.68, 'sconce', 0.8), L('hall', 11.2, 2.2, -0.5, 'moon', 0.9),
  L('dining', -11.1, 0.55, 5.0, 'fire', 1.3, { r: 8 }), L('dining', -8.1, 1.25, 5.0, 'candle', 0.7), L('kitchen', -9.0, 0.8, -8.9, 'fire', 0.8), L('kitchen', -11.2, 2.0, -5.5, 'moon', 0.8), L('kitchen', -7.6, 2.3, -4.2, 'lamp', 0.7),
  L('conservatory', 1.5, 3.4, -6.4, 'moon', 1.6, { r: 11 }), L('conservatory', 1.5, 1.4, -9.0, 'moon', 0.6), L('study', 7.2, 1.25, -6.8, 'greenlamp', 1.0), L('study', 6.1, 2.0, -9.3, 'moon', 0.6), L('library', 5.0, 1.35, 5.2, 'lamp', 0.9), L('library', 9.4, 2.2, 8.2, 'moon', 0.8), L('library', 9.9, 2.1, 5.0, 'sconce', 0.6),
  L('service', -4.5, 1.9 + 3.2, -2.4, 'lamp', 0.55), L('service', -4.3, 8.8, -9.2, 'moon', 0.6), L('service', -2.6, 1.7, -9.5, 'lamp', 0.5), L('coalstair', 11.2, 5.1, -2.8, 'lamp', 0.5), L('coalstair', 11.2, 1.7, -9.3, 'lamp', 0.4),
  L('vault', 0.2, 1.9, -9.4, 'lamp', 0.7), L('vault', 3.0, 1.9, -2.7, 'lamp', 0.7), L('boiler', 7.6, 0.8, -4.4, 'fire', 1.2, { r: 8 }), L('boiler', 7.4, 2.1, -9.2, 'lamp', 0.6),
  L('landing', -11.2, 1.9, -0.5, 'moon', 0.9), L('landing', -4.6, 1.9, 0.68, 'sconce', 0.7), L('landing', 7.0, 1.9, 0.68, 'sconce', 0.7), L('landing', 11.2, 1.9, -0.5, 'moon', 0.8), L('nursery', -11.0, 1.8, 5.6, 'moon', 1.0), L('nursery', -7.6, 1.5, 8.2, 'nightlight', 0.8), L('bedroom', 9.6, 1.15, 8.2, 'lamp', 0.8), L('bedroom', 11.0, 1.8, 2.6, 'moon', 0.9), L('bedroom', 5.6, 1.7, 8.2, 'moon', 0.6),
  L('exchange', 8.5, 1.55, -8.6, 'ember', 1.8, { r: 9 }), L('exchange', 11.2, 1.8, -6, 'moon', 0.6),
];
export const SPAWN = { x: 0, y: G, z: 7.6, yaw: 0 };            // just inside the front door, facing north
export const FINALE = {
  ember: { x: 8.5, y: U + 1.15, z: -8.95, use: [8.5, -8.0] }, spawnCaller: { x: 10, y: U, z: 3.0 },
  /** nav blockers once the ember is taken: boxes [cx,cy,cz,w,h,d]. Stairs fall, doors jam, one arch is choked with cord. */
  blocks: [{ id: 'stairs', box: [3.07, 2.9, 3.4, 1.7, 3.2, 1.6] }, { id: 'jam_hall', box: [-4.5, 1.1, -2, 1.1, 2.3, 0.34] }, { id: 'jam_kitchen', box: [-5.4, 1.1, -2.78, 0.34, 2.3, 1.0] }, { id: 'cords', box: [5, C + 1.05, -8.4, 0.4, 2.1, 1.6] }, { id: 'glass', box: [5, 1.1, -7.2, 0.34, 2.3, 1.05] }, { id: 'library', box: [10, 1.1, 1, 1.05, 2.3, 0.34] }],
  route: [[8.5, U, -3.2], [8.5, U, -0.6], [-2.85, U, -0.8], [-2.85, U, -8.9], [-4.5, U, -9.2], [-4.5, G, -3.0], [-2.85, G, -2.9], [-2.85, C, -9.2], [-0.9, C, -9.1], [3.2, C, -8.8], [3.4, C, -3.2], [6.0, C, -4.2], [6.2, C, -8.8], [11.1, C, -9.2], [11.1, G, -2.9], [9.4, G, -2.9], [7.5, G, -2.8], [7.4, G, -0.5], [-0.4, G, -0.4], [-1.4, G, 3.0], [0, G, 8.2]],
};
export const BOUNDS = { minX: -12, maxX: 12, minZ: -10, maxZ: 9, minY: C - 0.6, maxY: U + 2.9 };

// ---- helpers -------------------------------------------------------------------------------------
export const sizeOf = (f) => f.size || TYPES[f.type];
/** Unit vector the front of a rotated piece faces. rot 0 -> +Z, 90 -> +X, 180 -> -Z, 270 -> -X */
export const frontOf = (rot) => [Math.sin(rot * D2R), Math.cos(rot * D2R)];
export function roomAt(x, y, z) {
  for (const id of ROOM_IDS) { const r = ROOMS[id]; if (x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1 && y > r.y - 0.5 && y < r.y + r.h) return id; }
  return null;
}
/** Holes in one wall of a room: [{u0,u1,v0,v1,o}] with u along the wall, v height above the room floor */
export function holesOn(room, side) {
  const r = ROOMS[room], axis = side === 'w' || side === 'e' ? 'x' : 'z', line = { w: r.x0, e: r.x1, n: r.z0, s: r.z1 }[side], a = axis === 'x' ? r.z0 : r.x0, b = axis === 'x' ? r.z1 : r.x1;
  return OPENINGS.filter((o) => o.axis === axis && Math.abs(o.line - line) < 1e-6 && o.at > a && o.at < b && o.y >= r.y - 0.01 && o.y < r.y + r.h && (o.kind !== 'window' || outer(o))).map((o) => ({ u0: Math.max(o.at - o.w / 2, a), u1: Math.min(o.at + o.w / 2, b), v0: o.y - r.y, v1: Math.min(o.y - r.y + o.h, r.h), o }));
}
const outer = () => true;
/** Split a wall panel [a,b]x[0,h] around holes into solid rectangles [u0,u1,v0,v1] */
export function wallRects(a, b, h, holes) {
  const us = [...new Set([a, b, ...holes.flatMap((q) => [q.u0, q.u1])])].sort((p, q) => p - q), out = [];
  for (let i = 0; i < us.length - 1; i++) { const u0 = us[i], u1 = us[i + 1], m = (u0 + u1) / 2, hs = holes.filter((q) => m > q.u0 && m < q.u1).sort((p, q) => p.v0 - q.v0); let v = 0; for (const q of hs) { if (q.v0 > v + 1e-3) out.push([u0, u1, v, q.v0]); v = Math.max(v, q.v1); } if (v < h - 1e-3) out.push([u0, u1, v, h]); }
  return out;
}
/** Static collision. Everything the player or the Caller can touch, except doors (movers) and seal devices (see sim). */
export function buildCollision(world, THREE, extra = []) {
  const box = (x0, x1, y0, y1, z0, z1, s) => { if (x1 - x0 > 1e-3 && y1 - y0 > 1e-3 && z1 - z0 > 1e-3) world.addBox([(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], [x1 - x0, y1 - y0, z1 - z0], 0, s); };
  for (const id of ROOM_IDS) {
    const r = ROOMS[id]; box(r.x0, r.x1, r.y - 0.2, r.y, r.z0, r.z1, r.surface); box(r.x0, r.x1, r.y + r.h, r.y + r.h + 0.2, r.z0, r.z1, 'wood');
    for (const side of ['n', 's', 'w', 'e']) {
      const vert = side === 'w' || side === 'e', a = vert ? r.z0 : r.x0, b = vert ? r.z1 : r.x1, holes = holesOn(id, side).filter((q) => q.o.kind !== 'window');
      for (const [u0, u1, v0, v1] of wallRects(a, b, r.h, holes)) { const y0 = r.y + v0, y1 = r.y + v1; if (side === 'n') box(u0, u1, y0, y1, r.z0, r.z0 + T, 'stone'); if (side === 's') box(u0, u1, y0, y1, r.z1 - T, r.z1, 'stone'); if (side === 'w') box(r.x0, r.x0 + T, y0, y1, u0, u1, 'stone'); if (side === 'e') box(r.x1 - T, r.x1, y0, y1, u0, u1, 'stone'); }
    }
  }
  for (const p of PLATFORMS) box(p.x0, p.x1, p.y - p.t, p.y, p.z0, p.z1, p.surface);
  for (const r of RAILS) { const [x, y, z, w, h, d] = r.box; world.addBox([x, y + h / 2, z], [w, h, d], 0, 'wood'); }
  for (const r of RAMPS) { // (along Z, up Y) profiles extruded along X. The basis is a mirror, so hand it to addGeometry, which keeps faces outward
    const slab = (x0, x1, pts, surface) => { const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map((p) => new THREE.Vector2(...p))), { depth: x1 - x0, bevelEnabled: false }); world.addGeometry(g, new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0)).setPosition(x0, 0, 0), surface); g.dispose(); };
    const band = (off, th) => [[r.zLow, r.yLow + off], [r.zHigh, r.yHigh + off], [r.zHigh, r.yHigh + off - th], [r.zLow, r.yLow + off - th]];
    slab(r.x0, r.x1, band(0, 0.3), r.surface);
    if (r.style === 'grand') { slab(r.x0 - 0.1, r.x0, band(1.0, 1.3), 'wood'); slab(r.x0, r.x1, [[r.zLow, 0], [r.zHigh, r.yHigh - 0.05], [r.zHigh, 0]], 'wood'); }
  }
  for (const f of [...FURNITURE, ...extra]) { const [w, h, d] = sizeOf(f); if (f.type === 'bellboard' || f.type === 'wallphone') continue; const y = f.y + (f.type === 'curtain' ? 0 : 0); if (f.type === 'curtain') { world.addBox([f.x, y + h / 2, f.z], [w * 0.98, h, d * 0.6], f.rot * D2R, 'carpet'); continue; } if (/barrel|roundtable|fountain|globe|pillar|post|candlestand|coatstand|stool/.test(f.type)) world.addCylinder([f.x, y, f.z], w / 2, h, 'wood'); else world.addBox([f.x, y + h / 2, f.z], [w, h, d], f.rot * D2R, /range|boiler|fireplace/.test(f.type) ? 'metal' : 'wood'); }
  return world;
}
/** Rooms that share an opening: {room: [{to, id}]} */
export function adjacency() {
  const adj = Object.fromEntries(ROOM_IDS.map((r) => [r, []]));
  for (const o of OPENINGS) { if (o.kind === 'window') continue; const y = o.y + 1, [ax, az, bx, bz] = o.axis === 'x' ? [o.line - 0.3, o.at, o.line + 0.3, o.at] : [o.at, o.line - 0.3, o.at, o.line + 0.3], a = roomAt(ax, y, az), b = roomAt(bx, y, bz); if (a && b) { adj[a].push({ to: b, id: o.id }); adj[b].push({ to: a, id: o.id }); } }
  return adj;
}
