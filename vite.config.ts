import { defineConfig } from 'vite';

// Static build: deployable to Cloudflare Pages / any static host.
export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 900,
  },
  worker: { format: 'es' },
});
