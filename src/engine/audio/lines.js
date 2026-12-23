// How spoken text maps to recorded clips. One clip per sentence, so lines with changing rooms, hours and bells can still be recorded in full.
const BELLS = /(?:\b(?:Nursery|Study|Kitchen|Library|Garden)\b.*){3}/i;
/** A stage direction in brackets at the start, like (hammer clang), is not spoken. Lists of three bells have sixty orders, so those sentences are cut again at each comma and colon. */
export const sentences = (text) => text.replace(/^\([^)]*\)\s*/, '').replace(/\s+/g, ' ').trim().split(/(?<=(?<!\.)[.?!])\s+(?=[A-Z0-9“‘"'.])/).flatMap((s) => (BELLS.test(s) ? s.split(/(?<=[,:])\s+/) : [s]));
/** Silence after a piece, in seconds. */
export const gapAfter = (s) => (/[,:]$/.test(s) ? 0.05 : 0.16);
/** File name of a sentence: readable start plus a hash of the whole. */
export function clipKey(s) {
  let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  const slug = s.toLowerCase().replace(/['’‘]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 28).replace(/-$/, ''); return `${slug || 'x'}-${h.toString(36)}`;
}
