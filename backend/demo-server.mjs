// Visitor demo website: `node backend/demo-server.mjs`
// A separate sample site where visitors (and buyers) can try every role with
// the visitor accounts shown on its login screen. It uses its own fresh
// database each time it starts and never connects to the real cloud database,
// so the real desktop app and member website are not affected.
import fs from 'fs';
import os from 'os';
import path from 'path';

process.env.DEMO_MODE = 'true';
process.env.PORTAL = 'all';                    // officers and members sign in on this website
process.env.DEFAULT_OFFICER_ACCOUNTS = 'false'; // only the visitor accounts
process.env.TURSO_DATABASE_URL = '';            // never the real cloud database
process.env.TURSO_AUTH_TOKEN = '';
process.env.AUTO_BACKUP_HOURS = '0';
const dir = process.env.DEMO_DATA_DIR || path.join(os.tmpdir(), 'ivvhoa-demo');
fs.rmSync(dir, { recursive: true, force: true }); // fresh sample data on every start
fs.mkdirSync(dir, { recursive: true });
process.env.DB_PATH = path.join(dir, 'demo.db');
process.env.STORAGE_DIR = path.join(dir, 'storage');

const { runMigrations } = await import('./database/db.js');
runMigrations();
const { seedDemo } = await import('./services/demo.js');
const r = seedDemo();
console.log(`[demo] visitor demo ${r.seeded ? 'ready with sample data' : 'already has data'}`);
await import('./server.js');
