import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const apiOrigin = process.env.VITE_API_ORIGIN ?? 'http://localhost:3000';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: { 'import.meta.env.VITE_BUILT_AT': JSON.stringify(new Date().toISOString()) },
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': {
        target: apiOrigin,
        changeOrigin: false,
      },
      '/rehearsal/api': {
        target: apiOrigin,
        changeOrigin: false,
      },
      '/health': {
        target: apiOrigin,
        changeOrigin: false,
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'vendor-react', test: /node_modules\/(react|react-dom|scheduler)\// },
            { name: 'vendor-router', test: /node_modules\/react-router/ },
            { name: 'vendor-query', test: /node_modules\/@tanstack\// },
            { name: 'vendor-ui', test: /node_modules\/(@base-ui|lucide-react|tailwind-merge)\// },
            { name: 'vendor-i18n', test: /node_modules\/(i18next|react-i18next)\// },
            // With our settings for it, because those have to run before the first schema
            { name: 'vendor-zod', test: /node_modules\/zod\/|src\/lib\/zod\.ts$/ },
          ],
        },
      },
    },
  },
});
