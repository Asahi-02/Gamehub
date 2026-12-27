import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  envDir: '../../',
  base: '/games/monopoly/',
  server: {
    host: true,
    port: 5175,
  },
  build: {
    outDir: '../../dist/games/monopoly',
    emptyOutDir: true,
  },
});
