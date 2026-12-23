// Every line a character can say has a recorded clip of a sensible length, and nothing the games really deal is left out of the list.
import fs from 'node:fs';
import { clipKey, sentences } from '../../src/engine/audio/lines.js';
import { CALLS, makeRun, script } from '../../src/realms/hollowbrook/calls.js';
import { allLines } from '../voice/list.mjs';
export default async ({ test, assert }) => {
  const root = new URL('../../public/voice/', import.meta.url), index = JSON.parse(fs.readFileSync(new URL('index.json', root), 'utf8')), lines = allLines();
  test('every sentence has a clip on disk', () => { for (const who in lines) for (const s of lines[who]) { const k = clipKey(s); assert.ok(index[who]?.[k] > 10, `${who}: ${s} (run: npm run voices)`); assert.ok(fs.existsSync(new URL(`${who}/${k}.mp3`, root)), `${who}/${k}.mp3`); } });
  test('no two sentences of a speaker share a file name', () => { for (const who in lines) assert.equal(new Set([...lines[who]].map(clipKey)).size, lines[who].size, who); });
  test('clips keep a speaking pace', () => { for (const who in lines) for (const s of lines[who]) { const t = index[who][clipKey(s)] / 100; assert.ok(t < 1.5 + s.length * 0.1, `${who} takes ${t}s: ${s}`); } });
  test('200 real runs never deal an unrecorded line', () => { for (let seed = 1; seed <= 200; seed++) for (const d of ['story', 'standard', 'nightmare']) { const r = makeRun(seed, d); for (const c of CALLS) { const s = script(r, { id: c.id, retry: seed % 2 === 0 }, { here: 'the foyer', last: 'the study', hint: 'Trust the quiet ones.' }); for (const t of [...s.lines.map((l) => l.text), s.ask.a]) for (const q of sentences(t)) assert.ok(index[s.who][clipKey(q)], `${s.who}: ${q}`); } } });
};
