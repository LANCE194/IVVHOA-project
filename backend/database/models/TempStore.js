import { db } from '../db.js';

// Temporary, local-only key/value data with an expiry. Used for form drafts
// and other short-lived state. Never replicated to Turso; expired rows are
// removed by services/janitor.js.
const DEFAULT_TTL_SECONDS = 24 * 60 * 60;
const MAX_VALUE_BYTES = 256 * 1024;

function expiry(ttlSeconds) {
  return new Date(Date.now() + ttlSeconds * 1000).toISOString();
}

export const TempStore = {
  set(namespace, key, value, ttlSeconds = DEFAULT_TTL_SECONDS) {
    const json = JSON.stringify(value ?? null);
    if (Buffer.byteLength(json) > MAX_VALUE_BYTES) {
      throw new Error('Temporary value is too large.');
    }
    db.prepare(`
      INSERT INTO temp_store (namespace, key, value, expires_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(namespace, key) DO UPDATE SET
        value = excluded.value, expires_at = excluded.expires_at, updated_at = datetime('now')
    `).run(namespace, key, json, expiry(ttlSeconds));
    return this.getEntry(namespace, key);
  },
  getEntry(namespace, key) {
    const row = db.prepare('SELECT * FROM temp_store WHERE namespace = ? AND key = ?').get(namespace, key);
    if (!row) return null;
    if (row.expires_at < new Date().toISOString()) {
      this.delete(namespace, key);
      return null;
    }
    return { key: row.key, value: JSON.parse(row.value), expiresAt: row.expires_at, updatedAt: row.updated_at };
  },
  get(namespace, key) {
    return this.getEntry(namespace, key)?.value ?? null;
  },
  list(namespace) {
    return db.prepare(`
      SELECT key, expires_at, updated_at FROM temp_store
      WHERE namespace = ? AND expires_at >= ? ORDER BY updated_at DESC
    `).all(namespace, new Date().toISOString());
  },
  delete(namespace, key) {
    return db.prepare('DELETE FROM temp_store WHERE namespace = ? AND key = ?').run(namespace, key).changes;
  },
  clearNamespace(namespace) {
    return db.prepare('DELETE FROM temp_store WHERE namespace = ?').run(namespace).changes;
  },
  purgeExpired() {
    return db.prepare('DELETE FROM temp_store WHERE expires_at < ?').run(new Date().toISOString()).changes;
  },
  stats() {
    return db.prepare(`
      SELECT COUNT(*) AS entries, COALESCE(SUM(LENGTH(value)), 0) AS bytes FROM temp_store
    `).get();
  }
};
