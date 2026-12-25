// Local development only. Keep the database and file storage off production services.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const dotenv = require('dotenv');
const { MongoMemoryServer } = require('mongodb-memory-server');

const root = path.resolve(__dirname, '..');
const localFile = path.join(root, '.env.development.local');
const local = fs.existsSync(localFile) ? dotenv.parse(fs.readFileSync(localFile)) : {};
if (!/^mongodb:\/\/(127\.0\.0\.1|localhost):27018\/zipdrop_local$/.test(local.MONGO_URI || '')) {
  throw new Error('Configure MONGO_URI for the local zipdrop_local database on port 27018 in .env.development.local.');
}
if (!local.ENCRYPTION_MASTER_KEY) throw new Error('Configure a local ENCRYPTION_MASTER_KEY in .env.development.local.');
dotenv.config({ path: [localFile, path.join(root, '.env.local'), path.join(root, '.env')], quiet: true });
Object.assign(process.env, local, { NODE_ENV: 'development', DOTENV_CONFIG_PATH: localFile });
const dataRoot = path.join(root, '.zipdrop-local');
process.env.STORAGE_ROOT = path.join(dataRoot, 'storage');
const dbPath = path.join(dataRoot, 'mongo');
fs.mkdirSync(dbPath, { recursive: true });
const cachedBinary = path.join(require('node:os').homedir(), '.cache', 'mongodb-binaries',
  process.platform === 'win32' ? 'mongod-x64-win32-8.2.6.exe' : 'mongod');
const systemBinary = process.env.ZIPDROP_MONGOD_BINARY || process.env.MONGOMS_SYSTEM_BINARY ||
  (fs.existsSync(cachedBinary) ? cachedBinary : null);
if (!systemBinary) throw new Error('Set ZIPDROP_MONGOD_BINARY to an installed mongod executable.');
process.env.MONGOMS_RUNTIME_DOWNLOAD = 'false';

let mongo, server, stopping = false;
async function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  if (server && server.exitCode === null) server.kill();
  if (mongo) await mongo.stop({ doCleanup: false });
  process.exitCode = code;
}
process.on('SIGINT', () => void stop());
process.on('SIGTERM', () => void stop());
async function main() {
  mongo = await MongoMemoryServer.create({ binary: { systemBinary }, instance: { ip: '127.0.0.1', port: 27018, dbPath } });
  if (mongo.instanceInfo.port !== 27018) throw new Error('Local MongoDB port 27018 is already in use.');
  server = spawn(process.execPath, [require.resolve('nodemon/bin/nodemon.js'), 'server.js'], {
    cwd: root, env: process.env, stdio: 'inherit',
  });
  server.on('exit', code => void stop(code || 0));
  server.on('error', () => void stop(1));
}
main().catch(async error => { console.error('Local development startup failed:', error.message); await stop(1); });
