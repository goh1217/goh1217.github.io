// node tools/dev/blender.mjs <script.py> [-- args]   Runs Blender headless, max 2 at once.
import { spawn } from 'node:child_process';
import { acquire } from './slots.mjs';
const BLENDER = process.env.BLENDER || 'D:/Blender/blender.exe';
const [script, ...rest] = process.argv.slice(2);
if (!script) { console.error('usage: blender.mjs script.py [-- args]'); process.exit(2); }
const release = await acquire('blender', 2);
const t = Date.now();
const p = spawn(BLENDER, ['--background', '--factory-startup', '--python-exit-code', '1', '--python', script, ...(rest.length ? (rest[0] === '--' ? rest : ['--', ...rest]) : [])], { stdio: ['ignore', 'pipe', 'pipe'] });
const noisy = /HIPEW|^Fra:|Saved:|^\s*$|Remaining:/;
let buf = '';
const feed = (d) => { buf += d; const l = buf.split(/\r?\n/); buf = l.pop(); for (const x of l) if (!noisy.test(x)) console.log(x); };
p.stdout.on('data', feed); p.stderr.on('data', feed);
process.on('exit', () => { try { p.kill(); } catch {} });
p.on('close', (code) => { if (buf) console.log(buf); release(); console.log(`[blender] exit ${code} in ${((Date.now() - t) / 1000).toFixed(1)}s`); process.exit(code ?? 1); });
