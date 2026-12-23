// Hub rules with no graphics, so node tests can cover them: which gates open, what a gate says, and which ember scenes are still owed.
import { EMBERS, GATES } from './layout.js';
export const RANK_ORDER = ['S', 'A', 'B', 'C', 'D'];

/** Turns whatever an import gave us into gate info. Anything that cannot be entered is sealed, with a reason for the console. */
export function gateFrom(id, mod, error = null) {
  const g = GATES[id], base = { id, title: g.title, genre: g.genre, blurb: g.blurb, accent: g.accent, of: g.of, difficulties: [] };
  if (error || !mod) return { ...base, status: 'sealed', reason: String(error?.message || error || 'missing') };
  const realm = mod.default || mod;
  if (typeof realm?.create !== 'function') return { ...base, status: 'sealed', reason: 'module has no create()' };
  const difficulties = Array.isArray(realm.difficulties) && realm.difficulties.length ? realm.difficulties.filter((d) => d?.id).map((d) => ({ id: d.id, label: d.label || d.id, blurb: d.blurb || '' })) : [{ id: 'standard', label: 'Enter', blurb: '' }];
  return { ...base, title: realm.title || base.title, genre: realm.genre || base.genre, blurb: realm.blurb || base.blurb, status: 'open', difficulties };
}
/** Best run across difficulties: better rank first, then the faster time. */
export function bestOf(records = {}) {
  return Object.entries(records).filter(([, r]) => r && RANK_ORDER.includes(r.rank)).map(([difficulty, r]) => ({ difficulty, rank: r.rank, time: r.time || 0 })).sort((a, b) => RANK_ORDER.indexOf(a.rank) - RANK_ORDER.indexOf(b.rank) || a.time - b.time)[0] || null;
}
/** The highlighted difficulty: last one used here, else standard, else the first. */
export function defaultPick(gate, last) { const i = gate.difficulties.findIndex((d) => d.id === last); if (i >= 0) return i; const s = gate.difficulties.findIndex((d) => d.id === 'standard'); return Math.max(0, s); }
/**
 * Scenes owed on arrival, in order. won: embers from the save; lit: embers the hub has already shown; result: what the realm just reported.
 * -> [{ type:'ember', id }, { type:'project', panel }, { type:'finale' }]
 */
export function arrivals({ won = {}, lit = {}, finaleSeen = false, result = null, seenPanel = false }) {
  const out = EMBERS.filter((id) => won[id] && !lit[id]).map((id) => ({ type: 'ember', id }));
  if (result?.first && GATES[result.id] && !seenPanel) out.push({ type: 'project', panel: GATES[result.id].project });
  if (!finaleSeen && EMBERS.every((id) => won[id])) out.push({ type: 'finale' });
  return out;
}
export const countEmbers = (won = {}) => EMBERS.filter((id) => won[id]).length;
export function objectiveFor(n, finaleSeen) { return n === 0 ? 'Choose a portal. Win its game to bring an ember home.' : n === 1 ? 'One ember home. Two portals still wait.' : n === 2 ? 'One ember left to win.' : finaleSeen ? null : 'Speak with the Keeper.'; }
/** Lines that belong to the Archive: the finale, and directions that world.js still gives for the old village. They win over world.js here only. */
export const HUB_LINES = {
  guide: { hint: { lines: ['The portals are straight ahead: one horror, one duel, one island. Win any of them and the project behind it opens.', 'In no mood to fight? His projects stand along the east shelves, the Mentor and the Champion along the west, and the Keeper waits under the south arch.'], next: 'bye' }, bye: { lines: ['Everything he has made is also behind the Portfolio button, top right. Off you go!'], end: true } },
  champion: { bye: { lines: ['Want to see the weapons behind these victories? They stand along the east shelves.'], end: true } },
   keeper: { finale: { lines: ['Three embers. I counted twice. It has been a long while since there was anything to count.', 'You were told this was a rescue. It was an introduction. Every shelf you just lit is something somebody made.'], next: 'start' } },
};
