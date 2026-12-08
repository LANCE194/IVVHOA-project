import 'dotenv/config';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const dbConfig = {
  path: process.env.DB_PATH === ':memory:'
    ? ':memory:'
    : process.env.DB_PATH
      ? path.resolve(__dirname, '..', process.env.DB_PATH)
      : path.resolve(__dirname, '..', 'database', 'ivgva.db')
};

// Turso (libSQL cloud) replication. Both values can also be entered from
// Settings → Cloud Sync; environment variables take precedence.
export const syncConfig = {
  url: process.env.TURSO_DATABASE_URL || '',
  authToken: process.env.TURSO_AUTH_TOKEN || '',
  intervalSeconds: Math.max(5, Number(process.env.SYNC_INTERVAL_SECONDS || 20)),
  // How long server start waits for the first sync (so a fresh web server
  // has pulled the real data before anyone can log in or run setup).
  startupWaitMs: Number(process.env.SYNC_STARTUP_WAIT_MS || 15000)
};
