# Portfolio SEO setup

The changes are prepared locally. Publishing, ownership verification and live indexing checks still need to happen. A perfect Lighthouse SEO score does not guarantee first-page rankings; indexing and ranking are separate from audit scores.

## What the code now does

- Generates the homepage's visible profile, projects, skills and contact information into the initial HTML using `src/data/portfolio.js`. Visitors and crawlers can read it without JavaScript or WebGL.
- Keeps the Hollowbrook game available through “Enter the courtyard”, loading React, Three.js and models only after that choice. “Read portfolio” returns to the readable page.
- Adds a descriptive title, description, canonical URL, Open Graph/Twitter sharing metadata and Person/ProfilePage JSON-LD.
- Generates `robots.txt` and `sitemap.xml` in `dist/` on each production build.
- Adds unique metadata to the classic About, Projects and Skills pages. The classic homepage points to the main homepage as its canonical; template demo pages use `noindex`.
- Preserves original `/about.html`, `/projects.html` and `/skills.html` URLs with redirects to their classic equivalents.
- Allows browser zoom and adds semantic headings, navigation and a skip link.

## Steps that need you

1. **Confirm your public profile and target searches.** Review `src/data/portfolio.js`, especially education dates, CGPA, awards and project descriptions. The initial focus is your name plus full-stack development, software engineering and AI projects in Malaysia. Decide whether you want to target internships, full-time roles or freelance clients; use accurate case studies tailored to that audience.

2. **Publish the changes to GitHub Pages.** Review and commit the intended project files, then push to `main`. This checkout already contained substantial uncommitted game work before the SEO changes, so review what you include. In your repository's Settings → Pages, choose GitHub Actions as the build source. The existing `.github/workflows/deploy.yml` runs the build and uploads `dist/`. Wait for the deployment workflow to succeed. Check these public URLs:
   - `https://goh1217.github.io/`
   - `https://goh1217.github.io/robots.txt`
   - `https://goh1217.github.io/sitemap.xml`
   - `https://goh1217.github.io/classic/projects.html`

3. **Verify ownership in [Google Search Console](https://search.google.com/search-console/).** Add a URL-prefix property for `https://goh1217.github.io/`. Use HTML file verification: download Google's verification file, place it unchanged in `public/`, then build and publish again before clicking Verify. Keep this file after verification. Alternatively, insert Google's supplied HTML verification meta tag into the `<head>` in `index.html` and publish it. Do not invent a verification code. A custom domain is optional, not required.

4. **Submit the sitemap and request indexing.** In Search Console → Sitemaps, submit `https://goh1217.github.io/sitemap.xml`. Use URL Inspection → Test live URL for the homepage, inspect the rendered content, then Request indexing if available. Repeat for the classic About, Projects and Skills URLs if needed. Submission requests discovery; it does not guarantee indexing or ranking.

5. **Measure the published version.** Run the public URL in [PageSpeed Insights](https://pagespeed.web.dev/) on mobile and desktop. Check Lighthouse SEO, accessibility and performance separately. Check both the readable homepage and the game on a phone. There is no measured Lighthouse score in this local delivery. If there is insufficient field data for Core Web Vitals, use the lab results while real traffic accumulates. Validate the JSON-LD with [Schema Markup Validator](https://validator.schema.org/); valid Person/ProfilePage data does not promise a special Google search result.

6. **Strengthen the content and discovery.** Link the portfolio from your GitHub profile, LinkedIn and CV. Expand your best projects with your own contribution, architecture, screenshots and real outcomes; only include metrics you can substantiate. Ask project collaborators or relevant communities to link to useful project work when appropriate.

7. **Review results over time.** Check Search Console's indexing and performance reports after deployment and periodically afterward. Watch clicks, impressions, queries and indexing issues. Google says changes may take hours to several months to be reflected; evaluate trends rather than a single position check.

## Local checks

```powershell
npm run build
npm run verify:seo
npm run preview
```

Open the printed local preview URL. Confirm that project text is present in View Source and readable with JavaScript disabled, all section links work, “Enter the courtyard” starts the game, and “Read portfolio” returns to the page. Also inspect at a narrow mobile width and 200% zoom.

`tools/portfolio-seo.mjs` owns the generated metadata, sitemap and production classic-page metadata. If you adopt a custom domain later, update `SITE_URL` there, configure the domain in GitHub Pages, and submit the new property/sitemap in Search Console. Edit source files rather than generated `dist/` files.

## References

- [Google SEO Starter Guide](https://developers.google.com/search/docs/fundamentals/seo-starter-guide)
- [JavaScript SEO basics](https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics)
- [Get started with Search Console](https://developers.google.com/search/docs/monitor-debug/search-console-start)
- [Build and submit a sitemap](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap)
