import fs from 'fs';
import path from 'path';
import { db } from '../database/db.js';
import { paths } from '../config/paths.config.js';

const KEEP_BACKUPS = Number(process.env.BACKUP_KEEP || 20);
const AUTO_BACKUP_HOURS = Number(process.env.AUTO_BACKUP_HOURS || 24);

const stamp = () => new Date().toISOString().replace(/[:.]/g, '-');

export const backupService = {
  // Consistent snapshot using SQLite's online backup API. A plain file copy
  // of a WAL-mode database can miss recent writes or be corrupt.
  async snapshot(prefix = 'ivgva-backup') {
    const dest = path.join(paths.backupDir, `${prefix}-${stamp()}.db`);
    await db.backup(dest);
    return dest;
  },

  list() {
    return fs.readdirSync(paths.backupDir)
      .filter((f) => f.endsWith('.db'))
      .map((name) => {
        const stat = fs.statSync(path.join(paths.backupDir, name));
        return { name, size: stat.size, createdAt: stat.mtime.toISOString() };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  prune(keep = KEEP_BACKUPS) {
    const removed = [];
    for (const file of this.list().slice(keep)) {
      try {
        fs.unlinkSync(path.join(paths.backupDir, file.name));
        removed.push(file.name);
      } catch { /* in use — try next time */ }
    }
    return removed;
  },

  // Daily automatic local backup of the permanent data.
  async autoBackupIfDue() {
    if (!AUTO_BACKUP_HOURS) return null;
    const latest = this.list().find((f) => f.name.startsWith('auto-backup-'));
    const ageMs = latest ? Date.now() - new Date(latest.createdAt).getTime() : Infinity;
    if (ageMs < AUTO_BACKUP_HOURS * 3600 * 1000) return null;
    return this.snapshot('auto-backup');
  }
};
