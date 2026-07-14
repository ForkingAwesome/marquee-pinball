import { defineConfig } from 'vite';

// Standalone client dev server for physics/feel iteration — no Devvit involved.
// Run: npx vite --config vite.local.ts
export default defineConfig({
  root: 'src/client',
  publicDir: '../../public',
  server: {
    port: 5199,
    open: '/game.html',
  },
});
