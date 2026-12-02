// MongoDB storage. Collections:
//   site     { _id: 'content', data, updatedAt }   { _id: 'admin', salt, hash, mustChange }   { _id: 'secret', value }
//   backups  { data, createdAt }  (last 30 saves)
import { MongoClient } from 'mongodb';
import { env } from './env.js';

let client;
let db;

export async function connect() {
  if (db) return db;
  client = new MongoClient(env.mongoUri, { serverSelectionTimeoutMS: 15000 });
  await client.connect();
  db = client.db(env.mongoDb);
  return db;
}
export const close = () => client?.close();

const site = () => db.collection('site');
const backups = () => db.collection('backups');

export async function getContent() {
  const doc = await site().findOne({ _id: 'content' });
  return doc?.data || null;
}

export async function saveContent(data, { backup = true } = {}) {
  if (backup) {
    const current = await getContent();
    if (current) {
      await backups().insertOne({ data: current, createdAt: new Date() });
      const old = await backups().find({}, { projection: { _id: 1 } }).sort({ createdAt: -1 }).skip(30).toArray();
      if (old.length) await backups().deleteMany({ _id: { $in: old.map((o) => o._id) } });
    }
  }
  await site().updateOne({ _id: 'content' }, { $set: { data, updatedAt: new Date() } }, { upsert: true });
}

export async function listBackups() {
  const rows = await backups().find({}, { projection: { createdAt: 1 } }).sort({ createdAt: -1 }).limit(30).toArray();
  return rows.map((r) => ({ id: String(r._id), createdAt: r.createdAt }));
}

export async function getBackup(id) {
  const all = await backups().find({}).sort({ createdAt: -1 }).limit(30).toArray();
  return all.find((r) => String(r._id) === String(id))?.data || null;
}

export const getDoc = (id) => site().findOne({ _id: id });
export const setDoc = (id, fields) => site().updateOne({ _id: id }, { $set: fields }, { upsert: true });
