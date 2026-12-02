/*
 * The portfolio backend when the site is hosted on Netlify.
 * (On your own computer, server/api.js does the same job.)
 *
 * Storage (Netlify Blobs, store "caleb-portfolio"):
 *   content.json        site text, CV and list of works
 *   admin.json          admin password (hashed)
 *   secret              key used to sign login tokens
 *   backups/<time>      a copy of the content on every save (last 30)
 *   media/<file>        pictures uploaded from the admin page  ->  served at /media/<file>
 *
 * Pictures that came from the PDF are part of the site itself (dist/uploads).
 */
import crypto from 'node:crypto';
import { getStore } from '@netlify/blobs';
import seedContent from '../../data/content.json';

const DEFAULT_PASSWORD = 'caleb-admin';
const SESSION_HOURS = 12;
const MAX_UPLOAD_BYTES = 6 * 1024 * 1024; // Netlify Functions accept up to 6 MB per request
const IMAGE_TYPES = { '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif' };

const store = () => getStore({ name: 'caleb-portfolio', consistency: 'strong' });

/* ---------- helpers ---------- */
const json = (status, body, headers = {}) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers },
});

const hashPassword = (pw, salt = crypto.randomBytes(16).toString('hex')) =>
  ({ salt, hash: crypto.scryptSync(String(pw), salt, 64).toString('hex') });

