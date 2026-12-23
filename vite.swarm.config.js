// Dev server for automated playtests: no hot reload, so parallel edits never refresh a running test.
import base from './vite.config.js';
// The homepage is a static file in public/, which the dev server only serves by its full name.
const home = { name: 'home', configureServer(s) { s.middlewares.use((req, res, next) => { if (/^\/(\?.*)?$/.test(req.url)) req.url = '/index.html'; next(); }); } };
export default { ...base, plugins: [home, ...(base.plugins || [])], server: { port: 5180, strictPort: true, hmr: false, watch: { ignored: ['**/art/**', '**/3dmodels/**', '**/dist*/**'] } } };
