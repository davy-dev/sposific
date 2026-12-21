import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    // Three.js pèse à lui seul environ 550 ko : on relève le seuil d'alerte.
    chunkSizeWarningLimit: 800,
  },
});
