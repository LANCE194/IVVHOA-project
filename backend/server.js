import { appConfig } from './config/app.config.js';
import { db, runMigrations } from './database/db.js';
import { tursoSync } from './database/sync/tursoSync.js';
import { startJanitor, stopJanitor } from './services/janitor.js';
import { scheduler } from './services/scheduler.js';
import { setupAllowedHere } from './services/portal.js';
import { createApp } from './app.js';
import { ensureDefaultOfficerAccounts } from './services/defaultAccounts.js';

// 1. Local database schema (tracked migrations, run once each).
const applied = runMigrations();
if (applied.length) console.log(`[db] applied migrations: ${applied.join(', ')}`);

// 2. Turso replication: install capture triggers, then connect (if configured)
//    and wait briefly for the first sync so a fresh server has real data.
tursoSync.init();
const sync = await tursoSync.start();
console.log(sync.enabled
  ? `[sync] Turso replication ${sync.bootstrapped ? 'active' : 'starting (offline or still connecting)'}`
  : '[sync] Turso not configured — running local-only (configure in Settings → Cloud Sync)');

// 2b. Officers' installations always have the default officer accounts
//     (created on a new install; never on the member website). Retried until a
//     device linked to Turso has downloaded the cloud's accounts.
function ensureOfficers() {
  try {
    const r = ensureDefaultOfficerAccounts({
      waitingForCloud: tursoSync.isConfigured() && !tursoSync.isBootstrapped(),
      cloudConnected: tursoSync.isConfigured() && tursoSync.isBootstrapped()
    });
    if (r.created?.length) console.log(`[accounts] default officer accounts created: ${r.created.join(', ')}`);
    if (r.unflagged?.length) console.log(`[accounts] default passwords no longer forced to change: ${r.unflagged.join(', ')}`);
    return !r.skipped;
  } catch (err) {
    console.warn('[accounts] could not check default officer accounts:', err.message);
    return false;
  }
}
if (!ensureOfficers()) {
  const retry = setInterval(() => { if (ensureOfficers()) clearInterval(retry); }, 30_000);
  retry.unref?.();
}

// 3. Temporary-data housekeeping + daily local backups.
startJanitor();

// 4. HTTP server (API + web app).
const app = createApp();
const server = app.listen(appConfig.port, appConfig.host, () => {
  const shownHost = appConfig.host === '0.0.0.0' ? 'localhost' : appConfig.host;
  console.log(`${appConfig.name} running on http://${shownHost}:${appConfig.port}`);
  // Opens/closes events on schedule and charges absentees. Officers' side
  // only: if the member website did it too, both would charge the same
  // absences and sync would deliver duplicate penalties.
  if (setupAllowedHere() && process.env.NODE_ENV !== 'test') scheduler.start();
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`Port ${appConfig.port} is already in use. Set PORT to a free port.`);
  } else {
    console.error(err);
  }
  process.exit(1);
});

// Graceful shutdown: flush pending changes to Turso, close the database.
let shuttingDown = false;
async function shutdown(signal, exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[server] ${signal} received, shutting down…`);
  stopJanitor();
  scheduler.stop();
  server.close();
  try {
    if (tursoSync.isConfigured()) {
      await Promise.race([tursoSync.sync().catch(() => {}), new Promise((r) => setTimeout(r, 4000))]);
    }
  } finally {
    tursoSync.disconnect();
    try { db.close(); } catch { /* already closed */ }
    process.exit(exitCode);
  }
}
// An unexpected error must not take unsaved work with it: every saved change
// is already on disk (or queued for Turso in the database), so log, try a
// last upload and exit. The desktop app (or the website host) restarts us.
process.on('uncaughtException', (err) => {
  console.error('[server] unexpected error:', err);
  shutdown('crash', 1);
});
process.on('unhandledRejection', (reason) => {
  console.error('[server] unhandled promise rejection:', reason);
});
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
// Electron asks the backend to stop via IPC message (signals are unreliable on Windows).
process.on('message', (msg) => {
  if (msg === 'shutdown') shutdown('ipc');
});
