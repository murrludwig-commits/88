import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/** Separate build of the standalone Face ID demo page (dist-faceid/). */
export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: './',
  publicDir: false,
  build: { outDir: 'dist-faceid', emptyOutDir: true, rollupOptions: { input: 'faceid-demo.html' } },
});
