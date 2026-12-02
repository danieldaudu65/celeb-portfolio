// Loads server/.env (if it exists) into process.env. On Render you set these in the dashboard instead.
import dns from 'node:dns';
import dnsPromises from 'node:dns/promises';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '.env');
if (fs.existsSync(file)) {
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!m || process.env[m[1]] !== undefined) continue;
    process.env[m[1]] = m[2].trim().replace(/^(['"])(.*)\1$/, '$2').trim();
  }
}

// ===============================
// DNS configuration
// Helps MongoDB Atlas connect on networks whose DNS can't resolve "mongodb+srv" addresses
// (errors like: querySrv ECONNREFUSED / ENOTFOUND _mongodb._tcp...).
// Change with DNS_SERVERS=1.1.1.1,8.8.8.8  or turn off with DNS_SERVERS=off
// ===============================
const dnsServers = (process.env.DNS_SERVERS || '1.1.1.1,8.8.8.8').trim();
if (dnsServers.toLowerCase() !== 'off') {
  try {
    const list = dnsServers.split(',').map((x) => x.trim()).filter(Boolean);
    dns.setServers(list);
    dnsPromises.setServers(list);
  } catch (e) {
    console.warn(`  Could not set DNS servers (${e.message}); using the system default.`);
  }
}
dns.setDefaultResultOrder('ipv4first');

// remove spaces / quotes people often paste by accident
const clean = (v) => String(v || '').trim().replace(/^(['"])(.*)\1$/, '$2').trim();

export const env = {
  port: Number(process.env.PORT) || 4000,
  mongoUri: process.env.MONGODB_URI || '',
  mongoDb: process.env.MONGODB_DB || 'caleb_portfolio',
  cloudName: clean(process.env.CLOUDINARY_CLOUD_NAME),
  cloudKey: clean(process.env.CLOUDINARY_API_KEY),
  cloudSecret: clean(process.env.CLOUDINARY_API_SECRET),
  cloudFolder: process.env.CLOUDINARY_FOLDER || 'caleb-portfolio',
  adminPassword: process.env.ADMIN_PASSWORD || '',
  sessionSecret: process.env.SESSION_SECRET || '',
  clientOrigins: (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
    .split(',').map((s) => s.trim().replace(/\/+$/, '')).filter(Boolean),
};

export function requireEnv() {
  const missing = [];
  if (!env.mongoUri) missing.push('MONGODB_URI');
  if (!env.cloudName) missing.push('CLOUDINARY_CLOUD_NAME');
  if (!env.cloudKey) missing.push('CLOUDINARY_API_KEY');
  if (!env.cloudSecret) missing.push('CLOUDINARY_API_SECRET');
  if (env.cloudKey && !/^\d+$/.test(env.cloudKey)) {
    console.warn('\n  ⚠ CLOUDINARY_API_KEY should be only numbers. Check you did not swap the key and the secret.');
  }
  if (env.cloudSecret && /^\d+$/.test(env.cloudSecret)) {
    console.warn('\n  ⚠ CLOUDINARY_API_SECRET looks like a number — that is probably the API Key, not the Secret.');
  }
  if (missing.length) {
    console.error(`\n  Missing settings: ${missing.join(', ')}\n  Copy server/.env.example to server/.env and fill them in (or add them in Render → Environment).\n`);
    process.exit(1);
  }
}
