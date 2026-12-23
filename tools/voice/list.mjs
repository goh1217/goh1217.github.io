// Every sentence any character can say, by speaker. Used to record voices and to check that none is missing.
import { sentences } from '../../src/engine/audio/lines.js';
import * as C from '../../src/realms/hollowbrook/calls.js';
import { ROOMS, SEAL_SPOTS } from '../../src/realms/hollowbrook/layout.js';
import { KING, TOWER, RUNNER, clerkLines } from '../../src/realms/cinderfall/speech.js';
import { NPCS } from '../../src/config/world.js';
import { HUB_LINES } from '../../src/hub/state.js';
export function allLines() {
  const out = {}, add = (who, text) => { for (const s of sentences(text)) (out[who] ||= new Set()).add(s); };
  // ---- Hollowbrook: every value a run can put into a line
  const rooms = Object.values(ROOMS).map((r) => r.name), at = (k) => SEAL_SPOTS[k].map((s) => ROOMS[s.room].name), trio = []; for (const a of C.BELL_NAMES) for (const b of C.BELL_NAMES) for (const c of C.BELL_NAMES) if (a !== b && b !== c && a !== c) trio.push([a, b, c]);
  const eyes = ['Her eyes are open.', 'Her eyes are sewn shut.'], seal = { clock: 'clock', bells: 'bells', ribbon: 'dolls', eyes: 'dolls' }, hints = new Set(['Go up. The exchange is open.', 'Trust the quiet ones.']), run = (p, vars) => ({ places: { clock: p, bells: p, dolls: p }, vars: { hour: '', b1: '', b2: '', b3: '', ribbon: '', eyes: '', ...vars } });
  for (const p of at('clock')) { hints.add(`The clock is in ${p}.`); for (const hour of C.HOURS) hints.add(C.clueText(run(p, { hour }), 'clock')); } for (const p of at('bells')) { hints.add(`The bell board is in ${p}.`); for (const [b1, b2, b3] of trio) hints.add(C.clueText(run(p, { b1, b2, b3 }), 'bells')); }
  for (const p of at('dolls')) { hints.add(`The dolls' table is in ${p}.`); for (const ribbon of C.RIBBONS) hints.add(C.clueText(run(p, { ribbon }), 'ribbon')); for (const e of eyes) hints.add(C.clueText(run(p, { eyes: e }), 'eyes')); }
  const vals = { hour: C.HOURS, xhour: C.HOURS, ribbon: C.RIBBONS, xribbon: C.RIBBONS, eyes, xeyes: eyes, here: rooms, last: rooms, hint: [...hints] };
  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  for (const c of C.CALLS) for (const t of [...c.lines.map((l) => l[0]), c.ask[1]]) {
    let sets = [{}]; const names = [...new Set([...t.matchAll(/\{(\w+)\}/g)].map((m) => m[1][0].toLowerCase() + m[1].slice(1)))];
    for (const n of names) { if (/^x?[b]?[123]$/.test(n)) { if (n.endsWith('1')) sets = sets.flatMap((s) => trio.map((q) => ({ ...s, [n]: q[0], [n.slice(0, -1) + 2]: q[1], [n.slice(0, -1) + 3]: q[2] }))); } else sets = sets.flatMap((s) => (n === 'place' ? at(seal[c.clue]) : vals[n]).map((v) => ({ ...s, [n]: v }))); }
    for (const v of sets) add(c.who, t.replace(/\{(\w+)\}/g, (_, k) => { const low = k[0].toLowerCase() + k.slice(1); if (v[low] === undefined) throw new Error(`${c.id}: {${k}}`); return k === low ? v[low] : cap(v[low]); }).replace(/(^|[.?!] )([a-z])/g, (_, a, b) => a + b.toUpperCase()));
  }
  for (const c of C.CALLS) { add('you', c.ask[0]); if (c.truth && c.clue !== 'tutorial') add(c.who, `${c.who === 'ines' ? 'Exchange. ' : c.who === 'wren' ? 'One. Two. Three. ' : ''}${C.RETRY_LINE}`); }
  for (const j of [...C.JACKS.true, ...C.JACKS.fake]) add(j[0], j[1]); const G = C.GUIDE_LINES; add('ines', G.stair); add('alder', G.drop); add('reeve', G.cellar); add('pell', G.boiler); add('wren', G.door); add('ines', C.FAREWELL);
  add('caller', C.CALLER_LINES.stay); for (const r of [null, ...rooms]) for (const t of C.CALLER_LINES.murmur(r)) add('caller', t);
  // ---- Cinderfall. Counts past 40 fall back to the murmur.
  for (const t of [KING.arrears, KING.burn, KING.square, ...KING.barks]) add('king', t); for (const t of Object.values(TOWER)) add('tower', t); add('runner', RUNNER);
  const clerk = (r) => clerkLines({ flags: { saidW: true }, deaths: 0, kingDeaths: 0, talk: 0, ...r }).forEach((t) => add('clerk', t)); clerk({ flags: { warden: true } }); for (let i = 0; i < 9; i++) clerk({ talk: i }); for (let n = 1; n <= 40; n++) { clerk({ kingDeaths: n }); clerk({ deaths: n }); }
  // ---- the hub
  for (const n of NPCS) for (const d of [n.dialogue, HUB_LINES[n.id]]) for (const node of Object.values(d || {})) for (const t of node.lines || []) add(n.id, t);
  return out;
}
