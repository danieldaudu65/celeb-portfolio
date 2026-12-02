// Minimal Cloudinary client using its REST API (no SDK needed).
import crypto from 'node:crypto';
import { env } from './env.js';

const base = () => `https://api.cloudinary.com/v1_1/${env.cloudName}`;

function sign(params) {
  const toSign = Object.keys(params).sort()
    .filter((k) => params[k] !== undefined && params[k] !== '')
    .map((k) => `${k}=${params[k]}`).join('&');
  return crypto.createHash('sha1').update(toSign + env.cloudSecret).digest('hex');
}

/** Adds automatic format + quality so pictures load fast (WebP/AVIF where supported). */
export const optimized = (url) => String(url).replace('/image/upload/', '/image/upload/f_auto,q_auto/');

const authHeader = () => `Basic ${Buffer.from(`${env.cloudKey}:${env.cloudSecret}`).toString('base64')}`;

/** Explains network errors ("fetch failed") in plain words. */
export function why(err) {
  const c = err?.cause;
  const code = c?.code || c?.errno || '';
  if (/ENOTFOUND|EAI_AGAIN/.test(code)) return `cannot find api.cloudinary.com (${code}) — check your internet / DNS`;
  if (/ETIMEDOUT|UND_ERR_CONNECT_TIMEOUT|UND_ERR_HEADERS_TIMEOUT/.test(code)) return `connection timed out (${code}) — slow or blocked internet`;
  if (/ECONNRESET|UND_ERR_SOCKET|EPIPE/.test(code)) return `connection dropped (${code}) — unstable internet`;
  return code ? `${err.message} (${code})` : err.message;
}

/** Checks the cloud name, API key and API secret before doing any work. */
export async function ping() {
  let res;
  try {
    res = await fetch(`${base()}/ping`, { headers: { Authorization: authHeader() } });
  } catch (e) {
    throw new Error(`Cannot reach Cloudinary: ${why(e)}`);
  }
  if (res.ok) return true;
  const data = await res.json().catch(() => ({}));
  const msg = data.error?.message || `HTTP ${res.status}`;
  if (res.status === 401) throw new Error(`Cloudinary rejected your API key/secret (${msg}).`);
  if (res.status === 404) throw new Error(`Cloud name "${env.cloudName}" was not found. Check CLOUDINARY_CLOUD_NAME.`);
  throw new Error(`Cloudinary error: ${msg}`);
}

/** Upload a Buffer. Returns { url, publicId }. */
export async function uploadImage(buffer, { publicId, overwrite = false, mime = 'image/jpeg' } = {}) {
  const params = { folder: env.cloudFolder, timestamp: Math.floor(Date.now() / 1000) };
  if (publicId) { params.public_id = publicId; params.overwrite = String(overwrite); }
  const form = new FormData();
  for (const [k, v] of Object.entries(params)) form.append(k, String(v));
  form.append('api_key', env.cloudKey);
  form.append('signature', sign(params));
  form.append('file', new Blob([buffer], { type: mime }), publicId || 'upload');
  const res = await fetch(`${base()}/image/upload`, { method: 'POST', body: form });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Cloudinary upload failed: ${data.error?.message || res.status}`);
  return { url: optimized(data.secure_url), publicId: data.public_id };
}

/** List pictures in our folder. */
export async function listImages() {
  const out = [];
  let cursor;
  do {
    const q = new URLSearchParams({ type: 'upload', prefix: `${env.cloudFolder}/`, max_results: '500' });
    if (cursor) q.set('next_cursor', cursor);
    const res = await fetch(`${base()}/resources/image?${q}`, { headers: { Authorization: authHeader() } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`Cloudinary list failed: ${data.error?.message || res.status}`);
    for (const r of data.resources || []) {
      out.push({ url: optimized(r.secure_url), name: r.public_id.split('/').pop(), publicId: r.public_id, modified: Date.parse(r.created_at) || 0 });
    }
    cursor = data.next_cursor;
  } while (cursor);
  return out.sort((a, b) => b.modified - a.modified);
}

export async function deleteImage(publicId) {
  const params = { public_id: publicId, timestamp: Math.floor(Date.now() / 1000) };
  const form = new FormData();
  for (const [k, v] of Object.entries(params)) form.append(k, String(v));
  form.append('api_key', env.cloudKey);
  form.append('signature', sign(params));
  const res = await fetch(`${base()}/image/destroy`, { method: 'POST', body: form });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || (data.result && data.result !== 'ok')) throw new Error(`Cloudinary delete failed: ${data.error?.message || data.result || res.status}`);
}
