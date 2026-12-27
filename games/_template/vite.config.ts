import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  envDir: '../../',
  base: '/games/_template/',
  server: { host: true, port: 5176 },
  build: {
    outDir: '../../dist/games/_template',
    emptyOutDir: true,
  },
});
