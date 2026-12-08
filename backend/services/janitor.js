import fs from 'fs';
import path from 'path';
import { db } from '../database/db.js';
import { TempStore } from '../database/models/TempStore.js';
import { paths } from '../config/paths.config.js';
import { backupService } from './backupService.js';
import { tursoSync } from '../database/sync/tursoSync.js';

const INTERVAL_MS = 10 * 60 * 1000;
const UPLOAD_MAX_AGE_MS = 60 * 60 * 1000;

// Housekeeping for temporary data. Permanent data is never touched here.
export async function runJanitor() {
  const report = {};
  report.tempExpired = TempStore.purgeExpired();

  report.passwordResets = db.prepare(`
    DELETE FROM password_resets
    WHERE used_at IS NOT NULL OR expires_at < ?
  `).run(new Date(Date.now() - 24 * 3600 * 1000).toISOString()).changes;

  report.staleUploads = 0;
  for (const name of fs.readdirSync(paths.uploadTmpDir)) {
    const file = path.join(paths.uploadTmpDir, name);
    try {
      if (Date.now() - fs.statSync(file).mtimeMs > UPLOAD_MAX_AGE_MS) {
        fs.unlinkSync(file);
        report.staleUploads += 1;
      }
    } catch { /* ignore */ }
  }

  // Without an active cloud link the outbox has nothing to feed; connecting
  // later uploads a complete snapshot instead.
  if (!tursoSync.isBootstrapped()) {
    report.outboxCleared = db.prepare('DELETE FROM _sync_outbox').run().changes;
  }

  try {
    const auto = await backupService.autoBackupIfDue();
    if (auto) report.autoBackup = path.basename(auto);
  } catch (err) {
    report.autoBackupError = err.message;
  }
  report.prunedBackups = backupService.prune().length;
  return report;
}

let timer = null;
export function startJanitor() {
  runJanitor().catch((err) => console.warn('[janitor]', err.message));
  timer = setInterval(() => runJanitor().catch((err) => console.warn('[janitor]', err.message)), INTERVAL_MS);
  timer.unref?.();
}
export function stopJanitor() {
  clearInterval(timer);
}
