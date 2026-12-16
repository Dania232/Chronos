import mongoose from 'mongoose';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { gzipSync, gunzipSync } from 'node:zlib';
import { createServer } from 'node:http';

const { EJSON } = mongoose.mongo.BSON;
const directory = process.env.BACKUP_DIR || '/app/backups';
export const recoveryState = { recovering: false, databaseLost: false, activeRequests: 0, error: null };
let changes = [];
let watcher;
let busy = false;

async function files() {
  return (await fs.readdir(directory)).filter((name) => /^chronos-.*\.json\.gz$/.test(name)).sort();
}

function remember(change) {
  if (recoveryState.recovering) return;
  if (['drop', 'dropDatabase', 'invalidate'].includes(change.operationType)) {
    recoveryState.databaseLost = true;
    console.error('Database/collection removal detected; automatic backups paused. Run npm run restore.');
  } else if (['insert', 'replace', 'update', 'delete'].includes(change.operationType)) {
    if (change.operationType !== 'delete' && !change.fullDocument) return;
    changes.push({ collection: change.ns.coll, operation: change.operationType, id: change.documentKey._id, document: change.fullDocument });
  }
}

async function startWatcher() {
  watcher = mongoose.connection.db.watch([], { fullDocument: 'updateLookup', maxAwaitTimeMS: 500 });
  const first = await watcher.tryNext();
  if (first) remember(first);
  const current = watcher;
  void (async () => {
    try { for await (const change of current) remember(change); }
    catch {
      if (!recoveryState.recovering && !recoveryState.databaseLost) {
        recoveryState.databaseLost = true;
        console.error('Recovery change stream interrupted; backups paused to preserve the last known copy.');
      }
    }
  })();
}

export async function makeBackup() {
  if (busy || recoveryState.databaseLost || recoveryState.recovering) throw new Error('Backup paused or maintenance already running');
  busy = true;
  const boundary = changes.length;
  const session = await mongoose.startSession();
  try {
    const collections = await mongoose.connection.db.listCollections({}, { nameOnly: true }).toArray();
    const snapshot = { created_at: new Date(), collections: [] };
    await session.withTransaction(async () => {
      snapshot.collections = [];
      for (const { name } of collections.filter((item) => !item.name.startsWith('system.'))) {
        const collection = mongoose.connection.db.collection(name);
        const documents = await collection.find({}, { session }).toArray();
        const indexes = await collection.indexes();
        snapshot.collections.push({ name, documents, indexes });
      }
    }, { readConcern: { level: 'snapshot' } });
    const name = `chronos-${new Date().toISOString().replaceAll(':', '-')}.json.gz`;
    const target = path.join(directory, name);
    await fs.writeFile(`${target}.tmp`, gzipSync(EJSON.stringify(snapshot)), { mode: 0o600 });
    await fs.rename(`${target}.tmp`, target);
    changes = changes.slice(boundary);
    const previous = await files();
    for (const old of previous.slice(0, -24)) await fs.unlink(path.join(directory, old));
    recoveryState.error = null;
    return { file: name, collections: snapshot.collections.length, documents: snapshot.collections.reduce((sum, item) => sum + item.documents.length, 0) };
  } finally { await session.endSession(); busy = false; }
}

export async function restoreBackup() {
  if (busy) throw new Error('Maintenance already running');
  busy = true;
  recoveryState.recovering = true;
  try {
    const latest = (await files()).at(-1);
    if (!latest) throw new Error('No backup available');
    const deadline = Date.now() + 15000;
    while (recoveryState.activeRequests && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 50));
    if (recoveryState.activeRequests) throw new Error('Active requests did not finish; retry recovery');
    await watcher?.close();
    const recent = EJSON.parse(EJSON.stringify(changes));
    const snapshot = EJSON.parse(gunzipSync(await fs.readFile(path.join(directory, latest))).toString());
    const names = new Set([...snapshot.collections.map((item) => item.name), ...recent.map((item) => item.collection)]);
    for (const name of names) {
      try { await mongoose.connection.db.collection(name).drop(); } catch (err) { if (err.code !== 26) throw err; }
      await mongoose.connection.db.createCollection(name);
    }
    for (const item of snapshot.collections) {
      if (item.documents.length) await mongoose.connection.db.collection(item.name).insertMany(item.documents);
    }
    for (const change of recent) {
      const collection = mongoose.connection.db.collection(change.collection);
      if (change.operation === 'delete') await collection.deleteOne({ _id: change.id });
      else await collection.replaceOne({ _id: change.id }, change.document, { upsert: true });
    }
    for (const item of snapshot.collections) {
      for (const index of item.indexes.filter((entry) => entry.name !== '_id_')) {
        const { key, v, ns, ...options } = index;
        await mongoose.connection.db.collection(item.name).createIndex(key, options);
      }
    }
    changes = [];
    recoveryState.databaseLost = false;
    recoveryState.error = null;
    await startWatcher();
    return { file: latest, replayed_changes: recent.length };
  } catch (err) {
    recoveryState.databaseLost = true;
    recoveryState.error = err.message;
    throw err;
  } finally { recoveryState.recovering = false; busy = false; }
}

export default async function startBackups() {
  await fs.mkdir(directory, { recursive: true, mode: 0o700 });
  await startWatcher();
  const existing = await files();
  if (existing.length) {
    const previous = EJSON.parse(gunzipSync(await fs.readFile(path.join(directory, existing.at(-1)))).toString());
    const hadUsers = previous.collections.some((item) => item.name === 'users' && item.documents.length);
    if (hadUsers && !await mongoose.connection.db.collection('users').countDocuments()) recoveryState.databaseLost = true;
  }
  if (!recoveryState.databaseLost) await makeBackup();
  const timer = setInterval(() => {
    makeBackup().catch((err) => { recoveryState.error = err.message; console.error(`Backup: ${err.message}`); });
  }, 60 * 60000);
  timer.unref();
  const socketPath = process.env.MAINTENANCE_SOCKET || '/tmp/chronos-maintenance.sock';
  await fs.rm(socketPath, { force: true });
  const server = createServer(async (req, res) => {
    res.setHeader('Content-Type', 'application/json');
    try {
      if (req.method !== 'POST') throw new Error('POST required');
      const result = req.url === '/backup' ? await makeBackup() : req.url === '/restore' ? await restoreBackup()
        : req.url === '/status' ? { ...recoveryState, buffered_changes: changes.length, backups: await files() } : null;
      if (!result) throw new Error('Unknown maintenance command');
      res.end(JSON.stringify(result));
    } catch (err) { res.statusCode = 503; res.end(JSON.stringify({ error: err.message })); }
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(socketPath, resolve); });
  await fs.chmod(socketPath, 0o600);
}
