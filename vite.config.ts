import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  define: { STAMP: JSON.stringify(Date.now().toString(36)) },
  build: { outDir: 'docs', emptyOutDir: true, chunkSizeWarningLimit: 1200 },
});
