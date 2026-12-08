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
  startupWaitMs: Number(process.env.SYNC_STARTUP_WAIT_MS || 15000),
  // Website servers (e.g. Render free plan) have no permanent disk: a change
  // that only exists locally would be lost if the server crashes or restarts.
  // So by default the website answers a save only after it reached Turso.
  // The desktop keeps a permanent local database and uploads in the background.
  waitForPush: process.env.SYNC_WAIT_FOR_PUSH
    ? process.env.SYNC_WAIT_FOR_PUSH === 'true'
    : process.env.APP_MODE !== 'desktop',
  waitForPushMs: Number(process.env.SYNC_WAIT_FOR_PUSH_MS || 8000)
};
