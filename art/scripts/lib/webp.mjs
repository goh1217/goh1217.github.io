// node webp.mjs '[{"in":"a.png","out":"a.webp","q":86,"size":1024,"lossless":false,"alpha":true}]'   (or @file.json)
import sharp from 'sharp'; import { readFileSync, statSync, mkdirSync } from 'node:fs'; import { dirname } from 'node:path';
const a = process.argv[2]; const jobs = JSON.parse(a[0] === '@' ? readFileSync(a.slice(1), 'utf8') : a);
for (const j of jobs) {
  mkdirSync(dirname(j.out), { recursive: true });
  let s = sharp(j.in); if (j.size) s = s.resize(j.size, j.size, { fit: 'fill', kernel: 'lanczos3' }); if (j.gray) s = s.toColourspace('b-w');
  await s.webp({ quality: j.q ?? 86, lossless: !!j.lossless, smartSubsample: true, effort: 5, alphaQuality: 90 }).toFile(j.out);
  if (!j.quiet) console.log(`[webp] ${j.out} ${(statSync(j.out).size / 1024) | 0} KB`);
}
