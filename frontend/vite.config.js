import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const backendPort = process.env.BACKEND_PORT || 4000;

export default defineConfig({
  plugins: [react()],
  // Built files are served by the backend at "/" for both the website and the
  // desktop app. Absolute asset paths are required: with './' a reload of a
  // nested route such as /sessions/123/live requested /sessions/123/assets/…
  base: '/',
  build: {
    // The Reports page bundles the Excel/Word/PDF writers; it is lazy-loaded.
    chunkSizeWarningLimit: 1300,
    // No source maps in production: the shipped code stays minified.
    sourcemap: false
  },
  // Production: strip console logging from the bundle. (`debugger` is kept on
  // purpose: security/protect.js uses it to detect open developer tools.)
  esbuild: process.env.NODE_ENV === 'production' || process.argv.includes('build')
    ? { pure: ['console.log', 'console.info', 'console.debug', 'console.trace'], legalComments: 'none' }
    : {},
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': {
        target: `http://localhost:${backendPort}`,
        changeOrigin: true
      }
    }
  }
});
