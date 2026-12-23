// Every number worth arguing about.
export const MOVE = {
  run: 5.6, sprint: 9, sprintCost: 7.5, jump: 8.2, jumpCost: 0, gravity: 22, accel: 46, decel: 58, airAccel: 15,
  climb: 2.9, climbCost: 6.4, hangCost: 1.4, leapCost: 13, leap: 6.6, grabReach: 0.55,
  glideCost: 3.1, glideMin: 6.2, glideMax: 21, glideCruise: 11.5, swim: 3.6, swimCost: 6,
  safeFall: 17, deadFall: 33,
};
export const HERO = { hp: 100, stamina: 100, regen: 46, regenDelay: 0.6, perShards: 4, shardStamina: 15, chime: 8, heart: 25 };
export const LIGHT = [
  { clip: 'attack1', at: [0.2, 0.32], next: 0.36, end: 0.6, dmg: 20, poise: 16, knock: 4, step: 3.6, angle: 1.35, range: 1.9 },
  { clip: 'attack2', at: [0.18, 0.3], next: 0.36, end: 0.6, dmg: 20, poise: 16, knock: 4, step: 3.4, angle: 1.35, range: 1.9 },
  { clip: 'attack3', at: [0.3, 0.44], next: 0.66, end: 0.86, dmg: 36, poise: 40, knock: 8, step: 5, angle: 1.7, range: 2.3 },
];
export const DODGE = { cost: 16, time: 0.46, speed: 10.5, iframes: 0.32 };
export const PLUNGE = { dmg: 34, perMetre: 2.2, max: 90, range: 3, speed: 27 };
export const FOES = {
  stormling: { hp: 52, r: 0.42, h: 1, speed: 5.4, dmg: 14, wind: 0.52, rest: [1.1, 2], leap: 8.6, scale: 1, poise: 22 },
  spitter: { hp: 40, r: 0.4, h: 1.1, speed: 4.2, dmg: 13, wind: 0.75, rest: [1.8, 2.8], range: 15, scale: 0.95, poise: 14 },
  brute: { hp: 150, r: 0.75, h: 1.9, speed: 3.6, dmg: 28, wind: 0.85, rest: [1.5, 2.4], leap: 7, scale: 1.8, poise: 60 },
};
export const DIFF = {
  story: { dmg: 0.55, foe: 0.8, crowd: 1, tide: [24, 4.6, 2.6, 4], ring: 11, waves: [[3], [3, 1], [4, 1]], core: 300, chime: 16, bolt: 24, heart: 460, tempo: 0.8, warn: 1.45, stamina: 0.75 },
  standard: { dmg: 1, foe: 1, crowd: 2, tide: [17, 3.8, 3, 4], ring: 7.5, waves: [[4], [4, 1], [5, 1, 1]], core: 170, chime: 11, bolt: 15, heart: 640, tempo: 1, warn: 1.1, stamina: 1 },
  nightmare: { dmg: 1.4, foe: 1.25, crowd: 2, tide: [13, 3, 3.4, 3.6], ring: 5.4, waves: [[4], [4, 1], [5, 1, 1]], core: 250, chime: 8.5, bolt: 9, heart: 860, tempo: 1.25, warn: 0.85, stamina: 1.2 },
};
export const PAR = { S: 1080, A: 1500, B: 2100, C: 3000 };
/** Points out of 100: quick, unbroken, curious. */
export function rankOf({ time, deaths, shards, chests, medals }) {
  const t = time <= PAR.S ? 40 : time <= PAR.A ? 32 : time <= PAR.B ? 22 : time <= PAR.C ? 12 : 5, s = t + Math.max(0, 24 - deaths * 4) + Math.min(20, shards) + chests * 1.5 + medals * 2.4;
  return s >= 78 ? 'S' : s >= 62 ? 'A' : s >= 46 ? 'B' : s >= 30 ? 'C' : 'D';
}
