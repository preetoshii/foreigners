import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  root: path.resolve(__dirname),
  base: './',
  publicDir: path.resolve(__dirname, '..'),  // Serve project root as public
  build: {
    outDir: 'dist',
  },
  server: {
    port: 4242,  // Uncommon port to avoid conflicts
    fs: {
      // Allow serving files from project root
      allow: ['..'],
      strict: false,
    },
  },
});

