import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { resolve } from 'node:path';
import { PROFILE } from '../src/data/portfolio.js';
import { SITE_URL } from './portfolio-seo.mjs';

const dist = resolve('dist');
const read = (path) => readFile(resolve(dist, path), 'utf8');

// Homepage is the original HTML portfolio, with one button into the game.
const home = await read('index.html');
assert.match(home, /<html lang="en">/);
assert.match(home, /<title>Goh Chang Zhe \| Full-Stack Developer &amp; AI Portfolio<\/title>/);
assert.equal((home.match(/<h1\b/g) || []).length, 1, 'Home must have one main heading');
assert.match(home, /<link rel="canonical" href="https:\/\/goh1217\.github\.io\/"/);
assert.doesNotMatch(home, /noindex|user-scalable=no/);
assert.equal((home.match(/href="\/play\/"/g) || []).length, 1, 'Home needs exactly one Play the game button');
assert.doesNotMatch(home, /<script type="module"/, 'Keep the game off the homepage');
const structured = JSON.parse(home.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
assert.equal(structured['@graph'][0].name, PROFILE.name);
assert.equal(structured['@graph'][1].mainEntity['@id'], `${SITE_URL}/#person`);

// Every local link and image on the original pages must exist in the build.
for (const page of ['index.html', 'about.html', 'projects.html', 'skills.html']) {
  const html = await read(page);
  for (const [, raw] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    if (/^(https?:|mailto:|tel:|data:|\/\/)/.test(raw)) continue;
    const href = decodeURI(raw.split('#')[0]);
    if (!href) {
      const id = raw.slice(1);
      if (id) assert.ok(html.includes(`id="${id}"`), `${page}: missing fragment ${raw}`);
      continue;
    }
    const path = href.startsWith('/') ? href.slice(1) : href;
    await access(resolve(dist, path + (path === '' || path.endsWith('/') ? 'index.html' : '')))
      .catch(() => assert.fail(`${page}: broken link ${raw}`));
  }
}

// The game page loads the 3D world.
const play = await read('play/index.html');
assert.match(play, /<link rel="canonical" href="https:\/\/goh1217\.github\.io\/play\/"/);
assert.match(play, /<script type="module"[^>]*src="\/assets\/[^"]+\.js"/);

const sitemap = await read('sitemap.xml');
const robots = await read('robots.txt');
assert.ok(robots.includes(`Sitemap: ${SITE_URL}/sitemap.xml`));
assert.doesNotMatch(robots, /Disallow:\s*\//);
const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
assert.equal(new Set(urls).size, 5);
for (const url of urls) {
  const pathname = new URL(url).pathname;
  const html = await read(pathname.endsWith('/') ? `${pathname.slice(1)}index.html` : pathname.slice(1));
  assert.ok(html.includes(`rel="canonical" href="${url}"`), `Canonical mismatch: ${url}`);
  assert.doesNotMatch(html, /noindex/);
  assert.match(html, /<html lang="en">/);
  assert.match(html, /<meta name="description" content="[^"]+"/);
}
for (const name of ['generic', 'elements']) {
  assert.match(await read(`${name}.html`), /noindex, follow/);
  assert.ok(!sitemap.includes(name));
}
for (const name of ['about', 'projects', 'skills']) {
  assert.ok((await read(`classic/${name}.html`)).includes(`0;url=${SITE_URL}/${name}.html`));
}
console.log('SEO checks passed: original homepage with one game button, local links, structured data, five canonical sitemap URLs and /classic/ redirects.');
