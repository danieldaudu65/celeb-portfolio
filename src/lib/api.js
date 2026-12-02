// Talks to the portfolio server. Which server is used is decided in src/config.js
// (local server on your computer, Render when the site is live).
import { API_URL } from '../config.js';

export { API_URL };
const TOKEN_KEY = 'caleb_admin_token';

const getToken = () => { try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; } };
const setToken = (t) => { try { if (t) localStorage.setItem(TOKEN_KEY, t); else localStorage.removeItem(TOKEN_KEY); } catch { /* ignore */ } };

export class ApiError extends Error {
  constructor(message, status) { super(message); this.status = status; }
}

export async function api(method, url, body, rawFile) {
  const opts = { method, headers: {} };
  const token = getToken();
  if (token) opts.headers.Authorization = `Bearer ${token}`;
  if (rawFile) {
    opts.body = rawFile;
    opts.headers['Content-Type'] = 'application/octet-stream';
  } else if (body !== undefined) {
    opts.body = JSON.stringify(body);
    opts.headers['Content-Type'] = 'application/json';
  }
  let res;
  try { res = await fetch(API_URL + url, opts); } catch { throw new ApiError('Cannot reach the server. Check your internet or try again in a minute.', 0); }
  let data = {};
  try { data = await res.json(); } catch { /* no body */ }
  if (url === '/api/login' && res.ok && data.token) setToken(data.token);
  if (url === '/api/logout') setToken('');
  if (res.status === 401 && url !== '/api/login') setToken('');
  if (!res.ok) throw new ApiError(data.error || 'Request failed', res.status);
  return data;
}

export const getContent = () => api('GET', '/api/content');

const MAX_SEND = 8 * 1024 * 1024; // Cloudinary free plan accepts up to 10 MB per image
const MAX_SIDE = 2400;

/** Shrinks big photos in the browser before uploading (keeps transparency by using WebP). */
async function shrink(file) {
  if (file.type === 'image/gif') return file;
  let bitmap;
  try { bitmap = await createImageBitmap(file); } catch { return file; }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  if (scale === 1 && file.size <= MAX_SEND) { bitmap.close?.(); return file; }
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  for (const q of [0.9, 0.8, 0.7, 0.6]) {
    const blob = await new Promise((res) => canvas.toBlob(res, 'image/webp', q));
    if (blob && blob.size <= MAX_SEND) return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.webp', { type: 'image/webp' });
  }
  return file;
}

export async function uploadImage(file) {
  if (!file.type.startsWith('image/')) throw new ApiError(`${file.name} is not an image`);
  if (file.size > 40 * 1024 * 1024) throw new ApiError(`${file.name} is bigger than 40 MB`);
  const ready = await shrink(file);
  if (ready.size > 10 * 1024 * 1024) throw new ApiError(`${file.name} is too large even after shrinking`);
  const r = await api('POST', `/api/upload?name=${encodeURIComponent(ready.name)}`, undefined, ready);
  return r.url;
}
