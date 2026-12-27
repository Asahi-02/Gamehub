import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  envDir: '../../',
  base: '/games/say-my-name/',
  server: {
    host: true,
    port: 5174,
  },
  build: {
    outDir: '../../dist/games/say-my-name',
    emptyOutDir: true,
  },
});
