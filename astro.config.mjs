// @ts-check
import { defineConfig } from 'astro/config';

// For GitHub Pages the workflow sets SITE (https://<user>.github.io) and
// BASE_PATH (/<repository>). Locally both fall back to the root.
export default defineConfig({
  site: process.env.SITE || undefined,
  base: process.env.BASE_PATH || '/',
  vite: {
    build: {
      // MapLibre alone is about 1 MB; that is expected
      chunkSizeWarningLimit: 1500,
    },
  },
});
