// Runs every tools/verify/<area>.mjs in node. Usage: node tools/verify-realms.mjs [area ...]
// An area file exports default async ({ test, assert, near }) => { test('name', () => {...}) }
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const dir = join(dirname(fileURLToPath(import.meta.url)), 'verify'), want = process.argv.slice(2); let pass = 0, fail = 0;
const near = (a, b, eps = 0.02, msg = '') => assert.ok(Math.abs(a - b) <= eps, `${msg} expected ${b} ± ${eps}, got ${a}`);
for (const f of readdirSync(dir).filter((x) => x.endsWith('.mjs')).sort()) {
  const area = f.replace('.mjs', ''); if (want.length && !want.includes(area)) continue; const queue = [];
  try { const mod = await import(pathToFileURL(join(dir, f)).href); await mod.default({ test: (name, fn) => queue.push([name, fn]), assert, near }); } catch (e) { queue.push(['load ' + f, () => { throw e; }]); }
  for (const [name, fn] of queue) try { await fn(); pass++; console.log(`  ok   ${area}: ${name}`); } catch (e) { fail++; console.log(`  FAIL ${area}: ${name}\n       ${String(e.message).split('\n').slice(0, 6).join('\n       ')}`); }
}
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
