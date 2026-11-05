import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { portfolioSeo } from './tools/portfolio-seo.mjs';

// goh1217.github.io is a USER page served at the domain root, so base = '/'.
// The original HTML portfolio lives in public/ and is copied as-is to the site root;
// Vite only builds the 3D game at /play/.
export default defineConfig({
  base: '/',
  plugins: [react(), portfolioSeo()],
  assetsInclude: ['**/*.glb', '**/*.hdr'],
  build: {
    target: 'esnext',
    chunkSizeWarningLimit: 2000,
    outDir: 'dist',
    rollupOptions: { input: { play: 'play/index.html' } },
  },
});
