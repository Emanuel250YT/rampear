import { defineConfig } from 'astro/config';
import node from '@astrojs/node';

// The landing (src/pages/index.astro) is prerendered; every app, admin and API route renders on
// the server through the Node adapter.
export default defineConfig({
  site: process.env.APP_URL || 'https://rampear.example',
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  server: { port: 4330 },
  build: { inlineStylesheets: 'never' },
});
