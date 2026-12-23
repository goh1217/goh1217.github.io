// Records every spoken line and indexes the clips. Usage: npm run voices [-- speaker ...] [--force]
//   Existing clips are never replaced unless --force names their speaker, so your own recordings are safe.
//   To use your own voice for a line, find it in tools/voice/lines.csv, save your mp3 under that file name in public/voice, and run this again.
import { execFile } from 'node:child_process'; import { promisify } from 'node:util'; import os from 'node:os'; import path from 'node:path'; import fs from 'node:fs'; import { fileURLToPath } from 'node:url';
import { clipKey } from '../../src/engine/audio/lines.js'; import { allLines } from './list.mjs';
const run = promisify(execFile), here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, '../../public/voice'), args = process.argv.slice(2), force = args.includes('--force'), only = args.filter((a) => !a.startsWith('--'));
if (force && !only.length) { console.error('--force needs the speakers to record again, for example: npm run voices -- king --force'); process.exit(1); }
const cast = JSON.parse(fs.readFileSync(path.join(here, 'cast.json'), 'utf8')), lines = allLines(), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'voice-')), todo = [];
for (const who in lines) { fs.mkdirSync(path.join(root, who), { recursive: true }); for (const text of lines[who]) { const key = clipKey(text), out = path.join(root, who, key + '.mp3'); if (only.length && !only.includes(who)) continue; if (force || !fs.existsSync(out)) todo.push({ who, text, out, wav: path.join(tmp, `${who}-${key}.wav`), c: cast[who] }); } }
const pool = async (list, n, fn) => { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < list.length) await fn(list[i++]); })); };
const seconds = async (f) => +(await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f])).stdout;
if (todo.length) {
  console.log(`recording ${todo.length} clips`); const groups = Array.from({ length: 3 }, (_, i) => todo.filter((_, k) => k % 3 === i)).filter((g) => g.length);
  await Promise.all(groups.map((g, i) => { const f = path.join(tmp, `jobs${i}.json`); fs.writeFileSync(f, JSON.stringify(g.map((j) => ({ voice: j.c.base, rate: j.c.rate, text: j.text.replace(/^\.+/, ''), out: j.wav })))); return run('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(here, 'speak.ps1'), f]); }));
  // size moves pitch and mouth size together, atempo gives the time back; then trim, level, and hurry a slow reading a little so calls keep their pace
  await pool(todo, 5, async (j) => {
    const sr = +(await run('ffprobe', ['-v', 'error', '-show_entries', 'stream=sample_rate', '-of', 'csv=p=0', j.wav])).stdout, trim = 'silenceremove=start_periods=1:start_threshold=-48dB:start_silence=0.02', flip = `${trim},areverse,${trim},areverse`;
    const mid = j.wav.replace('.wav', '.m.wav'); await run('ffmpeg', ['-v', 'error', '-y', '-i', j.wav, '-af', `asetrate=${Math.round(sr * j.c.size)},aresample=24000,atempo=${(1 / j.c.size).toFixed(4)},${flip}`, '-ac', '1', mid]);
    const fit = Math.min(1.22, Math.max(1, (await seconds(mid)) / Math.max(0.45, 0.2 + j.text.length * 0.055))); await run('ffmpeg', ['-v', 'error', '-y', '-i', mid, '-af', `atempo=${fit.toFixed(3)},speechnorm=p=0.85:e=6,alimiter=limit=0.9`, '-ar', '24000', '-ac', '1', '-c:a', 'libmp3lame', '-b:a', `${j.c.kbps}k`, '-map_metadata', '-1', j.out]);
  });
}
fs.rmSync(tmp, { recursive: true, force: true });
// index: only clips that exist, with their length in hundredths of a second
const index = {}, csv = ['speaker,file,line'], all = []; let missing = 0, unused = 0;
for (const who in lines) { index[who] = {}; const keys = new Set(); for (const text of lines[who]) { const key = clipKey(text), f = path.join(root, who, key + '.mp3'); keys.add(key + '.mp3'); csv.push(`${who},${who}/${key}.mp3,"${text.replace(/"/g, '""')}"`); fs.existsSync(f) ? all.push([who, key, f]) : missing++; } unused += fs.readdirSync(path.join(root, who)).filter((f) => !keys.has(f)).length; }
await pool(all, 8, async ([who, key, f]) => { index[who][key] = Math.round((await seconds(f)) * 100); }); for (const who in index) index[who] = Object.fromEntries(Object.entries(index[who]).sort(([a], [b]) => (a < b ? -1 : 1)));
fs.writeFileSync(path.join(root, 'index.json'), JSON.stringify(index)); fs.writeFileSync(path.join(here, 'lines.csv'), '\ufeff' + csv.join('\n') + '\n');
console.log(`${all.length} clips indexed, ${missing} missing, ${unused} unused files left alone, ${(all.reduce((s, a) => s + fs.statSync(a[2]).size, 0) / 1e6).toFixed(1)} MB`);
