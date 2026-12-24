import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    // Превью открывается с произвольного хоста вида https://<port>-<id>.e2b.app
    allowedHosts: true,
    cors: true,
    // синхронизированная нативная сборка не должна триггерить HMR
    watch: { ignored: ['**/android/**', '**/dist/**', '**/ios/**'] },
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
    allowedHosts: true,
  },
  build: {
    target: 'es2020',
    outDir: 'dist',
  },
});
