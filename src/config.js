// ============================================================
//  Where the website finds its server (API)
// ============================================================
//
//  • On your computer (localhost / 127.0.0.1 / your Wi-Fi IP like 192.168.x.x)
//      → uses your LOCAL server (cd server && npm run dev, port 4000)
//  • Anywhere else (Netlify, your own domain…)
//      → uses the LIVE server on Render below
//
//  Paste your Render address here (no slash at the end):
export const LIVE_API_URL = 'https://YOUR-RENDER-SERVICE.onrender.com';

//  Optional: set VITE_API_URL (in .env or on Netlify) to force a specific server.
// ============================================================

const host = typeof window !== 'undefined' ? window.location.hostname : 'localhost';

export const IS_LOCAL =
  ['localhost', '127.0.0.1', '::1', '[::1]', '0.0.0.0'].includes(host) ||
  host.endsWith('.local') ||
  /^10\./.test(host) ||
  /^192\.168\./.test(host) ||
  /^172\.(1[6-9]|2\d|3[01])\./.test(host);

const forced = (import.meta.env?.VITE_API_URL || '').trim();

// Local: '' means "same address as the website"; Vite then forwards /api to localhost:4000.
export const API_URL = (forced || (IS_LOCAL ? '' : LIVE_API_URL)).replace(/\/+$/, '');

if (typeof window !== 'undefined' && IS_LOCAL) {
  // eslint-disable-next-line no-console
  console.info(`[portfolio] Using ${API_URL || 'the local server (http://localhost:4000)'}`);
}
