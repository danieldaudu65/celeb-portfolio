import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Link previews (WhatsApp etc.) need the full web address of the preview image.
// Netlify provides it as URL, Vercel as VERCEL_PROJECT_PRODUCTION_URL; or set SITE_URL yourself (e.g. a custom domain).
function siteUrl() {
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '';
  const url = (process.env.SITE_URL || process.env.URL || vercel || 'http://localhost:5173').replace(/\/+$/, '');
  return {
    name: 'site-url',
    transformIndexHtml: (html) => html.replaceAll('__SITE_URL__', url),
  };
}

// Copies the original pictures (uploads/) into the built site, so links like /uploads/book-1.jpg
// also work on Vercel/Netlify — not only on your computer. New pictures from the admin page go to Cloudinary.
function copyUploads() {
  return {
    name: 'copy-uploads',
    apply: 'build',
    closeBundle() {
      const src = path.resolve('uploads');
      const out = path.resolve('dist/uploads');
      if (!fs.existsSync(src)) return;
      fs.mkdirSync(out, { recursive: true });
      for (const f of fs.readdirSync(src)) {
        if (/\.(jpe?g|png|webp|gif)$/i.test(f)) fs.copyFileSync(path.join(src, f), path.join(out, f));
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), siteUrl(), copyUploads()],
  publicDir: 'static',
  server: {
    port: 5173,
    open: true,
    // While developing, /api goes to the local server (cd server && npm run dev)
    proxy: { '/api': 'http://localhost:4000' },
  },
});
