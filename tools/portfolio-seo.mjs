import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PROFILE, EDUCATION, PROJECTS, SKILLS, ACHIEVEMENTS } from '../src/data/portfolio.js';

// Update this if the production domain changes. Do not use a preview URL.
export const SITE_URL = 'https://goh1217.github.io';
const title = `${PROFILE.name} | Full-Stack Developer & AI Portfolio`;
const description = `${PROFILE.name}, full-stack developer and software engineering student at UTM in Malaysia. Explore web, Flutter and AI projects, skills and achievements.`;
const escape = (value) => String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const json = (value) => JSON.stringify(value).replace(/</g, '\\u003c');

function head() {
  const personId = `${SITE_URL}/#person`;
  const schema = {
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
  return `<title>${escape(title)}</title>
    <meta name="description" content="${escape(description)}" />
    <meta name="author" content="${escape(PROFILE.name)}" />
    <meta name="robots" content="index, follow, max-image-preview:large" />
    <meta name="theme-color" content="#0b191f" />
    <link rel="canonical" href="${SITE_URL}/" />
    <meta property="og:type" content="profile" />
    <meta property="og:site_name" content="${escape(PROFILE.name)} — Portfolio Quest" />
    <meta property="og:title" content="${escape(title)}" />
    <meta property="og:description" content="${escape(description)}" />
    <meta property="og:url" content="${SITE_URL}/" />
    <meta property="og:image" content="${SITE_URL}${PROFILE.photo}" />
    <meta property="og:image:alt" content="Portrait of ${escape(PROFILE.name)}" />
    <meta name="twitter:card" content="summary" />
    <meta name="twitter:title" content="${escape(title)}" />
    <meta name="twitter:description" content="${escape(description)}" />
    <meta name="twitter:image" content="${SITE_URL}${PROFILE.photo}" />
    <meta name="twitter:image:alt" content="Portrait of ${escape(PROFILE.name)}" />
    <script type="application/ld+json">${json(schema)}</script>`;
}

function portfolio() {
  return `<main id="portfolio-landing">
    <a class="skip-link" href="#portfolio">Skip to portfolio</a>
    <section class="landing-hero" aria-labelledby="portfolio-title">
      <div class="landing-intro">
        <p class="landing-eyebrow">PORTFOLIO QUEST · CHAPTER I</p>
        <h1 id="portfolio-title">${escape(PROFILE.name)}</h1>
        <p class="landing-tagline">${escape(PROFILE.tagline)}</p>
        <p class="landing-world">Hollowbrook <em>Manor</em></p>
        <p class="landing-story">Beyond the iron gates, three forgotten seals hold a silent archive shut.
          Carry your lantern into the courtyard and discover my work through an atmospheric 3D world.</p>
        <div class="landing-actions">
          <button id="enter-game" type="button">Enter the courtyard →</button>
          <a href="#portfolio">Read my portfolio ↓</a>
        </div>
        <p class="landing-note">WASD + mouse · Touch supported · Or scroll to explore my work</p>
        <p id="game-status" role="status" aria-live="polite"></p>
        <noscript><p>The game requires JavaScript. All portfolio content is available below.</p></noscript>
      </div>
      <img class="landing-portrait" src="${escape(PROFILE.photo)}" alt="${escape(PROFILE.name)}" width="280" height="280" fetchpriority="high" />
    </section>
    <div id="portfolio" class="portfolio-content">
      <nav class="portfolio-nav" aria-label="Portfolio sections">
        <a href="#about">About</a><a href="#projects">Projects</a><a href="#skills">Skills</a><a href="#contact">Contact</a>
        <a href="/classic/">Classic portfolio</a>
      </nav>
      <section id="about" aria-labelledby="about-title">
        <p class="landing-eyebrow">ABOUT</p><h2 id="about-title">Full-stack development & AI integration</h2>
        <p>I'm ${escape(PROFILE.name)}, a software engineering student at ${escape(EDUCATION.university)} in ${escape(PROFILE.location)}.
          I build web applications, Flutter mobile apps and AI-powered systems that solve real-world problems.</p>
        <p>${escape(EDUCATION.degree)} · CGPA ${escape(EDUCATION.cgpa)} · Expected graduation: ${escape(EDUCATION.graduation)}.</p>
        <ul class="achievement-list">${ACHIEVEMENTS.map((a) => `<li><strong>${escape(a.title)}</strong> — ${escape(a.note)}</li>`).join('')}</ul>
        <a href="/classic/about.html">More about my background →</a>
      </section>
      <section id="projects" aria-labelledby="projects-title">
        <p class="landing-eyebrow">SELECTED WORK</p><h2 id="projects-title">Web, mobile & AI projects</h2>
        <div class="project-grid">${Object.entries(PROJECTS).map(([id, project]) => `<article id="project-${escape(id)}" class="project-card">
          <h3>${escape(project.title)}</h3><p>${escape(project.blurb)}</p>
          <p class="project-tech">${project.tech.map(escape).join(' · ')}</p>
          <a href="${escape(project.github)}">View ${escape(project.title.split(' — ')[0])} source on GitHub →</a>
        </article>`).join('')}</div>
        <a href="/classic/projects.html">Project details and video demos →</a>
      </section>
      <section id="skills" aria-labelledby="skills-title">
        <p class="landing-eyebrow">TOOLKIT</p><h2 id="skills-title">Technical skills</h2>
        <dl class="skills-grid">${Object.entries(SKILLS).map(([category, skills]) => `<div><dt>${escape(category)}</dt><dd>${skills.map(escape).join(', ')}</dd></div>`).join('')}</dl>
        <a href="/classic/skills.html">Explore my full technical background →</a>
      </section>
      <section id="contact" aria-labelledby="contact-title">
        <p class="landing-eyebrow">GET IN TOUCH</p><h2 id="contact-title">Let's build something useful</h2>
        <p>Based in ${escape(PROFILE.location)}.</p>
        <div class="contact-links"><a href="mailto:${escape(PROFILE.email)}">${escape(PROFILE.email)}</a>
          <a href="${escape(PROFILE.socials.github)}">GitHub</a><a href="${escape(PROFILE.socials.linkedin)}">LinkedIn</a>
          <a href="${escape(PROFILE.cv)}">View my CV</a></div>
      </section>
      <footer>Portfolio Quest · ${escape(PROFILE.name)} · <a href="#portfolio-title">Back to top ↑</a></footer>
    </div>
  </main>`;
}

const classicPages = {
  'index.html': { title, description, canonical: `${SITE_URL}/` },
  'about.html': { title: `About ${PROFILE.name} | UTM Software Engineering`, description: `Learn about ${PROFILE.name}, a UTM software engineering student in Johor Bahru, Malaysia, including education, achievements and background.` },
  'projects.html': { title: `Web, Mobile & AI Projects | ${PROFILE.name}`, description: `Explore ${PROFILE.name}'s BizView, Solar Vision AI, SafeLah and SmartServe-KolejCare projects, with technology stacks, demos and source code.` },
  'skills.html': { title: `Technical Skills | ${PROFILE.name}`, description: `${PROFILE.name}'s technical skills in full-stack development, Flutter, React, Next.js, backend systems, databases and AI integration.` },
};

function enhanceClassic(html, name) {
  const page = classicPages[name];
  html = html.replace('<html>', '<html lang="en">')
    .replace(/, user-scalable=no/g, '')
    .replace(/\s*<title>[\s\S]*?<\/title>/, '')
    .replace(/\s*<meta name="description"[^>]*>/, '');
  const canonical = page?.canonical || `${SITE_URL}/classic/${name}`;
  const meta = page ? `<title>${escape(page.title)}</title>
    <meta name="description" content="${escape(page.description)}" />
    <link rel="canonical" href="${canonical}" />
    <meta property="og:title" content="${escape(page.title)}" />
    <meta property="og:description" content="${escape(page.description)}" />
    <meta property="og:url" content="${canonical}" />
    <meta property="og:type" content="website" />
    <meta property="og:image" content="${SITE_URL}${PROFILE.photo}" />` : '<title>Template reference</title><meta name="robots" content="noindex, follow" />';
  return html.replace('</head>', `${meta}\n</head>`)
    .replace(/(<\/html>)[\s\S]*$/, '$1\n')
    .replace(/<iframe\b[^>]*>/g, (tag, index) => `${tag.slice(0, -1)} loading="lazy" title="Project video demonstration ${index}">`);
}

function sitemap() {
  const paths = ['/', '/classic/about.html', '/classic/projects.html', '/classic/skills.html'];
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
        return html.replace('<!-- SEO_HEAD: generated from src/data/portfolio.js by Vite -->', head())
          .replace('<!-- PORTFOLIO_HTML: readable without JavaScript or WebGL -->', portfolio());
      },
    },
    closeBundle() {
      if (!building) return;
      writeFileSync(resolve(outDir, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`);
      writeFileSync(resolve(outDir, 'sitemap.xml'), sitemap());
      for (const name of [...Object.keys(classicPages), 'generic.html', 'elements.html']) {
        const path = resolve(outDir, 'classic', name);
        writeFileSync(path, enhanceClassic(readFileSync(path, 'utf8'), name));
      }
      // Preserve URLs from the original portfolio when switching Pages to dist/.
      for (const name of ['about.html', 'projects.html', 'skills.html']) {
        const target = `${SITE_URL}/classic/${name}`;
        writeFileSync(resolve(outDir, name), `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escape(classicPages[name].title)}</title><link rel="canonical" href="${target}"><meta http-equiv="refresh" content="0;url=${target}"></head><body><a href="${target}">Continue to ${escape(classicPages[name].title)}</a></body></html>\n`);
      }
    },
  };
}
