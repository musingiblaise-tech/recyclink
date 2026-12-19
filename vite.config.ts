import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 12000,
    host: '0.0.0.0',
    allowedHosts: true,
    watch: {
      // The API writes SQLite WAL files on every view; watching them makes Vite
      // reload the page in a loop. Server code is not part of the client bundle.
      ignored: ['**/server/**', '**/*.log', '**/dist/**'],
    },
    proxy: {
      '/api': { target: 'http://localhost:12001', changeOrigin: true },
      '/uploads': { target: 'http://localhost:12001', changeOrigin: true },
    },
  },
  build: { outDir: 'dist', sourcemap: false },
});
