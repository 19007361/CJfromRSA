import { existsSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Serve static pages in public/ (like /games/smart-ass) locally the way Firebase
// Hosting does. Without this, Vite answers with the home page instead.
const staticPages = () => {
  const use = (server) => {
    server.middlewares.use((req, _res, next) => {
      const path = req.url.split(/[?#]/)[0].replace(/\/$/, '');
      if (/^(\/[\w-]+)+$/.test(path) && existsSync(`public${path}/index.html`)) req.url = `${path}/index.html`;
      next();
    });
  };
  return { name: 'static-pages', configureServer: use, configurePreviewServer: use };
};

export default defineConfig({
  plugins: [react(), staticPages()],
  server: {
    // In dev, send the contact form to the local Functions emulator
    // (`firebase emulators:start`). In production Hosting rewrites it.
    proxy: {
      '/api/contact': {
        target: 'http://127.0.0.1:5001',
        rewrite: () => '/cjfromrsa/us-central1/contact',
      },
    },
  },
});
