// Cross-process slots so parallel agents don't exhaust the machine.
import { openSync, writeSync, closeSync, readFileSync, unlinkSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir, freemem } from 'node:os';
const dir = join(tmpdir(), 'portfolio-quest-slots');
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function acquire(pool, count, minFreeMB = 900) {
  mkdirSync(dir, { recursive: true });
  const t0 = Date.now(); let told = false;
  for (;;) {
    const memOk = freemem() / 1048576 > minFreeMB || Date.now() - t0 > 240000;
    for (let i = 0; memOk && i < count; i++) {
      const file = join(dir, `${pool}-${i}.lock`);
      try {
        const fd = openSync(file, 'wx'); writeSync(fd, String(process.pid)); closeSync(fd);
        const release = () => { try { if (readFileSync(file, 'utf8') === String(process.pid)) unlinkSync(file); } catch {} };
        process.on('exit', release);
        for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(1));
        return release;
      } catch {
        try { const pid = Number(readFileSync(file, 'utf8')); if (pid && !alive(pid)) unlinkSync(file); } catch {}
      }
    }
    if (!told) { console.log(`[slots] waiting for a ${pool} slot (free mem ${(freemem() / 1048576) | 0} MB)`); told = true; }
    await sleep(700 + Math.random() * 500);
  }
}
