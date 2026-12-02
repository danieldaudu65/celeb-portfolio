/*
 * Caleb Ozovehe portfolio — API server (deploy this folder to Render).
 *   Content + admin password  -> MongoDB
 *   Pictures                  -> Cloudinary
 */
import http from 'node:http';
import crypto from 'node:crypto';
import { env, requireEnv } from './env.js';
import * as store from './db.js';
import * as cloud from './cloudinary.js';

requireEnv();

const DEFAULT_PASSWORD = 'caleb-admin';
const SESSION_HOURS = 12;
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // Cloudinary free plan: 10 MB per image
const attempts = new Map();

/* ---------- auth ---------- */
const hashPassword = (pw, salt = crypto.randomBytes(16).toString('hex')) =>
  ({ salt, hash: crypto.scryptSync(String(pw), salt, 64).toString('hex') });

async function loadAdmin() {
  const rec = await store.getDoc('admin');
  if (rec?.hash) return rec;
  const fresh = { ...hashPassword(env.adminPassword || DEFAULT_PASSWORD), mustChange: !env.adminPassword };
  await store.setDoc('admin', fresh);
  return fresh;
}
async function checkPassword(pw) {
  const rec = await loadAdmin();
  const a = Buffer.from(hashPassword(pw, rec.salt).hash, 'hex');
  const b = Buffer.from(rec.hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
let secretCache = env.sessionSecret;
async function secret() {
  if (secretCache) return secretCache;
  const doc = await store.getDoc('secret');
  if (doc?.value) return (secretCache = doc.value);
  secretCache = crypto.randomBytes(32).toString('hex');
  await store.setDoc('secret', { value: secretCache });
  return secretCache;
}
async function makeToken() {
  const payload = Buffer.from(JSON.stringify({ exp: Date.now() + SESSION_HOURS * 3600e3 })).toString('base64url');
  return `${payload}.${crypto.createHmac('sha256', await secret()).update(payload).digest('base64url')}`;
}
async function isAdmin(req) {
  const header = req.headers.authorization || '';
  let token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) token = decodeURIComponent((req.headers.cookie || '').match(/(?:^|;\s*)caleb_admin=([^;]+)/)?.[1] || '');
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return false;
  const good = crypto.createHmac('sha256', await secret()).update(payload).digest('base64url');
  if (good.length !== sig.length || !crypto.timingSafeEqual(Buffer.from(good), Buffer.from(sig))) return false;
  try { return JSON.parse(Buffer.from(payload, 'base64url').toString()).exp > Date.now(); } catch { return false; }
}

/* ---------- http helpers ---------- */
function cors(req, res) {
  const origin = (req.headers.origin || '').replace(/\/+$/, '');
  const allowed = env.clientOrigins.includes(origin) || env.clientOrigins.includes('*')
    || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin); // your computer is always allowed
  if (origin && allowed) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Max-Age', '86400');
  }
}
const send = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(JSON.stringify(body));
};
const fail = (status, message) => Object.assign(new Error(message), { status });
const readBody = (req, limit) => new Promise((resolve, reject) => {
  const chunks = []; let size = 0;
  req.on('data', (c) => { size += c.length; if (size > limit) { reject(fail(413, 'File too large')); req.destroy(); } else chunks.push(c); });
  req.on('end', () => resolve(Buffer.concat(chunks)));
  req.on('error', reject);
});
async function readJson(req) {
  if (!String(req.headers['content-type'] || '').includes('application/json')) throw fail(415, 'Expected JSON');
  try { return JSON.parse((await readBody(req, 2 * 1024 * 1024)).toString('utf8') || '{}'); } catch (e) { throw e.status ? e : fail(400, 'Invalid JSON'); }
}
const validate = (c) => {
  if (!c || typeof c !== 'object' || !c.profile || !c.cv || !Array.isArray(c.sections)) return 'Content is incomplete';
  if (c.sections.some((s) => !s || typeof s.title !== 'string' || !Array.isArray(s.items))) return 'Each section needs a title and items';
  return null;
};
const detectImage = (b) => {
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP') return 'image/webp';
  if (b.subarray(0, 3).toString() === 'GIF') return 'image/gif';
  return null;
};
const slugify = (s) => String(s || 'image').toLowerCase().replace(/\.[a-z0-9]+$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'image';

/* ---------- routes ---------- */
async function route(req, res, url) {
  const r = `${req.method} ${url.pathname.replace(/\/+$/, '')}`;
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();

  if (r === 'GET /api/health' || r === 'GET ') return send(res, 200, { ok: true });

  if (r === 'GET /api/content') {
    const c = await store.getContent();
    if (!c) return send(res, 503, { error: 'No content yet. Run "npm run seed" once to load the portfolio into the database.' });
    if (!(await isAdmin(req))) c.sections = c.sections.filter((s) => s.visible !== false);
    return send(res, 200, c);
  }
  if (r === 'POST /api/login') {
    const a = attempts.get(ip);
    if (a && a.until > Date.now()) return send(res, 429, { error: 'Too many attempts. Wait a minute and try again.' });
    const { password } = await readJson(req);
    if (!password || !(await checkPassword(password))) {
      const count = (a?.count || 0) + 1;
      attempts.set(ip, { count: count >= 5 ? 0 : count, until: count >= 5 ? Date.now() + 60000 : 0 });
      return send(res, 401, { error: 'Wrong password' });
    }
    attempts.delete(ip);
    return send(res, 200, { ok: true, token: await makeToken(), mustChange: !!(await loadAdmin()).mustChange });
  }
  if (r === 'POST /api/logout') return send(res, 200, { ok: true });
  if (r === 'GET /api/me') {
    const admin = await isAdmin(req);
    return send(res, 200, { admin, mustChange: admin && !!(await loadAdmin()).mustChange });
  }

  if (!(await isAdmin(req))) return send(res, 401, { error: 'Please log in' });

  if (r === 'PUT /api/content') {
    const c = await readJson(req);
    const problem = validate(c);
    if (problem) return send(res, 400, { error: problem });
    await store.saveContent(c);
    return send(res, 200, { ok: true });
  }
  if (r === 'POST /api/upload') {
    const buf = await readBody(req, MAX_UPLOAD_BYTES);
    const mime = detectImage(buf);
    if (!mime) return send(res, 400, { error: 'Only JPG, PNG, WEBP or GIF images can be uploaded' });
    const publicId = `${slugify(url.searchParams.get('name'))}-${crypto.randomBytes(3).toString('hex')}`;
    const up = await cloud.uploadImage(buf, { publicId, mime });
    return send(res, 200, { ok: true, url: up.url });
  }
  if (r === 'GET /api/uploads') {
    const files = await cloud.listImages();
    return send(res, 200, files.map((f) => ({ ...f, deletable: true })));
  }
  if (req.method === 'DELETE' && url.pathname.startsWith('/api/uploads/')) {
    const name = decodeURIComponent(url.pathname.slice('/api/uploads/'.length));
    const content = JSON.stringify(await store.getContent());
    if (content.includes(`/${name}.`) || content.includes(`/${name}"`)) return send(res, 409, { error: 'This image is still used on the website. Remove it from the site first.' });
    await cloud.deleteImage(`${env.cloudFolder}/${name}`);
    return send(res, 200, { ok: true });
  }
  if (r === 'POST /api/password') {
    const { current, next } = await readJson(req);
    if (!(await checkPassword(current || ''))) return send(res, 400, { error: 'Current password is wrong' });
    if (!next || String(next).length < 8) return send(res, 400, { error: 'New password must be at least 8 characters' });
    await store.setDoc('admin', { ...hashPassword(next), mustChange: false });
    return send(res, 200, { ok: true });
  }
  if (r === 'GET /api/backups') {
    const list = await store.listBackups();
    return send(res, 200, list.map((b) => ({ id: b.id, label: new Date(b.createdAt).toLocaleString('en-GB', { timeZone: 'Africa/Lagos' }) })));
  }
  if (r === 'POST /api/restore') {
    const { file } = await readJson(req);
    const data = await store.getBackup(file);
    if (!data) return send(res, 404, { error: 'Backup not found' });
    await store.saveContent(data);
    return send(res, 200, { ok: true });
  }
  return send(res, 404, { error: 'Unknown request' });
}

export function createServer() {
  return http.createServer(async (req, res) => {
    cors(req, res);
    if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
    const url = new URL(req.url, 'http://localhost');
    try { await route(req, res, url); } catch (err) {
      if (!err.status) console.error(err);
      if (!res.headersSent) send(res, err.status || 500, { error: err.status ? err.message : 'Something went wrong' });
    }
  });
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())) {
  await store.connect();
  createServer().listen(env.port, () => {
    console.log(`\n  Portfolio API running on port ${env.port}`);
    console.log(`  Allowed websites: ${env.clientOrigins.join(', ')}\n`);
  });
}
