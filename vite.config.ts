/// <reference types="vitest/config" />
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  server: {
    host: true,
    allowedHosts: true,
    strictPort: false,
    proxy: {
      // Vercel does this in production (see vercel.json).
      '/api/public-site': {
        target: loadEnv(mode, process.cwd()).VITE_SUPABASE_URL || 'http://127.0.0.1:54321',
        changeOrigin: true,
        rewrite: (path) => path.replace('/api/public-site', '/functions/v1/public-site'),
      },
      '/auth/v1': { target: 'http://127.0.0.1:54321', changeOrigin: true },
      '/rest/v1': { target: 'http://127.0.0.1:54321', changeOrigin: true },
      '/functions/v1': { target: 'http://127.0.0.1:54321', changeOrigin: true },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    css: false,
    testTimeout: 60000,
  },
}));
