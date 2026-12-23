import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PROFILE, EDUCATION, SKILLS } from '../src/data/portfolio.js';

// Update this if the production domain changes. Do not use a preview URL.
export const SITE_URL = 'https://goh1217.github.io';
const title = `${PROFILE.name} | Full-Stack Developer & AI Portfolio`;
const description = `${PROFILE.name}, full-stack developer and software engineering student at UTM in Malaysia. Explore web, Flutter and AI projects, skills and achievements.`;
const escape = (value) => String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const json = (value) => JSON.stringify(value).replace(/</g, '\\u003c');

function schema() {
  const personId = `${SITE_URL}/#person`;
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Person', '@id': personId, name: PROFILE.name,
        url: `${SITE_URL}/`, image: `${SITE_URL}${PROFILE.photo}`,
        description, sameAs: Object.values(PROFILE.socials),
        homeLocation: { '@type': 'Place', name: PROFILE.location },
        affiliation: { '@type': 'CollegeOrUniversity', name: EDUCATION.university },
        knowsAbout: [...SKILLS.Frontend, ...SKILLS.Backend, ...SKILLS.Mobile],
      },
      {
        '@type': 'ProfilePage', '@id': `${SITE_URL}/#webpage`,
        url: `${SITE_URL}/`, name: title, description,
        mainEntity: { '@id': personId }, inLanguage: 'en',
      },
    ],
  };
}

const playTitle = `Portfolio Quest — 3D Game | ${PROFILE.name}`;
const playDescription = `Relight a ruined library in ${PROFILE.name}'s 3D portfolio: outlast a horror manor, duel through a burning city, free a storm-bound isle and open the projects behind them.`;

function playHead() {
  return `<title>${escape(playTitle)}</title>
    <meta name="description" content="${escape(playDescription)}" />
    <meta name="author" content="${escape(PROFILE.name)}" />
    <meta name="theme-color" content="#0b191f" />
    <link rel="canonical" href="${SITE_URL}/play/" />
    <meta property="og:type" content="website" />
    <meta property="og:title" content="${escape(playTitle)}" />
    <meta property="og:description" content="${escape(playDescription)}" />
    <meta property="og:url" content="${SITE_URL}/play/" />
    <meta property="og:image" content="${SITE_URL}${PROFILE.photo}" />`;
}

const sitePages = {
  'index.html': { title, description, canonical: `${SITE_URL}/` },
  'about.html': { title: `About ${PROFILE.name} | UTM Software Engineering`, description: `Learn about ${PROFILE.name}, a UTM software engineering student in Johor Bahru, Malaysia, including education, achievements and background.` },
  'projects.html': { title: `Web, Mobile & AI Projects | ${PROFILE.name}`, description: `Explore ${PROFILE.name}'s BizView, Solar Vision AI, SafeLah and SmartServe-KolejCare projects, with technology stacks, demos and source code.` },
  'skills.html': { title: `Technical Skills | ${PROFILE.name}`, description: `${PROFILE.name}'s technical skills in full-stack development, Flutter, React, Next.js, backend systems, databases and AI integration.` },
};

function enhanceClassic(html, name) {
  const page = sitePages[name];
  html = html.replace('<html>', '<html lang="en">')
    .replace(/, user-scalable=no/g, '')
    .replace(/\s*<title>[\s\S]*?<\/title>/, '')
    .replace(/\s*<meta name="description"[^>]*>/, '');
  const canonical = page?.canonical || `${SITE_URL}/${name}`;
  const meta = page ? `<title>${escape(page.title)}</title>
    <meta name="description" content="${escape(page.description)}" />
    <link rel="canonical" href="${canonical}" />
    <meta property="og:title" content="${escape(page.title)}" />
    <meta property="og:description" content="${escape(page.description)}" />
    <meta property="og:url" content="${canonical}" />
    <meta property="og:type" content="website" />
    <meta property="og:image" content="${SITE_URL}${PROFILE.photo}" />${name === 'index.html' ? `
    <script type="application/ld+json">${json(schema())}</script>` : ''}` : '<title>Template reference</title><meta name="robots" content="noindex, follow" />';
  return html.replace('</head>', `${meta}\n</head>`)
    .replace(/(<\/html>)[\s\S]*$/, '$1\n')
    .replace(/<iframe\b[^>]*>/g, (tag, index) => `${tag.slice(0, -1)} loading="lazy" title="Project video demonstration ${index}">`);
}

function sitemap() {
  const paths = ['/', '/about.html', '/projects.html', '/skills.html', '/play/'];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths.map((path) => `  <url><loc>${SITE_URL}${path}</loc></url>`).join('\n')}\n</urlset>\n`;
}

export function portfolioSeo() {
  let outDir;
  let building = false;
  return {
    name: 'portfolio-seo',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
      building = config.command === 'build';
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        return html.replace('<!-- SEO_HEAD: generated from src/data/portfolio.js by Vite -->', playHead());
      },
    },
    closeBundle() {
      if (!building) return;
      writeFileSync(resolve(outDir, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`);
      writeFileSync(resolve(outDir, 'sitemap.xml'), sitemap());
      for (const name of [...Object.keys(sitePages), 'generic.html', 'elements.html']) {
        const path = resolve(outDir, name);
        writeFileSync(path, enhanceClassic(readFileSync(path, 'utf8'), name));
      }
      // The original pages briefly lived under /classic/; send those URLs back to the root pages.
      for (const name of ['index.html', 'about.html', 'projects.html', 'skills.html']) {
        const target = `${SITE_URL}/${name === 'index.html' ? '' : name}`;
        mkdirSync(resolve(outDir, 'classic'), { recursive: true });
        writeFileSync(resolve(outDir, 'classic', name), `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escape(sitePages[name].title)}</title><link rel="canonical" href="${target}"><meta http-equiv="refresh" content="0;url=${target}"></head><body><a href="${target}">Continue to ${escape(sitePages[name].title)}</a></body></html>
`);
      }
    },
  };
}
