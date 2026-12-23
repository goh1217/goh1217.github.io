// The Unlit Archive in numbers. A round floor; everything on the rim is placed by bearing: 0 = north (-Z), positive = east (+X).
const RAD = Math.PI / 180;
export const FLOOR = 21, WALL = 20.4, SPAWN = [0, 0, 13.2], LANTERN = [0, 9.1, 0], DAIS = [[4.4, 0.16], [3.7, 0.32], [3, 0.48]];
/** Bearing (degrees) and radius to [x, z]. */
export const polar = (deg, r) => [Math.sin(deg * RAD) * r, -Math.cos(deg * RAD) * r];
/** Yaw that turns something's front (+Z) to the middle of the room. */
export const inward = (deg) => -deg * RAD;

export const EMBERS = ['hollowbrook', 'cinderfall', 'sunder'];
export const GATES = {
  hollowbrook: { deg: -52, r: 18.6, color: 0x6fd0c0, glow: [0.35, 1.0, 0.9], ember: [0.75, 1.6, 1.45], accent: '#8fd6c8', title: 'Hollowbrook', genre: 'Survival horror', blurb: 'A manor where every phone rings for you.', of: 'Truth', project: 'project:safelah', loop: 'rain' },
  cinderfall: { deg: 0, r: 18.6, color: 0xff7a2e, glow: [1.6, 0.5, 0.12], ember: [2.1, 0.85, 0.22], accent: '#f0a35a', title: 'Cinderfall', genre: 'Soulslike', blurb: 'A city taxed to ash, and the king who counted it.', of: 'Worth', project: 'project:bizview', loop: 'fire' },
  sunder: { deg: 52, r: 18.6, color: 0x8fb4ff, glow: [0.5, 0.75, 1.5], ember: [1.9, 1.6, 0.8], accent: '#a9c4f5', title: 'Sunder Isle', genre: 'Open world', blurb: 'An island that lost its sun, and the storm that kept it.', of: 'Light', project: 'project:solar', loop: 'sea' },
};
/** Where each of the owner's characters stands (ids from src/config/world.js). The guide sends people to the mentor "by the plaza", the projects district and the keeper "at the gate". */
export const PLACES = {
  guide: { at: [6.6, 8.6], yaw: -2.5 },
  statue: { at: [-6.4, 7.6], yaw: 0.35 },
  mentor: { deg: -88, r: 15.2 }, champion: { deg: -112, r: 15.2 }, forgemaster: { deg: -138, r: 15 },
  proj_bizview: { deg: 84, r: 15.2 }, proj_solar: { deg: 103, r: 15 }, proj_safelah: { deg: 122, r: 15.2 }, proj_kolejcare: { deg: 140, r: 15.2 },
  keeper: { deg: 180, r: 17 },
};
/** A character this file does not know (the owner added one) gets a free spot on the inner ring. */
export function placeOf(id, i = 0) { const p = PLACES[id] || { deg: 150 + i * 24, r: 10.5 }; if (p.at) return { x: p.at[0], z: p.at[1], yaw: p.yaw }; const [x, z] = polar(p.deg, p.r); return { x, z, yaw: inward(p.deg) }; }
/** Bookcase bays, columns and what is left of them (h = fraction still standing). */
export const BAYS = [[-78, 1], [-95, 1], [-112, 0.82], [-129, 1], [-146, 0.62], [78, 1], [95, 0.7], [112, 1], [129, 1], [146, 0.86]].map(([deg, h]) => ({ deg, h }));
export const COLUMNS = [[-154.5, 1], [-137.5, 1], [-120.5, 1], [-103.5, 0.9], [-86.5, 1], [-69.5, 1], [-35, 1], [-17, 1], [17, 1], [35, 0.55], [69.5, 1], [86.5, 1], [103.5, 0.62], [120.5, 1], [137.5, 1], [154.5, 0.8], [167, 1], [-167, 1]].map(([deg, h]) => ({ deg, h }));
