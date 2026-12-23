import { defineConfig } from 'vite';

export default defineConfig({
  base: process.env.PAGES_BASE || './',
  define: { __BUILD__: JSON.stringify((process.env.GITHUB_SHA || 'lokal').slice(0, 7)) },
  build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
});
