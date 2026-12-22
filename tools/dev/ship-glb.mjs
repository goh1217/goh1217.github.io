// node tools/dev/ship-glb.mjs in.glb out.glb [--mb 18] [--tris 600000] [--draws 250] [--vram 400] [--tex 1024] [--q 84] [--external] [--no-instance] [--report]
// Optimise a GLB for the web: dedup, GPU instancing, weld, prune, meshopt, WebP. Keeps node names, extras, uv1 and vertex colours.
// --tex N   max texture size. --external  strips tile sets that exist in public/realms/materials and records them in material.extras.pq_mat instead.
// Prints size, draw calls, triangles and texture memory (RGBA8 + mips); exit code 1 when over budget (0 = no limit). --report only measures in.glb.
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { dedup, prune, weld, instance, meshopt, listTextureSlots } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'; import sharp from 'sharp'; import { statSync, mkdirSync } from 'node:fs'; import { dirname } from 'node:path';
const a = process.argv.slice(2), VAL = ['mb', 'tris', 'draws', 'vram', 'tex', 'q', 'minInst']; const o = { mb: 18, tris: 600000, draws: 250, vram: 400, tex: 1024, q: 84, minInst: 3 }; const files = [];
for (let i = 0; i < a.length; i++) if (a[i].startsWith('--')) { const k = a[i].slice(2); o[k] = VAL.includes(k) ? +a[++i] : true; } else files.push(a[i]);
if (!files.length || (files.length < 2 && !o.report)) { console.error('usage: ship-glb.mjs in.glb out.glb [--mb 18] [--tris n] [--draws n] [--vram MB] [--tex 1024] [--no-instance] [--report]'); process.exit(2); }
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(files[0]), root = doc.getRoot(); doc.setLogger({ debug() {}, info() {}, warn: (m) => { if (!/out of \[0,1\] range/.test(m)) console.warn('[ship]', m); }, error: console.error });
if (!o.report) {
  // Blender writes unused normals/uv on some meshes; prune drops only what no material can read, but uv1 has no material slot, so protect it.
  const keepUV = root.listMeshes().some((m) => m.listPrimitives().some((p) => p.getAttribute('TEXCOORD_1')));
  if (o.external) for (const m of root.listMaterials()) if (m.getExtras().pq_mat) { m.setBaseColorTexture(null).setNormalTexture(null).setMetallicRoughnessTexture(null).setOcclusionTexture(null); }
  await doc.transform(dedup({ keepUniqueNames: true }));
  if (!o['no-instance']) await doc.transform(instance({ min: o.minInst }));
  await doc.transform(weld(), prune({ keepAttributes: true, keepLeaves: true, keepExtras: true, keepSolidTextures: true }));
  for (const t of root.listTextures()) { // already-webp textures within the size limit pass through untouched (no generation loss)
    const s = t.getSize(), big = s && Math.max(...s) > o.tex; if (t.getMimeType() === 'image/webp' && !big) continue;
    let im = sharp(t.getImage()); if (big) im = im.resize({ width: Math.round(s[0] * o.tex / Math.max(...s)), height: Math.round(s[1] * o.tex / Math.max(...s)), fit: 'fill', kernel: 'lanczos3' });
    t.setImage(new Uint8Array(await im.webp({ quality: listTextureSlots(t).includes('normalTexture') ? Math.max(o.q, 86) : o.q, smartSubsample: true, effort: 5 }).toBuffer())).setMimeType('image/webp'); if (t.getURI()) t.setURI(t.getURI().replace(/\.\w+$/, '.webp'));
  }
  if (root.listTextures().length) doc.createExtension(ALL_EXTENSIONS.find((e) => e.EXTENSION_NAME === 'EXT_texture_webp')).setRequired(true);
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 14, quantizeColor: 8 }));
  if (keepUV && !root.listMeshes().some((m) => m.listPrimitives().some((p) => p.getAttribute('TEXCOORD_1')))) { console.error('[ship] uv1 was lost'); process.exit(1); }
  mkdirSync(dirname(files[1]), { recursive: true }); await io.write(files[1], doc);
}
let draws = 0, tris = 0, inst = 0, vram = 0; const per = [];
for (const n of root.listNodes()) { const m = n.getMesh(); if (!m) continue; const e = n.getExtension('EXT_mesh_gpu_instancing'), c = e ? e.listAttributes()[0].getCount() : 1; if (e) inst += c; let t = 0; for (const p of m.listPrimitives()) { draws++; t += (p.getIndices() ?? p.getAttribute('POSITION')).getCount() / 3; } tris += t * c; per.push([n.getName(), Math.round(t * c)]); }
const tx = root.listTextures().map((t) => { const s = t.getSize() || [0, 0]; const v = s[0] * s[1] * 4 * 4 / 3 / 1048576; vram += v; return [t.getName() || t.getURI(), s.join('x'), Math.round(t.getImage().byteLength / 1024)]; });
const mb = statSync(files[o.report ? 0 : 1]).size / 1e6, bad = []; if (o.mb && mb > o.mb) bad.push('size'); if (o.tris && tris > o.tris) bad.push('triangles'); if (o.draws && draws > o.draws) bad.push('draw calls'); if (o.vram && vram > o.vram) bad.push('texture memory');
console.log(`[ship] ${files[o.report ? 0 : 1]}\n  size ${mb.toFixed(2)}/${o.mb} MB  draws ${draws}/${o.draws} (${inst} instances)  tris ${Math.round(tris)}/${o.tris}  textures ${tx.length}, ${vram.toFixed(0)}/${o.vram} MB VRAM  materials ${root.listMaterials().length}`);
console.log('  heaviest meshes: ' + per.sort((x, y) => y[1] - x[1]).slice(0, 5).map((x) => x.join(' ')).join(', ')); console.log('  heaviest textures: ' + tx.sort((x, y) => y[2] - x[2]).slice(0, 5).map((x) => `${x[0]} ${x[1]} ${x[2]}KB`).join(', '));
if (bad.length) { console.error(`[ship] OVER BUDGET: ${bad.join(', ')}`); process.exit(1); }
