import { resolve } from 'path';
import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        app: resolve(import.meta.dirname, 'frontend/index.html'),
        classic: resolve(import.meta.dirname, 'frontend/classic.html'),
        manual: resolve(import.meta.dirname, 'frontend/manual.html')
      }
    }
  }
});
