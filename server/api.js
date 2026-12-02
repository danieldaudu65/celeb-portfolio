/*
 * Backend for the portfolio: content, admin login and image uploads.
 * Used by Vite while developing (see vite.config.js) and by server.js in production.
 *
 *   data/content.json   all site text, CV and the list of works
 *   data/admin.json     admin password (hashed) — created on first run
 *   data/backups/       a copy of content.json is kept on every save
 *   uploads/            every picture on the site
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const fsp = fs.promises;
const DEFAULT_PASSWORD = 'caleb-admin';
const SESSION_HOURS = 12;
const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
const MAX_JSON_BYTES = 2 * 1024 * 1024;
const IMAGE_TYPES = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif' };

export function createApi(root = process.cwd()) {
  const DATA_DIR = path.join(root, 'data');
  const UPLOAD_DIR = path.join(root, 'uploads');
  const BACKUP_DIR = path.join(DATA_DIR, 'backups');
  const CONTENT_FILE = path.join(DATA_DIR, 'content.json');
  const ADMIN_FILE = path.join(DATA_DIR, 'admin.json');
  for (const d of [DATA_DIR, UPLOAD_DIR, BACKUP_DIR]) fs.mkdirSync(d, { recursive: true });

  /* ---------- password & sessions ---------- */
  const hashPassword = (pw, salt = crypto.randomBytes(16).toString('hex')) =>
    ({ salt, hash: crypto.scryptSync(String(pw), salt, 64).toString('hex') });

  function loadAdmin() {
    if (!fs.existsSync(ADMIN_FILE)) {
      const rec = { ...hashPassword(process.env.ADMIN_PASSWORD || DEFAULT_PASSWORD), mustChange: !process.env.ADMIN_PASSWORD };
      fs.writeFileSync(ADMIN_FILE, JSON.stringify(rec, null, 2));
      return rec;
    }
    return JSON.parse(fs.readFileSync(ADMIN_FILE, 'utf8'));
  }
  function checkPassword(pw) {
    const rec = loadAdmin();
    const a = Buffer.from(hashPassword(pw, rec.salt).hash, 'hex');
    const b = Buffer.from(rec.hash, 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  const sessions = new Map();
  const attempts = new Map();
  const cookie = (req, name) => {
    for (const part of (req.headers.cookie || '').split(';')) {
      const [k, ...v] = part.trim().split('=');
      if (k === name) return decodeURIComponent(v.join('='));
    }
    return null;
  };
  const isAdmin = (req) => {
    const t = cookie(req, 'caleb_admin');
    const exp = t && sessions.get(t);
    if (!exp) return false;
    if (exp < Date.now()) { sessions.delete(t); return false; }
    return true;
  };

  /* ---------- helpers ---------- */
  const send = (res, status, body, headers = {}) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers });
    res.end(JSON.stringify(body));
  };
  const fail = (status, message) => Object.assign(new Error(message), { status });
  const readBody = (req, limit) => new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(fail(413, 'File too large (max 20 MB)')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
  const readJson = async (req) => {
    if (!String(req.headers['content-type'] || '').includes('application/json')) throw fail(415, 'Expected JSON');
    try { return JSON.parse((await readBody(req, MAX_JSON_BYTES)).toString('utf8') || '{}'); } catch (e) { throw e.status ? e : fail(400, 'Invalid JSON'); }
  };
  const readContent = async () => JSON.parse(await fsp.readFile(CONTENT_FILE, 'utf8'));
  async function writeContent(content) {
    try {
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      await fsp.copyFile(CONTENT_FILE, path.join(BACKUP_DIR, `content-${stamp}.json`));
      const all = (await fsp.readdir(BACKUP_DIR)).filter((f) => f.endsWith('.json')).sort();
      for (const old of all.slice(0, Math.max(0, all.length - 30))) await fsp.unlink(path.join(BACKUP_DIR, old));
    } catch { /* nothing to back up yet */ }
    await fsp.writeFile(CONTENT_FILE + '.tmp', JSON.stringify(content, null, 2));
    await fsp.rename(CONTENT_FILE + '.tmp', CONTENT_FILE);
  }
  const validate = (c) => {
    if (!c || typeof c !== 'object' || !c.profile || !c.cv || !Array.isArray(c.sections)) return 'Content is incomplete';
    if (c.sections.some((s) => !s || typeof s.title !== 'string' || !Array.isArray(s.items))) return 'Each section needs a title and items';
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
  const slugify = (s) => String(s || 'image').toLowerCase().replace(/\.[a-z0-9]+$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'image';

  /* ---------- serve pictures from uploads/ ---------- */
  async function serveUpload(req, res, pathname) {
    const name = path.basename(decodeURIComponent(pathname));
    const type = IMAGE_TYPES[path.extname(name).toLowerCase()];
    const file = path.join(UPLOAD_DIR, name);
    try {
      if (!type) throw new Error();
      const st = await fsp.stat(file);
      res.writeHead(200, { 'Content-Type': type, 'Content-Length': st.size, 'Cache-Control': 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff' });
      if (req.method === 'HEAD') return res.end();
      fs.createReadStream(file).pipe(res);
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('Not found');
    }
  }

  /* ---------- routes ---------- */
  async function route(req, res, url) {
    const r = `${req.method} ${url.pathname}`;
    const ip = req.socket.remoteAddress || 'local';

    if (r === 'GET /api/content') {
      const c = await readContent();
      if (!isAdmin(req)) c.sections = c.sections.filter((s) => s.visible !== false);
      return send(res, 200, c);
    }
    if (r === 'POST /api/login') {
      const a = attempts.get(ip);
      if (a && a.until > Date.now()) return send(res, 429, { error: 'Too many attempts. Wait a minute and try again.' });
      const { password } = await readJson(req);
      if (!password || !checkPassword(password)) {
        const count = (a ? a.count : 0) + 1;
        attempts.set(ip, { count: count >= 5 ? 0 : count, until: count >= 5 ? Date.now() + 60000 : 0 });
        return send(res, 401, { error: 'Wrong password' });
      }
      attempts.delete(ip);
      const token = crypto.randomBytes(32).toString('hex');
      sessions.set(token, Date.now() + SESSION_HOURS * 3600e3);
      return send(res, 200, { ok: true, mustChange: !!loadAdmin().mustChange },
        { 'Set-Cookie': `caleb_admin=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_HOURS * 3600}` });
    }
    if (r === 'POST /api/logout') {
      const t = cookie(req, 'caleb_admin'); if (t) sessions.delete(t);
      return send(res, 200, { ok: true }, { 'Set-Cookie': 'caleb_admin=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0' });
    }
    if (r === 'GET /api/me') return send(res, 200, { admin: isAdmin(req), mustChange: isAdmin(req) && !!loadAdmin().mustChange });

    if (!isAdmin(req)) return send(res, 401, { error: 'Please log in' });

    if (r === 'PUT /api/content') {
      const c = await readJson(req);
      const problem = validate(c);
      if (problem) return send(res, 400, { error: problem });
      await writeContent(c);
      return send(res, 200, { ok: true });
    }
    if (r === 'POST /api/upload') {
      const buf = await readBody(req, MAX_UPLOAD_BYTES);
      const ext = detectImage(buf);
      if (!ext) return send(res, 400, { error: 'Only JPG, PNG, WEBP or GIF images can be uploaded' });
      const name = `${slugify(url.searchParams.get('name'))}-${crypto.randomBytes(3).toString('hex')}${ext}`;
      await fsp.writeFile(path.join(UPLOAD_DIR, name), buf);
      return send(res, 200, { ok: true, url: `/uploads/${name}` });
    }
    if (r === 'GET /api/uploads') {
      const files = (await fsp.readdir(UPLOAD_DIR)).filter((f) => IMAGE_TYPES[path.extname(f).toLowerCase()]);
      const list = await Promise.all(files.map(async (f) => ({ url: `/uploads/${f}`, name: f, modified: (await fsp.stat(path.join(UPLOAD_DIR, f))).mtimeMs })));
      return send(res, 200, list.sort((a, b) => b.modified - a.modified));
    }
    if (req.method === 'DELETE' && url.pathname.startsWith('/api/uploads/')) {
      const name = path.basename(decodeURIComponent(url.pathname.slice(13)));
      if (JSON.stringify(await readContent()).includes(`/uploads/${name}`)) return send(res, 409, { error: 'This image is still used on the website. Remove it from the site first.' });
      await fsp.unlink(path.join(UPLOAD_DIR, name)).catch(() => {});
      return send(res, 200, { ok: true });
    }
    if (r === 'POST /api/password') {
      const { current, next } = await readJson(req);
      if (!checkPassword(current || '')) return send(res, 400, { error: 'Current password is wrong' });
      if (!next || String(next).length < 8) return send(res, 400, { error: 'New password must be at least 8 characters' });
      fs.writeFileSync(ADMIN_FILE, JSON.stringify({ ...hashPassword(next), mustChange: false }, null, 2));
      return send(res, 200, { ok: true });
    }
    if (r === 'GET /api/backups') {
      return send(res, 200, (await fsp.readdir(BACKUP_DIR)).filter((f) => f.endsWith('.json')).sort().reverse());
    }
    if (r === 'POST /api/restore') {
      const { file } = await readJson(req);
      const src = path.join(BACKUP_DIR, path.basename(String(file || '')));
      if (!fs.existsSync(src)) return send(res, 404, { error: 'Backup not found' });
      await writeContent(JSON.parse(await fsp.readFile(src, 'utf8')));
      return send(res, 200, { ok: true });
    }
    return send(res, 404, { error: 'Unknown request' });
  }

  loadAdmin();

  /** Connect-style middleware: handles /api/* and /uploads/*, passes everything else on. */
  return async function api(req, res, next) {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/uploads/')) return serveUpload(req, res, url.pathname);
    if (!url.pathname.startsWith('/api/')) return next();
    try { await route(req, res, url); } catch (err) {
      if (!err.status) console.error(err);
      if (!res.headersSent) send(res, err.status || 500, { error: err.status ? err.message : 'Something went wrong' });
    }
  };
}

export const FIRST_PASSWORD = DEFAULT_PASSWORD;
