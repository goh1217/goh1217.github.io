import { SOUNDS, speech } from './sounds.js';
import { INSTRUMENTS } from './instruments.js';
import { rng } from '../util.js';
export function render(job) {
  const r = rng(job.seed);
  if (job.kind === 'sound') return SOUNDS[job.name].make(r);
  if (job.kind === 'inst') return INSTRUMENTS[job.name].make(r, job.midi);
  return speech(r, job.params);
}
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  const queue = []; let busy = false; // higher priority first; yields between jobs so urgent sounds can jump in
  const next = () => { if (!queue.length) { busy = false; return; } busy = true; queue.sort((a, b) => b.pri - a.pri || a.id - b.id); const j = queue.shift(); let data = null; try { data = render(j); } catch (e) { console.error('[audio] recipe failed', j.name, e); } postMessage({ id: j.id, data }, data ? [data.buffer] : []); setTimeout(next, 0); };
  onmessage = (e) => { if (e.data.bump) { const j = queue.find((q) => q.id === e.data.bump); if (j) j.pri = e.data.pri; return; } queue.push(e.data); if (!busy) next(); };
}
