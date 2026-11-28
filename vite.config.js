import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // relative URLs so the same build works on a web host, as a PWA and inside Capacitor
  build: { chunkSizeWarningLimit: 900 },
});
