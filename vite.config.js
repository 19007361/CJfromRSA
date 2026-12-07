import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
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
