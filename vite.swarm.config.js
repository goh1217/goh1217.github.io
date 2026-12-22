// Dev server for automated playtests: no hot reload, so parallel edits never refresh a running test.
import base from './vite.config.js';
export default { ...base, server: { port: 5180, strictPort: true, hmr: false, watch: { ignored: ['**/art/**', '**/3dmodels/**', '**/dist*/**'] } } };
