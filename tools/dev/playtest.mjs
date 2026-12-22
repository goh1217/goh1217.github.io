// Drive the game in headless Chrome on the real GPU (no dependencies; CDP over Node's WebSocket).
// node tools/dev/playtest.mjs <script.mjs> [--out dir] [--w 1280] [--h 720] [--igpu] [--touch] [--max 170]
// script: export default async (p) => { await p.goto('/play/?realm=x&debug=1'); ... }
import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { acquire } from './slots.mjs';
const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf(`--${n}`); return i < 0 ? d : argv[i + 1]; };
const flag = (n) => argv.includes(`--${n}`);
const VALUED = ['--out', '--w', '--h', '--max', '--base'];
const scriptArg = argv.find((a, i) => !a.startsWith('--') && !VALUED.includes(argv[i - 1]));
if (!scriptArg) { console.error('usage: playtest.mjs script.mjs [--out dir] [--igpu] [--touch] [--max s]'); process.exit(2); }
const W = +opt('w', 1280), H = +opt('h', 720), out = resolve(opt('out', join(tmpdir(), 'pq-shots')));
const BASE = opt('base', process.env.PQ_BASE || 'http://localhost:5180');
mkdirSync(out, { recursive: true });
const release = await acquire('chrome', 2);
const profile = mkdtempSync(join(tmpdir(), 'pq-chrome-'));
const chrome = spawn(process.env.CHROME || (process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : 'google-chrome'), [
  ...(process.platform === 'win32' ? [] : ['--no-sandbox']),
  '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, `--window-size=${W},${H}`,
  process.platform === 'win32' ? '--use-angle=d3d11' : '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', flag('igpu') ? '--force_low_power_gpu' : '--force_high_performance_gpu',
  '--autoplay-policy=no-user-gesture-required', '--mute-audio', '--no-first-run', '--no-default-browser-check',
  '--disable-extensions', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', 'about:blank',
], { stdio: ['ignore', 'ignore', 'pipe'] });
let done = false;
const finish = (code) => {
  if (done) return; done = true;
  try { chrome.kill(); } catch {}
  release();
  setTimeout(() => { try { rmSync(profile, { recursive: true, force: true, maxRetries: 4, retryDelay: 200 }); } catch {} process.exit(code); }, 400);
};
const max = +opt('max', 170) * 1000;
setTimeout(() => { console.error(`[playtest] TIMEOUT after ${max / 1000}s (raise with --max)`); finish(3); }, max);
const wsUrl = await new Promise((res, rej) => {
  let b = ''; chrome.stderr.on('data', (d) => { b += d; const m = b.match(/DevTools listening on (ws:\S+)/); if (m) res(m[1]); });
  setTimeout(() => rej(new Error('chrome did not start: ' + b)), 20000);
});
const ws = new WebSocket(wsUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let id = 0; const pending = new Map(); let session; const errors = [], logs = [];
const send = (method, params = {}, sid = session) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej, method }); ws.send(JSON.stringify({ id: i, method, params, sessionId: sid })); });
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id) { const q = pending.get(m.id); pending.delete(m.id); m.error ? q.rej(new Error(`${q.method}: ${m.error.message}`)) : q.res(m.result); return; }
  if (m.method === 'Runtime.exceptionThrown') { const d = m.params.exceptionDetails; errors.push('EXCEPTION ' + (d.exception?.description || d.text)); }
  if (m.method === 'Runtime.consoleAPICalled') {
    const t = m.params.args.map((a) => a.value ?? a.description ?? '').join(' ');
    logs.push(`${m.params.type}: ${t}`); if (m.params.type === 'error') errors.push('console.error ' + t.slice(0, 600));
  }
  if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) errors.push(`HTTP ${m.params.response.status} ${m.params.response.url}`);
});
const { targetId } = await send('Target.createTarget', { url: 'about:blank' }, undefined);
session = (await send('Target.attachToTarget', { targetId, flatten: true }, undefined)).sessionId;
await Promise.all([send('Page.enable'), send('Runtime.enable'), send('Network.enable')]);
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: flag('touch') });
if (flag('touch')) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
await send('Emulation.setFocusEmulationEnabled', { enabled: true });
const VK = { Space: [' ', 32], Enter: ['Enter', 13], Escape: ['Escape', 27], Tab: ['Tab', 9], ShiftLeft: ['Shift', 16], ControlLeft: ['Control', 17], ArrowUp: ['ArrowUp', 38], ArrowDown: ['ArrowDown', 40], ArrowLeft: ['ArrowLeft', 37], ArrowRight: ['ArrowRight', 39] };
const keyInfo = (code) => VK[code] || (code.startsWith('Key') ? [code[3].toLowerCase(), code.charCodeAt(3)] : code.startsWith('Digit') ? [code[5], code.charCodeAt(5)] : [code, 0]);
const keyEvt = (type, code) => { const [key, vk] = keyInfo(code); return send('Input.dispatchKeyEvent', { type, code, key, windowsVirtualKeyCode: vk, ...(type === 'keyDown' && key.length === 1 ? { text: key } : {}) }); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const p = {
  W, H, out, errors, logs, wait, send,
  async goto(path) { await send('Page.navigate', { url: path.startsWith('http') ? path : BASE + path }); await wait(500); },
  // p.eval('expr') or p.eval((a, b) => ..., a, b); promises are awaited
  async eval(fn, ...args) {
    const expression = typeof fn === 'function' ? `(${fn})(${args.map((a) => JSON.stringify(a)).join(',')})` : fn;
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.exceptionDetails) throw new Error('page: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    return r.result.value;
  },
  async waitFor(expr, ms = 60000) { const t = Date.now(); while (Date.now() - t < ms) { if (await p.eval(expr).catch(() => false)) return Date.now() - t; await wait(150); } throw new Error(`waitFor timed out: ${expr}\n${errors.join('\n')}`); },
  down: (code) => keyEvt('keyDown', code), up: (code) => keyEvt('keyUp', code),
  async key(code, ms = 60) { await keyEvt('keyDown', code); await wait(ms); await keyEvt('keyUp', code); },
  mouse: (type, x, y, button = 'left') => send('Input.dispatchMouseEvent', { type, x, y, button, buttons: type === 'mouseReleased' ? 0 : button === 'right' ? 2 : 1, clickCount: 1 }),
  async click(x, y, button = 'left') { await p.mouse('mousePressed', x, y, button); await wait(40); await p.mouse('mouseReleased', x, y, button); },
  async clickOn(sel) { const c = await p.eval((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r && [r.x + r.width / 2, r.y + r.height / 2]; }, sel); if (!c) throw new Error('no element ' + sel); await p.click(...c); },
  async shot(name) { const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 88 }); const f = join(out, name.endsWith('.jpg') ? name : name + '.jpg'); writeFileSync(f, Buffer.from(data, 'base64')); console.log('shot', f); return f; },
  // frame-time stats over `s` seconds of real rAF
  fps: (s = 4) => p.eval((sec) => new Promise((res) => { const d = []; let l = performance.now(); const e = l + sec * 1000; const f = (t) => { d.push(t - l); l = t; if (t < e) requestAnimationFrame(f); else { d.shift(); const a = [...d].sort((x, y) => x - y); res({ frames: d.length, avgFps: +(1000 / (d.reduce((x, y) => x + y, 0) / d.length)).toFixed(1), p50ms: +a[a.length >> 1].toFixed(1), p95ms: +a[(a.length * .95) | 0].toFixed(1), worstMs: +a.at(-1).toFixed(1) }); } }; requestAnimationFrame(f); }), s),
  gpu: () => p.eval(() => { const g = document.createElement('canvas').getContext('webgl2'); return g && g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL); }),
};
try {
  const mod = await import(pathToFileURL(resolve(scriptArg)).href);
  const r = await mod.default(p);
  if (r !== undefined) console.log(typeof r === 'string' ? r : JSON.stringify(r, null, 1));
  console.log(errors.length ? `PAGE ERRORS (${errors.length}):\n${[...new Set(errors)].slice(0, 15).join('\n')}` : 'no page errors');
  finish(0);
} catch (e) { console.error('SCRIPT FAILED', e.message); if (errors.length) console.error([...new Set(errors)].slice(0, 15).join('\n')); try { await p.shot('failure'); } catch {} finish(1); }
