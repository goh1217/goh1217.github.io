import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { portfolioSeo } from './tools/portfolio-seo.mjs';

// goh1217.github.io is a USER page served at the domain root, so base = '/'.
export default defineConfig({
  base: '/',
  plugins: [react(), portfolioSeo()],
  assetsInclude: ['**/*.glb', '**/*.hdr'],
  build: {
    target: 'esnext',
    chunkSizeWarningLimit: 2000,
    outDir: 'dist',
  },
});
