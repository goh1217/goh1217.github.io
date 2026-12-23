// All balance numbers live here. Seconds, metres, hit points.
export const DIFFICULTY = {
  story: { dmg: 0.58, hp: 0.8, windup: 1.2, tokens: 1, punish: 0.25, rest: 1.35, iframes: 0.38, parry: 0.26, flasks: 5 },
  standard: { dmg: 1, hp: 1, windup: 1, tokens: 2, punish: 0.65, rest: 1, iframes: 0.3, parry: 0.18, flasks: 3, king: { dmg: 0.95, hp: 0.94, windup: 1, rest: 1.08 } },
  nightmare: { dmg: 1.35, hp: 1.18, windup: 0.92, tokens: 2, punish: 0.95, rest: 0.72, iframes: 0.27, parry: 0.15, flasks: 3, king: { dmg: 0.82, hp: 0.87, windup: 1.07, rest: 1.35 } }, // king: multipliers on top, his duel is already the hardest thing here
};
export const PLAYER = {
  hp: 100, stamina: 100, regen: 44, regenDelay: 0.5, run: 4.7, sprint: 7.1, strafe: 3.9, blockSpeed: 1.9, drinkSpeed: 1.7, sprintCost: 11,
  cost: { attack1: 17, attack2: 17, attack3: 22, heavy: 30, roll: 21, backstep: 13, parry: 7, art: 45 },
  dmg: { attack1: 21, attack2: 22, attack3: 32, dash: 26, heavyMin: 36, heavyMax: 64, crit: 135, broken: 105, ambush: 90, art: 62 }, poise: { attack1: 13, attack2: 13, attack3: 24, dash: 16, heavyMin: 32, heavyMax: 58, art: 45 },
  flaskHeal: 0.46, hurtGrace: 0.42, blade: [0.08, 1.02], bladeRadius: 0.17,
  level: { vigor: 13, edge: 0.085, breath: 9 }, levelCost: (n) => 110 + n * 55,
};
// attack fields: clip, wind (seconds from start to first active frame), range [min,max] metres, dmg, poise, lunge (max extra metres closed during the wind-up),
// track (rad/s while winding up), next [[id, chance]...], tell 'red' = cannot be parried or blocked, rest = pause after it, w = pick weight
export const FOES = {
  blade: { name: 'Hollow', hp: 82, poise: 20, speed: 3.6, cinders: 55, scale: 1, len: 0.98, ring: [2.9, 4.4], rest: [1.0, 2.1], sight: 12, dodge: 0.22, moves: {
    slash: { clip: 'attack1', wind: 0.62, range: [0, 2.2], dmg: 21, lunge: 0.7, track: 4, next: [['back', 0.55]], w: 3 }, back: { clip: 'attack2', wind: 0.46, range: [0, 2.6], dmg: 19, lunge: 0.6, track: 3, w: 0 },
    lunge: { clip: 'attack3', wind: 0.78, range: [2.2, 4.6], dmg: 29, lunge: 2.6, track: 3.2, w: 1.6, punish: true } } },
  shield: { name: 'Hollow Guard', hp: 92, poise: 26, speed: 2.8, cinders: 70, scale: 1.03, len: 0.92, ring: [2.4, 3.6], rest: [1.2, 2.2], sight: 11, guard: true, moves: {
    poke: { clip: 'attack1', wind: 0.66, range: [0, 2.1], dmg: 20, lunge: 0.7, track: 4, w: 2.4, next: [['bash', 0.3]] }, bash: { clip: 'brute_kick', wind: 0.58, range: [0, 1.7], dmg: 15, lunge: 0.8, track: 3, tell: 'red', arc: [1.7, 0.6], poise: 50, w: 1.2 },
    rush: { clip: 'attack3', wind: 0.86, range: [2.2, 4.4], dmg: 27, lunge: 2.4, track: 3, w: 1, punish: true } } },
  cleaver: { name: 'Hollow Butcher', hp: 150, poise: 46, speed: 2.5, cinders: 95, scale: 1.12, len: 1.15, ring: [2.8, 4], rest: [1.3, 2.4], sight: 11, armoured: true, brute: true, moves: {
    chop: { clip: 'brute_slam', wind: 1.02, range: [0, 2.7], dmg: 38, lunge: 1.0, track: 2.4, w: 2, poise: 55 }, sweep: { clip: 'brute_swing', wind: 0.84, range: [0, 2.7], dmg: 30, lunge: 0.8, track: 2.8, w: 2.2, next: [['again', 0.5]] }, again: { clip: 'brute_sweep', wind: 0.52, range: [0, 3], dmg: 28, lunge: 0.5, track: 2.2, w: 0 },
    late: { clip: 'brute_delayed', wind: 1.42, range: [0, 3.4], dmg: 40, lunge: 1.5, track: 2.4, w: 0.9, poise: 60, punish: true } } },
  runner: { name: 'Tithe Runner', hp: 74, poise: 9, speed: 5.5, cinders: 240, scale: 0.95, len: 0.3, ring: [6, 9], rest: [1, 2], sight: 9, boss: 'small', flee: true, moves: {} },
  archer: { name: 'Hollow Archer', hp: 54, poise: 12, speed: 3.2, cinders: 60, scale: 0.98, len: 0.55, ring: [9, 15], rest: [1.5, 2.6], sight: 18, ranged: true, moves: {
    shot: { clip: 'bow_draw', wind: 1.15, range: [3.2, 24], dmg: 22, track: 6, shot: true, w: 2 }, stab: { clip: 'attack1', wind: 0.62, range: [0, 2], dmg: 14, lunge: 0.5, track: 4, w: 2 } } },
  elite: { name: 'The Assessor', hp: 330, poise: 62, speed: 3.9, cinders: 420, scale: 1.1, len: 1.05, ring: [2.8, 4.2], rest: [0.7, 1.5], sight: 6, dodge: 0.45, boss: 'small', critParry: true, moves: {
    one: { clip: 'attack1', wind: 0.52, range: [0, 2.4], dmg: 25, lunge: 1, track: 4.5, w: 2.4, next: [['two', 0.8]] }, two: { clip: 'attack2', wind: 0.4, range: [0, 2.8], dmg: 24, lunge: 0.8, track: 3.5, w: 0, next: [['three', 0.6]] }, three: { clip: 'attack3', wind: 0.62, range: [0, 3.4], dmg: 34, lunge: 1.4, track: 3, w: 0 },
    spin: { clip: 'art', wind: 0.74, range: [0, 2.6], dmg: 36, lunge: 0.6, track: 3, tell: 'red', w: 1.1, poise: 60 }, dash: { clip: 'attack3', wind: 0.66, range: [2.6, 5.6], dmg: 32, lunge: 3.4, track: 3.4, w: 2, punish: true } } },
  warden: { name: 'Warden of the Ledger', hp: 640, poise: 85, speed: 2.7, cinders: 650, scale: 1, fallback: 1.24, height: 2.2, radius: 0.5, len: 1.75, ring: [3, 4.4], rest: [0.7, 1.4], sight: 30, boss: 'big', armoured: true, brute: true, critParry: true, moves: {
    swing: { clip: 'brute_swing', wind: 0.88, range: [0, 3.3], dmg: 31, lunge: 1, track: 2.8, w: 3, next: [['sweep', 0.5]] }, sweep: { clip: 'brute_sweep', wind: 0.6, range: [0, 3.6], dmg: 29, lunge: 0.7, track: 2.4, w: 0.6, next: [['slam', 0.25]] }, slam: { clip: 'brute_slam', wind: 1.08, range: [0, 3.2], dmg: 44, lunge: 1.1, track: 2, w: 1.7, poise: 60, shock: 2.6, tell: 'red' },
    thrust: { clip: 'brute_thrust', wind: 0.76, range: [2.6, 5.6], dmg: 34, lunge: 2.6, track: 3, w: 2.2, punish: true }, kick: { clip: 'brute_kick', wind: 0.52, range: [0, 1.7], dmg: 16, lunge: 0.4, track: 3, arc: [2, 0.7], tell: 'red', poise: 50, w: 0.8, hug: true }, late: { clip: 'brute_delayed', wind: 1.46, range: [0, 4], dmg: 40, lunge: 1.6, track: 2.2, w: 1, poise: 60 } } },
  king: { name: 'The Tithe King', hp: 1660, poise: 162, speed: 2.9, cinders: 4000, scale: 1, fallback: 1.5, height: 2.6, radius: 0.62, len: 2.05, ring: [3.2, 4.6], rest: [0.35, 0.8], sight: 60, boss: 'big', armoured: true, brute: true, parries: 2, moves: {
    // name          clip                     wind  reach           damage                                   follow-ups
    levy: { clip: 'brute_swing', wind: 0.82, range: [0, 4], dmg: 39, lunge: 1.5, track: 2.9, w: 3, next: [['audit', 0.66]] }, audit: { clip: 'brute_sweep', wind: 0.56, range: [0, 4.6], dmg: 36, lunge: 1, track: 2.4, w: 0.8, next: [['foreclose', 0.34]] },
    foreclose: { clip: 'brute_slam', wind: 1.04, range: [0, 4], dmg: 53, lunge: 1.4, track: 2, w: 1.8, poise: 60, shock: 3.1, tell: 'red' }, arrears: { clip: 'brute_delayed', wind: 1.5, range: [0, 4.8], dmg: 52, lunge: 2, track: 2.3, w: 1.5, poise: 60 },
    collect: { clip: 'brute_thrust', wind: 0.7, range: [3, 7], dmg: 42, lunge: 4, track: 3, w: 2.4, punish: true }, evict: { clip: 'brute_kick', wind: 0.5, range: [0, 2], dmg: 22, lunge: 0.5, track: 3, arc: [2.3, 0.75], tell: 'red', poise: 55, w: 0.5, hug: true },
    alms: { clip: 'brute_cast', wind: 0.92, range: [5, 14], dmg: 19, track: 4, cast: true, w: 1.7 }, windfall: { clip: 'brute_leap', wind: 1.04, range: [5.5, 13], dmg: 48, track: 5, leap: true, w: 1.6, poise: 60, shock: 3.3, tell: 'red' },
    ruin: { clip: 'brute_roar', wind: 0.85, range: [3, 16], dmg: 30, track: 3, rain: true, phase: 2, w: 1.2 } } },
};
export const RANKS = (t, deaths, d) => { const s = (t < 15 * 60 ? 3 : t < 23 * 60 ? 2 : t < 35 * 60 ? 1 : 0) + (deaths <= 1 ? 4 : deaths <= 4 ? 3 : deaths <= 9 ? 2 : deaths <= 16 ? 1 : 0) + (d === 'nightmare' ? 1 : d === 'story' ? -1 : 0); return s >= 7 ? 'S' : s >= 5 ? 'A' : s >= 3 ? 'B' : s >= 1 ? 'C' : 'D'; };
