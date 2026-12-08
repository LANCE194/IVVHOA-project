import { db } from '../database/db.js';
import { Archive } from '../database/models/Archive.js';
import { archiveConfig } from '../config/archive.config.js';

export const archiveService = {
  archiveSession(sessionId, archivedBy = null, reason = 'manual') {
    const session = db.prepare('SELECT * FROM sessions WHERE id = ?').get(sessionId);
    if (!session) throw new Error('Session not found.');
    if (session.status !== 'closed') throw new Error('Only closed sessions can be archived.');

    return Archive.create({ sessionId, archivedBy, reason });
  },

  restoreSession(sessionId, restoredBy) {
    return Archive.restore(sessionId, restoredBy);
  },

  // Finds closed sessions older than the configured threshold that aren't
  // archived yet, and archives them automatically.
  runAutoArchive() {
    const cutoff = new Date(Date.now() - archiveConfig.archiveAfterDays * 24 * 60 * 60 * 1000).toISOString();
    const eligible = db.prepare(`
      SELECT s.id FROM sessions s
      LEFT JOIN archives a ON a.session_id = s.id AND a.restored_at IS NULL
      WHERE s.status = 'closed' AND s.closed_at < ? AND a.id IS NULL
    `).all(cutoff);

    return eligible.map((s) => this.archiveSession(s.id, null, 'auto'));
  }
};
