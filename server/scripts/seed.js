/*
 * One-time setup: uploads every picture in ../uploads to Cloudinary,
 * then saves the portfolio content (with the new picture links) into MongoDB.
 *
 *   cd server
 *   npm run seed            (won't overwrite content that is already in the database)
 *   npm run seed -- --force (replace the database content with data/content.json)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { env, requireEnv } from '../src/env.js';
import * as store from '../src/db.js';
import { ping, uploadImage, why } from '../src/cloudinary.js';

requireEnv();
const force = process.argv.includes('--force');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const uploadsDir = path.join(root, 'uploads');
const contentFile = path.join(root, 'data', 'content.json');
const MIME = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif' };

// 1) Check the Cloudinary details before uploading anything
process.stdout.write('\n  Checking Cloudinary details… ');
try {
  await ping();
  console.log('OK');
} catch (e) {
  console.log('FAILED\n');
  console.error(`  ✗ ${e.message}`);
  console.error(`    Cloud name: "${env.cloudName}"   API key: "${env.cloudKey}"   API secret: ${env.cloudSecret.length} characters`);
  console.error('    Fix: Cloudinary → Settings → API Keys → use the copy button next to the API Secret of that same key,');
  console.error('         paste it into server/.env as CLOUDINARY_API_SECRET, save, and run this again.\n');
  process.exit(1);
}

// 2) Check MongoDB
process.stdout.write('  Checking MongoDB… ');
try { await store.connect(); console.log('OK'); } catch (e) {
  console.log('FAILED\n');
  console.error(`  ✗ ${e.message}\n    Check MONGODB_URI, and in MongoDB Atlas → Network Access allow 0.0.0.0/0.\n`);
  process.exit(1);
}

const files = fs.readdirSync(uploadsDir).filter((f) => MIME[path.extname(f).toLowerCase()]);
console.log(`\n  Uploading ${files.length} pictures to Cloudinary (folder "${env.cloudFolder}")…`);

const map = {};
let done = 0;
let lastError = '';
const queue = [...files];
async function worker() {
  while (queue.length) {
    const f = queue.shift();
    const publicId = path.basename(f, path.extname(f));
    for (let attempt = 1; attempt <= 4; attempt++) {
      try {
        const up = await uploadImage(fs.readFileSync(path.join(uploadsDir, f)), { publicId, overwrite: true, mime: MIME[path.extname(f).toLowerCase()] });
        map[`/uploads/${f}`] = up.url;
        done++;
        process.stdout.write(`\r  ${done}/${files.length} uploaded   `);
        break;
      } catch (e) {
        lastError = why(e);
        const network = !/Cloudinary upload failed/.test(e.message);
        if (network && attempt < 4) { await new Promise((r) => setTimeout(r, attempt * 2000)); continue; } // retry on bad internet
        console.error(`\n  ✗ ${f}: ${lastError}`);
        break;
      }
    }
  }
}
await Promise.all([1, 2].map(worker)); // 2 at a time is gentler on slow connections
console.log('\n');

const failed = files.length - done;
if (failed) {
  console.error(`  ✗ ${failed} of ${files.length} pictures failed, so NOTHING was saved to MongoDB.`);
  if (/Invalid Signature/i.test(lastError)) {
    console.error('    "Invalid Signature" means CLOUDINARY_API_SECRET is wrong.');
    console.error('    Cloudinary → Settings → API Keys → copy the API Secret (click the eye icon) for the SAME key as CLOUDINARY_API_KEY.');
  } else if (/api_key|Unknown API key/i.test(lastError)) {
    console.error('    Check CLOUDINARY_API_KEY and CLOUDINARY_CLOUD_NAME.');
  }
  console.error('    Fix server/.env, then run:  npm run seed -- --force\n');
  process.exit(1);
}

let json = fs.readFileSync(contentFile, 'utf8');
for (const [local, remote] of Object.entries(map)) json = json.split(`"${local}"`).join(`"${remote}"`);
const content = JSON.parse(json);
const leftovers = (json.match(/"\/uploads\/[^"]+"/g) || []);
if (leftovers.length) console.log(`  ⚠ ${leftovers.length} picture link(s) were not uploaded: ${leftovers.slice(0, 5).join(', ')}`);

const existing = await store.getContent();
if (existing && !force) {
  console.log('  The database already has content, so it was NOT replaced (your admin edits are safe).');
  console.log('  To replace it with data/content.json, run:  npm run seed -- --force\n');
} else {
  await store.saveContent(content, { backup: !!existing });
  console.log(`  ✓ Saved the portfolio content to MongoDB (database "${env.mongoDb}").\n`);
}
await store.close();
console.log('  All done. Start the server with:  npm start\n');
