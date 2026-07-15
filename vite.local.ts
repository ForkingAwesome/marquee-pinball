import { defineConfig } from 'vite';

export default defineConfig({
  root: 'src/client',
  publicDir: '../../public',
  server: {
    port: 5199,
    open: '/game.html',
  },
});