async function loadAdmin(s) {
  const rec = await s.get('admin.json', { type: 'json' });
  if (rec) return rec;
  const fresh = { ...hashPassword(process.env.ADMIN_PASSWORD || DEFAULT_PASSWORD), mustChange: !process.env.ADMIN_PASSWORD };
  await s.setJSON('admin.json', fresh);
  return fresh;
}
async function checkPassword(s, pw) {
  const rec = await loadAdmin(s);
  const a = Buffer.from(hashPassword(pw, rec.salt).hash, 'hex');
  const b = Buffer.from(rec.hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function secret(s) {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  let key = await s.get('secret', { type: 'text' });
  if (!key) { key = crypto.randomBytes(32).toString('hex'); await s.set('secret', key); }
  return key;
}
const b64 = (str) => Buffer.from(str).toString('base64url');
async function makeToken(s) {
  const payload = b64(JSON.stringify({ exp: Date.now() + SESSION_HOURS * 3600e3 }));
  const sig = crypto.createHmac('sha256', await secret(s)).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}
async function isAdmin(req, s) {
  const cookie = req.headers.get('cookie') || '';
  const m = cookie.match(/(?:^|;\s*)caleb_admin=([^;]+)/);
  if (!m) return false;
  const [payload, sig] = decodeURIComponent(m[1]).split('.');
  if (!payload || !sig) return false;
  const good = crypto.createHmac('sha256', await secret(s)).update(payload).digest('base64url');
  if (good.length !== sig.length || !crypto.timingSafeEqual(Buffer.from(good), Buffer.from(sig))) return false;
  try { return JSON.parse(Buffer.from(payload, 'base64url').toString()).exp > Date.now(); } catch { return false; }
}
const cookieHeader = (token, req, maxAge) => {
  const secure = new URL(req.url).protocol === 'https:' ? '; Secure' : '';
  return `caleb_admin=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${secure}`;
};

async function readJson(req) {
  if (!(req.headers.get('content-type') || '').includes('application/json')) throw Object.assign(new Error('Expected JSON'), { status: 415 });
  try { return await req.json(); } catch { throw Object.assign(new Error('Invalid JSON'), { status: 400 }); }
}
const readContent = async (s) => (await s.get('content.json', { type: 'json' })) || structuredClone(seedContent);

async function writeContent(s, content) {
  const current = (await s.get('content.json', { type: 'json' })) || seedContent;
  if (current) {
    await s.setJSON(`backups/${new Date().toISOString().replace(/[:.]/g, '-')}`, current);
    const { blobs } = await s.list({ prefix: 'backups/' });
    const keys = blobs.map((b) => b.key).sort();
    for (const k of keys.slice(0, Math.max(0, keys.length - 30))) await s.delete(k);
  }
  await s.setJSON('content.json', content);
}
const validate = (c) => {
  if (!c || typeof c !== 'object' || !c.profile || !c.cv || !Array.isArray(c.sections)) return 'Content is incomplete';
  if (c.sections.some((x) => !x || typeof x.title !== 'string' || !Array.isArray(x.items))) return 'Each section needs a title and items';
  return null;
};
const detectImage = (b) => {
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return '.jpg';
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return '.png';
  if (b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP') return '.webp';
  if (b.subarray(0, 3).toString() === 'GIF') return '.gif';
  return null;
};
const slugify = (x) => String(x || 'image').toLowerCase().replace(/\.[a-z0-9]+$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'image';

/* ---------- request handler ---------- */
export default async (req) => {
  const url = new URL(req.url);
  const route = `${req.method} ${url.pathname.replace(/\/+$/, '')}`;
  const s = store();

  try {
    // Uploaded pictures
    if (req.method === 'GET' && url.pathname.startsWith('/media/')) {
      const name = decodeURIComponent(url.pathname.slice(7)).replace(/[/\\]/g, '');
      const found = await s.getWithMetadata(`media/${name}`, { type: 'arrayBuffer' });
      if (!found) return new Response('Not found', { status: 404 });
      return new Response(found.data, {
        headers: { 'Content-Type': found.metadata?.type || 'application/octet-stream', 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' },
      });
    }

    if (route === 'GET /api/content') {
      const c = await readContent(s);
      if (!(await isAdmin(req, s))) c.sections = c.sections.filter((x) => x.visible !== false);
      return json(200, c);
    }
    if (route === 'POST /api/login') {
      const { password } = await readJson(req);
      if (!password || !(await checkPassword(s, password))) {
        await new Promise((r) => setTimeout(r, 800)); // slow down guessing
        return json(401, { error: 'Wrong password' });
      }
      const admin = await loadAdmin(s);
      return json(200, { ok: true, mustChange: !!admin.mustChange }, { 'Set-Cookie': cookieHeader(await makeToken(s), req, SESSION_HOURS * 3600) });
    }
    if (route === 'POST /api/logout') return json(200, { ok: true }, { 'Set-Cookie': cookieHeader('', req, 0) });
    if (route === 'GET /api/me') {
      const admin = await isAdmin(req, s);
      return json(200, { admin, mustChange: admin && !!(await loadAdmin(s)).mustChange });
    }

    if (!(await isAdmin(req, s))) return json(401, { error: 'Please log in' });

    if (route === 'PUT /api/content') {
      const c = await readJson(req);
      const problem = validate(c);
      if (problem) return json(400, { error: problem });
      await writeContent(s, c);
      return json(200, { ok: true });
    }
    if (route === 'POST /api/upload') {
      const buf = Buffer.from(await req.arrayBuffer());
      if (buf.length > MAX_UPLOAD_BYTES) return json(413, { error: 'Image too large (max 6 MB)' });
      const ext = detectImage(buf);
      if (!ext) return json(400, { error: 'Only JPG, PNG, WEBP or GIF images can be uploaded' });
      const name = `${slugify(url.searchParams.get('name'))}-${crypto.randomBytes(3).toString('hex')}${ext}`;
      await s.set(`media/${name}`, buf, { metadata: { type: IMAGE_TYPES[ext], uploaded: Date.now() } });
      return json(200, { ok: true, url: `/media/${name}` });
    }
    if (route === 'GET /api/uploads') {
      const { blobs } = await s.list({ prefix: 'media/' });
      const uploaded = blobs.map((b, i) => ({ url: `/media/${b.key.slice(6)}`, name: b.key.slice(6), modified: Date.now() - i, deletable: true }));
      let builtIn = [];
      try {
        const res = await fetch(new URL('/uploads/manifest.json', url));
        if (res.ok) builtIn = (await res.json()).map((f) => ({ url: `/uploads/${f}`, name: f, modified: 0, deletable: false }));
      } catch { /* ignore */ }
      return json(200, [...uploaded.reverse(), ...builtIn]);
    }
    if (req.method === 'DELETE' && url.pathname.startsWith('/api/uploads/')) {
      const name = decodeURIComponent(url.pathname.slice(13)).replace(/[/\\]/g, '');
      if (JSON.stringify(await readContent(s)).includes(name)) return json(409, { error: 'This image is still used on the website. Remove it from the site first.' });
      const exists = await s.getMetadata(`media/${name}`);
      if (!exists) return json(400, { error: 'Pictures that came with the site can’t be deleted here.' });
      await s.delete(`media/${name}`);
      return json(200, { ok: true });
    }
    if (route === 'POST /api/password') {
      const { current, next } = await readJson(req);
      if (!(await checkPassword(s, current || ''))) return json(400, { error: 'Current password is wrong' });
      if (!next || String(next).length < 8) return json(400, { error: 'New password must be at least 8 characters' });
      await s.setJSON('admin.json', { ...hashPassword(next), mustChange: false });
      return json(200, { ok: true });
    }
    if (route === 'GET /api/backups') {
      const { blobs } = await s.list({ prefix: 'backups/' });
      return json(200, blobs.map((b) => `content-${b.key.slice(8)}.json`).sort().reverse());
    }
    if (route === 'POST /api/restore') {
      const { file } = await readJson(req);
      const key = `backups/${String(file || '').replace(/^content-/, '').replace(/\.json$/, '')}`;
      const data = await s.get(key, { type: 'json' });
      if (!data) return json(404, { error: 'Backup not found' });
      await writeContent(s, data);
      return json(200, { ok: true });
    }
    return json(404, { error: 'Unknown request' });
  } catch (err) {
    if (!err.status) console.error(err);
    return json(err.status || 500, { error: err.status ? err.message : 'Something went wrong' });
  }
};

export const config = { path: ['/api/*', '/media/*'] };
