import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { resolve } from 'node:path';
import { PROJECTS, PROFILE } from '../src/data/portfolio.js';
import { SITE_URL } from './portfolio-seo.mjs';

const dist = resolve('dist');
const home = await readFile(resolve(dist, 'index.html'), 'utf8');
assert.match(home, /<html lang="en">/);
assert.match(home, /<title>Goh Chang Zhe \| Full-Stack Developer &amp; AI Portfolio<\/title>/);
assert.equal((home.match(/<h1\b/g) || []).length, 1, 'Home must have one main heading');
assert.match(home, new RegExp(`<h1[^>]*>${PROFILE.name}</h1>`));
assert.match(home, /<meta name="description" content="[^"]+"/);
assert.match(home, /<link rel="canonical" href="https:\/\/goh1217\.github\.io\/"/);
assert.doesNotMatch(home, /noindex|user-scalable=no|SEO_HEAD|PORTFOLIO_HTML/);
for (const project of Object.values(PROJECTS)) {
  assert.ok(home.includes(project.blurb.replaceAll('&', '&amp;')), `${project.title} missing from initial HTML`);
  assert.ok(home.includes(project.github), `${project.title} needs a crawlable source link`);
}
const structured = JSON.parse(home.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
assert.equal(structured['@graph'][0].name, PROFILE.name);
assert.equal(structured['@graph'][1].mainEntity['@id'], `${SITE_URL}/#person`);

// Check all local homepage links and images, including fragment destinations.
for (const [, href] of home.matchAll(/(?:href|src)="([^"]+)"/g)) {
  if (href.startsWith('#')) {
    assert.ok(home.includes(`id="${href.slice(1)}"`), `Missing fragment ${href}`);
  } else if (href.startsWith('/')) {
    await access(resolve(dist, href.slice(1) + (href.endsWith('/') ? 'index.html' : '')));
  }
}
const initialJsPath = home.match(/<script type="module"[^>]*src="([^"]+)"/)[1];
const initialJs = await readFile(resolve(dist, initialJsPath.slice(1)), 'utf8');
assert.ok(Buffer.byteLength(initialJs) < 20_000, 'Keep the game out of the initial JavaScript bundle');
assert.doesNotMatch(home, /rel="modulepreload"[^>]*game-entry/, 'Do not eagerly preload the game');

const sitemap = await readFile(resolve(dist, 'sitemap.xml'), 'utf8');
const robots = await readFile(resolve(dist, 'robots.txt'), 'utf8');
assert.ok(robots.includes(`Sitemap: ${SITE_URL}/sitemap.xml`));
assert.doesNotMatch(robots, /Disallow:\s*\//);
const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
assert.equal(new Set(urls).size, 4);
for (const url of urls) {
  const pathname = new URL(url).pathname;
  const html = await readFile(resolve(dist, pathname === '/' ? 'index.html' : pathname.slice(1)), 'utf8');
  assert.ok(html.includes(`rel="canonical" href="${url}"`), `Canonical mismatch: ${url}`);
  assert.doesNotMatch(html, /noindex/);
  assert.match(html, /<html lang="en">/);
  assert.match(html, /<meta name="description" content="[^"]+"/);
}
for (const name of ['generic', 'elements']) {
  assert.match(await readFile(resolve(dist, `classic/${name}.html`), 'utf8'), /noindex, follow/);
  assert.ok(!sitemap.includes(name));
}
for (const name of ['about', 'projects', 'skills']) {
  assert.ok((await readFile(resolve(dist, `${name}.html`), 'utf8')).includes(`0;url=${SITE_URL}/classic/${name}.html`));
}
console.log(`SEO checks passed: readable project content, structured data, local links, four canonical sitemap URLs, legacy redirects and ${Buffer.byteLength(initialJs)}-byte initial JS.`);
