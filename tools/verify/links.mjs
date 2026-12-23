// The games and the portfolio stay joined: every realm, card and tour stop points at a project that exists.
import fs from 'node:fs';
import { PROJECTS } from '../../src/data/portfolio.js';
import { BOOKS, SCAM, SUN_STEPS, TOUR, WORK } from '../../src/data/links.js';
import { GATES } from '../../src/hub/layout.js';
import { TELLS } from '../../src/realms/hollowbrook/calls.js';
import { RELAYS } from '../../src/realms/sunder/layout.js';
export default async ({ test, assert }) => {
  const real = (p) => PROJECTS[p.replace('project:', '')];
  test('each realm, its gate and its card name the same real project', () => { for (const id in GATES) { const src = fs.readFileSync(new URL(`../../src/realms/${id}/index.js`, import.meta.url), 'utf8'), p = src.match(/project: '([^']+)'/)?.[1]; assert.equal(p, GATES[id].project, id); assert.ok(real(p), `${id}: ${p}`); assert.ok(WORK[p], p); assert.ok(real(p).title.startsWith(WORK[p].name), p); } });
  test('the tour shows every project once', () => { const shown = TOUR.map((t) => t.panel).filter((p) => p.startsWith('project:')); for (const p of shown) assert.ok(real(p), p); assert.equal(new Set(shown).size, Object.keys(PROJECTS).length); });
  test('scam cards match spoken tells, sun steps match relays, bars stay in range', () => { for (const k in SCAM) assert.ok(TELLS[k], k); assert.equal(SUN_STEPS.length, RELAYS.length); for (const b of BOOKS) for (const [, v] of b.bars) assert.ok(v > 0 && v <= 100, b.id); });
};
