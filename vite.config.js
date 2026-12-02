import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Link previews (WhatsApp etc.) need the full web address of the preview image.
// Netlify provides it as URL; you can also set SITE_URL yourself (e.g. for a custom domain).
function siteUrl() {
  const url = (process.env.SITE_URL || process.env.URL || 'http://localhost:5173').replace(/\/+$/, '');
  return {
    name: 'site-url',
    transformIndexHtml: (html) => html.replaceAll('__SITE_URL__', url),
  };
}

export default defineConfig({
  plugins: [react(), siteUrl()],
  publicDir: 'static',
  server: {
    port: 5173,
    open: true,
    // While developing, /api goes to the local server (cd server && npm run dev)
    proxy: { '/api': 'http://localhost:4000' },
  },
});
