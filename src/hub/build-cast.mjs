// Makes the light copies of public/models that the hub streams (src/hub/cast). The originals stay untouched and are the fallback.
// Some originals hold over a million triangles, far past the frame budget. Run again after changing a model: node src/hub/build-cast.mjs [file.glb ...]
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, weld, meshopt, listTextureSlots, unpartition } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'; import draco3d from 'draco3dgltf'; import sharp from 'sharp';
import { mkdirSync, statSync } from 'node:fs'; import { fileURLToPath } from 'node:url'; import { join } from 'node:path';

const root = fileURLToPath(new URL('../../', import.meta.url)), out = fileURLToPath(new URL('./cast/', import.meta.url));
const TRIS = 24000, TEX = 1024, FILES = ['esquie', 'fangyuan', 'hunter_set__bloodborne', 'trevor_gta_5', 'alexander_-_walking_pot_with_beast_arms_v1.0_raw', 'leon', 'maelle_from_clair_obscur_expedition_33', 'goh_chang_zhe'].map((f) => f + '.glb');
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]); mkdirSync(out, { recursive: true });
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'draco3d.decoder': await draco3d.createDecoderModule(), 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
/** Join vertices that share position (and uv, unless the primitive only reads a palette swatch), simplify, then rebuild smooth normals. Split normals and hair strands otherwise block every edge collapse. */
function reduce(doc, p, target) {
  const P = p.getAttribute('POSITION'), T = p.getAttribute('TEXCOORD_0'), I = p.getIndices(), palette = /^Palette/.test(p.getMaterial()?.getName() || ''), key = new Map(), pos = [], uv = [], a = [], b = [0, 0], remap = new Uint32Array(P.getCount());
  for (let i = 0; i < remap.length; i++) { P.getElement(i, a); T?.getElement(i, b); const k = a.map((v) => v.toFixed(5)).join() + (palette ? '' : '|' + b.map((v) => v.toFixed(4)).join()); let j = key.get(k); if (j === undefined) { j = pos.length / 3; key.set(k, j); pos.push(...a); uv.push(...b); } remap[i] = j; }
  let idx = new Uint32Array(I ? I.getCount() : P.getCount()); for (let i = 0; i < idx.length; i++) idx[i] = remap[I ? I.getScalar(i) : i]; const xyz = new Float32Array(pos);
  if (idx.length / 3 > target) for (const err of [0.003, 0.01, 0.03, 0.1]) { [idx] = MeshoptSimplifier.simplify(idx, xyz, 3, Math.floor(target) * 3, err, []); if (idx.length / 3 <= target * 1.2) break; }
  if (idx.length / 3 > target * 1.5 && palette) [idx] = MeshoptSimplifier.simplifySloppy(idx, xyz, 3, Math.floor(target) * 3, null, 1);
  const nid = new Map(), N = [], at = (i) => { const k = `${pos[i * 3].toFixed(5)},${pos[i * 3 + 1].toFixed(5)},${pos[i * 3 + 2].toFixed(5)}`; let n = nid.get(k); if (!n) nid.set(k, (n = [0, 0, 0])); return n; };
  for (let i = 0; i < idx.length; i += 3) { const [x, y, z] = [idx[i], idx[i + 1], idx[i + 2]].map((v) => pos.slice(v * 3, v * 3 + 3)), u = [0, 1, 2].map((k) => y[k] - x[k]), v = [0, 1, 2].map((k) => z[k] - x[k]), c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const q of [idx[i], idx[i + 1], idx[i + 2]]) { const n = at(q); for (let k = 0; k < 3; k++) n[k] += c[k]; } }
  const used = new Map(), op = [], ou = [], oi = new Uint32Array(idx.length); idx.forEach((q, i) => { let j = used.get(q); if (j === undefined) { j = used.size; used.set(q, j); op.push(...pos.slice(q * 3, q * 3 + 3)); ou.push(uv[q * 2], uv[q * 2 + 1]); const n = at(q), l = Math.hypot(...n) || 1; N.push(n[0] / l, n[1] / l, n[2] / l); } oi[i] = j; });
  const buf = doc.getRoot().listBuffers()[0], mk = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buf); for (const s of p.listSemantics()) p.setAttribute(s, null);
  p.setAttribute('POSITION', mk('VEC3', new Float32Array(op))).setAttribute('NORMAL', mk('VEC3', new Float32Array(N))).setIndices(mk('SCALAR', oi)); if (T) p.setAttribute('TEXCOORD_0', mk('VEC2', new Float32Array(ou)));
}
/** Hair cards: keep one strand in `keep`, redraw it as a short ribbon and widen it so the head stays covered. */
function strands(doc, p, { keep, widen, seg }) {
  const P = p.getAttribute('POSITION'), Nm = p.getAttribute('NORMAL'), T = p.getAttribute('TEXCOORD_0'), I = p.getIndices(), n = P.getCount(), id = new Map(), r = new Uint32Array(n), a = [], pos = [], nor = [], src = [];
  for (let i = 0; i < n; i++) { P.getElement(i, a); const k = a.map((v) => v.toFixed(5)).join(); let j = id.get(k); if (j === undefined) { j = pos.length; id.set(k, j); pos.push([...a]); nor.push(Nm.getElement(i, []).slice()); src.push(i); } r[i] = j; }
  const par = pos.map((_, i) => i), f = (x) => { while (par[x] !== x) x = par[x] = par[par[x]]; return x; }; for (let i = 0; i < I.getCount(); i += 3) { const [x, y, z] = [0, 1, 2].map((k) => f(r[I.getScalar(i + k)])); par[x] = y; par[f(z)] = f(y); }
  const wid = new Map(); for (let i = 0; i < I.getCount(); i += 3) { const t = [0, 1, 2].map((k) => r[I.getScalar(i + k)]), q = f(t[0]), e = Math.min(...[[0, 1], [1, 2], [2, 0]].map(([x, y]) => Math.hypot(...pos[t[x]].map((v, k) => v - pos[t[y]][k])))); wid.has(q) ? wid.get(q).push(e) : wid.set(q, [e]); }
  const comp = new Map(); pos.forEach((_, i) => { const q = f(i); comp.has(q) ? comp.get(q).push(i) : comp.set(q, [i]); }); const op = [], on = [], ou = [], oi = [], sub = (x, y) => x.map((v, k) => v - y[k]), dot = (x, y) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2], cross = (x, y) => [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], unit = (x) => { const l = Math.hypot(...x) || 1; return x.map((v) => v / l); }, mean = (l, q) => [0, 1, 2].map((k) => l.reduce((t, i) => t + q[i][k], 0) / l.length); let c = 0;
  for (const l of comp.values()) {
    if (l.length < 4 || c++ % keep) continue; let A = pos[l[0]], far = (o) => pos[l.reduce((b, i) => (Math.hypot(...sub(pos[i], o)) > Math.hypot(...sub(pos[b], o)) ? i : b), l[0])]; A = far(A); const B = far(A), ax = unit(sub(B, A)), L = Math.hypot(...sub(B, A)) || 1e-6, bins = Array.from({ length: seg + 1 }, () => []);
    for (const i of l) bins[Math.round((dot(sub(pos[i], A), ax) / L) * seg)]?.push(i); const pts = bins.map((b, i) => (i === 0 ? A : i === seg ? B : b.length ? mean(b, pos) : A.map((v, k) => v + ((B[k] - v) * i) / seg))), N = unit(mean(l, nor)), base = op.length / 3; const es = wid.get(f(l[0])).sort((x, y) => x - y), w = Math.min(es[es.length >> 1] * 0.5 * widen, L * 0.06);
    pts.forEach((q, i) => { const t = unit(sub(pts[Math.min(i + 1, seg)], pts[Math.max(i - 1, 0)])), s = unit(cross(t, N)), k = w * (i === seg || i === 0 ? 0.35 : 1); for (const e of [-1, 1]) { op.push(q[0] + s[0] * k * e, q[1] + s[1] * k * e, q[2] + s[2] * k * e); on.push(...N); ou.push(...(T ? T.getElement(src[l[0]], []) : [0, 0])); } if (i < seg) oi.push(base + i * 2, base + i * 2 + 1, base + i * 2 + 2, base + i * 2 + 1, base + i * 2 + 3, base + i * 2 + 2); });
  }
  const buf = doc.getRoot().listBuffers()[0], mk = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buf); p.setAttribute('POSITION', mk('VEC3', new Float32Array(op))).setAttribute('NORMAL', mk('VEC3', new Float32Array(on))).setIndices(mk('SCALAR', new Uint32Array(oi))); if (T) p.setAttribute('TEXCOORD_0', mk('VEC2', new Float32Array(ou)));
}
const count = (doc) => doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).reduce((s, p) => s + (p.getIndices() ?? p.getAttribute('POSITION')).getCount() / 3, 0);
for (const f of process.argv.length > 2 ? process.argv.slice(2) : FILES) {
  const doc = await io.read(join(root, 'public/models', f)); doc.setLogger({ debug() {}, info() {}, warn() {}, error: console.error });
  for (const e of doc.getRoot().listExtensionsUsed()) if (e.extensionName === 'KHR_draco_mesh_compression') e.dispose();
  const before = count(doc); await doc.transform(dedup(), weld());
  for (const m of doc.getRoot().listMeshes()) if (/HAIR/.test(m.getName())) for (const p of m.listPrimitives()) strands(doc, p, /BROW/.test(m.getName()) ? { keep: 2, widen: 1.5, seg: 2 } : { keep: 4, widen: 3.6, seg: 3 });
  const prims = doc.getRoot().listMeshes().filter((m) => !/HAIR/.test(m.getName())).flatMap((m) => m.listPrimitives()), size = (p) => (p.getIndices() ?? p.getAttribute('POSITION')).getCount() / 3, sum = prims.reduce((n, p) => n + size(p) ** 0.6, 0);
  if (before > TRIS * 1.2) for (const p of prims) if (size(p) > 1500) reduce(doc, p, (TRIS * size(p) ** 0.6) / sum);
  await doc.transform(prune({ keepAttributes: false }));
  for (const t of doc.getRoot().listTextures()) { const s = t.getSize(), slot = listTextureSlots(t), n = slot.includes('normalTexture'), max = n || slot.includes('baseColorTexture') ? TEX : TEX / 2; if (!s || (Math.max(...s) <= max && t.getMimeType() === 'image/webp')) continue; const k = Math.min(1, max / Math.max(...s)); t.setImage(new Uint8Array(await sharp(t.getImage()).resize(Math.round(s[0] * k), Math.round(s[1] * k)).webp({ quality: 82, effort: 5 }).toBuffer())).setMimeType('image/webp'); }
  await doc.transform(unpartition(), meshopt({ encoder: MeshoptEncoder, level: 'medium' })); await io.write(join(out, f), doc);
  console.log(f, `${Math.round(before)} -> ${Math.round(count(doc))} tris, ${(statSync(join(root, 'public/models', f)).size / 1e6).toFixed(2)} -> ${(statSync(join(out, f)).size / 1e6).toFixed(2)} MB`);
}
