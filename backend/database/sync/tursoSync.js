import crypto from 'crypto';
import { seededDefaultUserIds, dropSeededDefaultUsers } from '../../services/defaultAccounts.js';
import { createClient } from '@libsql/client/web';
import { db } from '../db.js';
import { syncConfig } from '../../config/db.config.js';
import { installTriggers, listSyncedTables } from './tables.js';

// ─────────────────────────────────────────────────────────────────────────────
// better-sqlite3  ⇄  Turso replication
//
// • Local SQLite (better-sqlite3) is the source every request reads/writes.
// • Triggers capture each change to a permanent table in _sync_outbox.
// • push(): outbox → Turso mirror tables + Turso `_changes` log (one atomic batch).
// • pull(): `_changes` written by other devices → current mirror rows → local.
// • Conflict rule: the last write to reach Turso wins; a pull never overwrites a
//   local row that still has un-pushed changes.
// ─────────────────────────────────────────────────────────────────────────────

const PUSH_BATCH = 200;
const PULL_BATCH = 1000;
const FETCH_CHUNK = 200;
// Tables holding file data (BLOB columns) move a few rows at a time.
const BLOB_FETCH_CHUNK = 8;
const PUSH_BYTES = 4 * 1024 * 1024;
const hasBlob = (t) => t.columns.some((c) => /BLOB/i.test(c.type));

const meta = {
  get(key) {
    return db.prepare('SELECT value FROM _sync_meta WHERE key = ?').get(key)?.value ?? null;
  },
  set(key, value) {
    db.prepare(`INSERT INTO _sync_meta (key, value) VALUES (?, ?)
                ON CONFLICT(key) DO UPDATE SET value = excluded.value`).run(key, value == null ? null : String(value));
  },
  del(key) {
    db.prepare('DELETE FROM _sync_meta WHERE key = ?').run(key);
  }
};

const qi = (name) => `"${String(name).replace(/"/g, '""')}"`;

function toLocalValue(v) {
  if (v instanceof ArrayBuffer) return Buffer.from(v);
  if (typeof v === 'bigint') return Number(v);
  return v;
}

function rowsToObjects(rs) {
  return rs.rows.map((row) => {
    const obj = {};
    rs.columns.forEach((c, i) => { obj[c] = toLocalValue(row[i]); });
    return obj;
  });
}

function chunk(arr, size) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

function maskUrl(url) {
  if (!url) return null;
  try {
    const u = new URL(url);
    return `${u.protocol}//${u.host}`;
  } catch {
    return url.replace(/\?.*$/, '');
  }
}

// Runs fn while local triggers are muted, so applied remote changes are not
// echoed back into the outbox. Foreign keys are suspended because rows can
// arrive in any order.
function applyingRemote(fn) {
  db.pragma('foreign_keys = OFF');
  try {
    return db.transaction(() => {
      meta.set('applying', '1');
      try {
        return fn();
      } finally {
        meta.set('applying', '0');
      }
    })();
  } finally {
    db.pragma('foreign_keys = ON');
  }
}

class TursoSync {
  constructor() {
    this.client = null;
    // Overridable for tests (e.g. a local file: database standing in for Turso).
    this.createClient = createClient;
    this.url = '';
    this.source = null; // 'env' | 'settings' | null
    this.timer = null;
    this.pushTimer = null;
    this.running = null;
    this.tables = new Map();
    this.status = {
      lastPushAt: null,
      lastPullAt: null,
      lastError: null,
      lastErrorAt: null,
      pushedTotal: 0,
      pulledTotal: 0,
      consecutiveFailures: 0
    };
  }

  // Called once at boot, after migrations.
  init() {
    installTriggers(db);
    this.refreshTables();
    if (!meta.get('device_id')) meta.set('device_id', crypto.randomUUID());
    meta.set('applying', '0');
  }

  refreshTables() {
    this.tables = new Map(listSyncedTables(db).map((t) => [t.name, t]));
  }

  get deviceId() {
    return meta.get('device_id');
  }

  resolveCredentials() {
    if (syncConfig.url) return { url: syncConfig.url, authToken: syncConfig.authToken, source: 'env' };
    const url = meta.get('turso_url');
    if (url) return { url, authToken: meta.get('turso_token') || '', source: 'settings' };
    return { url: '', authToken: '', source: null };
  }

  isConfigured() {
    return !!this.client;
  }

  isBootstrapped() {
    return !!this.client && meta.get('bootstrapped_url') === this.url;
  }

  connect() {
    const { url, authToken, source } = this.resolveCredentials();
    this.disconnect();
    if (!url) return false;
    this.client = this.createClient({ url, authToken: authToken || undefined });
    this.schemaChecked = false;
    this.url = url;
    this.source = source;
    return true;
  }

  disconnect() {
    clearInterval(this.timer);
    clearTimeout(this.pushTimer);
    this.timer = null;
    this.pushTimer = null;
    this.pushDue = null;
    if (this.client) {
      try { this.client.close(); } catch { /* ignore */ }
    }
    this.client = null;
    this.url = '';
    this.source = null;
  }

  // Starts background replication. Resolves after the first cycle (or after
  // waitMs, whichever comes first) so the server can start serving quickly
  // even when offline.
  async start({ waitMs = syncConfig.startupWaitMs } = {}) {
    // Local testing: TURSO_DATABASE_URL=file:/path/hub.db uses the Node
    // libSQL client (the web client used for Turso speaks HTTP only).
    if (this.resolveCredentials().url.startsWith('file:') && this.createClient === createClient) {
      this.createClient = (await import('@libsql/client')).createClient;
    }
    if (!this.connect()) return { enabled: false };
    this.timer = setInterval(() => this.sync().catch(() => {}), syncConfig.intervalSeconds * 1000);
    this.timer.unref?.();
    const first = this.sync().catch(() => {});
    await Promise.race([first, new Promise((r) => setTimeout(r, waitMs).unref?.())]);
    return { enabled: true, bootstrapped: this.isBootstrapped() };
  }

  // Debounced push after local writes (wired to every mutating API request).
  // An earlier deadline is never pushed back, so a chat message (250 ms)
  // isn't delayed by the generic 1.5 s debounce that follows it.
  schedulePush(delayMs = 1500) {
    if (!this.client) return;
    const due = Date.now() + delayMs;
    if (this.pushTimer && this.pushDue && this.pushDue <= due) return;
    clearTimeout(this.pushTimer);
    this.pushDue = due;
    this.pushTimer = setTimeout(() => {
      this.pushTimer = null;
      this.pushDue = null;
      this.sync().catch(() => {});
    }, delayMs);
    this.pushTimer.unref?.();
  }

  // Called while someone has a chat open: pulls from Turso every few seconds
  // instead of waiting for the regular interval.
  nudge(minGapMs = 3000) {
    if (!this.client || this.running) return;
    const t = Date.now();
    if (this.lastNudge && t - this.lastNudge < minGapMs) return;
    this.lastNudge = t;
    this.sync().catch(() => {});
  }

  // Makes sure everything written so far is uploaded: waits for a run that
  // may have started before the caller's change, then runs once more.
  // Callers arriving together share that second run.
  async flush() {
    if (!this.client) return { skipped: true };
    if (this.running) await this.running.catch(() => {});
    return this.sync();
  }

  // One full cycle; concurrent callers share the in-flight run.
  sync() {
    if (!this.client) return Promise.resolve({ skipped: true });
    if (this.running) return this.running;
    this.running = (async () => {
      try {
        await this.bootstrap();
        // Once per connection: add tables/columns from newer local migrations
        // (e.g. users.username) before pushing rows that use them.
        if (!this.schemaChecked) {
          this.refreshTables();
          await this.ensureRemoteSchema();
          this.schemaChecked = true;
        }
        const pushed = await this.push();
        const pulled = await this.pull();
        this.status.lastError = null;
        this.status.consecutiveFailures = 0;
        return { pushed, pulled };
      } catch (err) {
        this.status.lastError = err.message || String(err);
        this.status.lastErrorAt = new Date().toISOString();
        this.status.consecutiveFailures += 1;
        if (this.status.consecutiveFailures === 1 || this.status.consecutiveFailures % 30 === 0) {
          console.warn(`[sync] ${this.status.lastError}`);
        }
        throw err;
      } finally {
        this.running = null;
      }
    })();
    return this.running;
  }

  // Makes sure every permanent table (and every column) exists in Turso.
  async ensureRemoteSchema() {
    const stmts = [
      `CREATE TABLE IF NOT EXISTS _changes (
        seq INTEGER PRIMARY KEY AUTOINCREMENT,
        tbl TEXT NOT NULL, pk TEXT NOT NULL, op TEXT NOT NULL,
        origin TEXT NOT NULL, changed_at TEXT NOT NULL
      )`,
      'CREATE INDEX IF NOT EXISTS idx_changes_row ON _changes(tbl, pk)'
    ];
    for (const t of this.tables.values()) {
      const cols = t.columns.map((c) => `${qi(c.name)} ${c.type}`.trim()).join(', ');
      stmts.push(`CREATE TABLE IF NOT EXISTS ${qi(t.name)} (${cols}, PRIMARY KEY (${qi(t.pk)}))`);
    }
    await this.client.batch(stmts, 'write');

    // Add columns introduced by newer local migrations.
    const alters = [];
    for (const t of this.tables.values()) {
      const rs = await this.client.execute({ sql: 'SELECT name FROM pragma_table_info(?)', args: [t.name] });
      const remoteCols = new Set(rs.rows.map((r) => r[0]));
      for (const c of t.columns) {
        if (!remoteCols.has(c.name)) alters.push(`ALTER TABLE ${qi(t.name)} ADD COLUMN ${qi(c.name)} ${c.type}`.trim());
      }
    }
    if (alters.length) await this.client.batch(alters, 'write');
  }

  async bootstrap() {
    if (this.isBootstrapped()) return;
    this.refreshTables();
    await this.ensureRemoteSchema();

    const maxRs = await this.client.execute('SELECT COALESCE(MAX(seq), 0) FROM _changes');
    const remoteMaxSeq = Number(maxRs.rows[0][0]);
    // The default officer accounts a new desktop creates for itself don't count
    // as data: the cloud's own officer accounts replace them.
    const seeded = seededDefaultUserIds();
    const localUsers = db.prepare('SELECT COUNT(*) AS c FROM users').get().c - seeded.length;

    meta.set('last_pulled_seq', 0);
    if (localUsers === 0 && remoteMaxSeq > 0) {
      // New device / fresh web server: copy the cloud data down first.
      if (seeded.length) dropSeededDefaultUsers();
      await this.fullPull();
      meta.set('last_pulled_seq', remoteMaxSeq);
    } else {
      // Existing local data: queue a snapshot of everything for upload. Remote
      // rows from other devices are merged by the normal pull that follows.
      db.transaction(() => {
        for (const t of this.tables.values()) {
          db.prepare(`INSERT INTO _sync_outbox (tbl, pk, op) SELECT ?, ${qi(t.pk)}, 'upsert' FROM ${qi(t.name)}`).run(t.name);
        }
      })();
    }
    meta.set('bootstrapped_url', this.url);
    console.log(`[sync] connected to ${maskUrl(this.url)} (${localUsers === 0 && remoteMaxSeq > 0 ? 'downloaded cloud data' : 'uploading local data'})`);
  }

  async fullPull() {
    let total = 0;
    for (const t of this.tables.values()) {
      const localCols = new Set(t.columns.map((c) => c.name));
      const size = hasBlob(t) ? BLOB_FETCH_CHUNK : PULL_BATCH;
      for (let offset = 0; ; offset += size) {
        const rs = await this.client.execute({
          sql: `SELECT * FROM ${qi(t.name)} ORDER BY rowid LIMIT ? OFFSET ?`,
          args: [size, offset]
        });
        const rows = rowsToObjects(rs);
        if (!rows.length) break;
        applyingRemote(() => {
          for (const row of rows) this.upsertLocal(t, row, localCols);
        });
        total += rows.length;
        if (rows.length < size) break;
      }
    }
    this.status.pulledTotal += total;
    this.status.lastPullAt = new Date().toISOString();
    return total;
  }

  upsertLocal(t, row, localCols) {
    const cols = Object.keys(row).filter((c) => localCols.has(c));
    if (!cols.length) return;
    db.prepare(`INSERT OR REPLACE INTO ${qi(t.name)} (${cols.map(qi).join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`)
      .run(...cols.map((c) => row[c]));
  }

  async push() {
    let pushed = 0;
    for (let guard = 0; guard < 1000; guard++) {
      const entries = db.prepare('SELECT * FROM _sync_outbox ORDER BY seq LIMIT ?').all(PUSH_BATCH);
      if (!entries.length) break;
      const maxSeq = entries[entries.length - 1].seq;

      // Collapse to the latest state per row.
      const latest = new Map();
      for (const e of entries) latest.set(`${e.tbl}\u0000${e.pk}`, e);

      const now = new Date().toISOString();
      const origin = this.deviceId;
      const stmts = [];
      for (const e of latest.values()) {
        const t = this.tables.get(e.tbl);
        if (!t) continue;
        const row = db.prepare(`SELECT * FROM ${qi(t.name)} WHERE ${qi(t.pk)} = ?`).get(e.pk);
        if (row) {
          const cols = Object.keys(row);
          const updates = cols.filter((c) => c !== t.pk).map((c) => `${qi(c)} = excluded.${qi(c)}`);
          stmts.push({
            sql: `INSERT INTO ${qi(t.name)} (${cols.map(qi).join(', ')}) VALUES (${cols.map(() => '?').join(', ')})
                  ON CONFLICT(${qi(t.pk)}) DO ${updates.length ? `UPDATE SET ${updates.join(', ')}` : 'NOTHING'}`,
            args: cols.map((c) => row[c])
          });
        } else {
          stmts.push({ sql: `DELETE FROM ${qi(t.name)} WHERE ${qi(t.pk)} = ?`, args: [e.pk] });
        }
        stmts.push({
          sql: 'INSERT INTO _changes (tbl, pk, op, origin, changed_at) VALUES (?, ?, ?, ?, ?)',
          args: [t.name, String(e.pk), row ? 'upsert' : 'delete', origin, now]
        });
      }

      // Rows with file data are large: send them in batches of a few MB.
      // (Each row travels with its _changes entry, and re-sending is harmless.)
      let part = [];
      let bytes = 0;
      for (let i = 0; i < stmts.length; i += 2) {
        const size = stmts[i].args.reduce((n, a) => n + (Buffer.isBuffer(a) || a instanceof Uint8Array ? a.length : String(a ?? '').length), 0);
        if (part.length && bytes + size > PUSH_BYTES) {
          await this.client.batch(part, 'write');
          part = [];
          bytes = 0;
        }
        part.push(stmts[i], stmts[i + 1]);
        bytes += size;
      }
      if (part.length) await this.client.batch(part, 'write');
      db.prepare('DELETE FROM _sync_outbox WHERE seq <= ?').run(maxSeq);
      pushed += latest.size;
    }
    if (pushed) {
      this.status.pushedTotal += pushed;
    }
    this.status.lastPushAt = new Date().toISOString();
    return pushed;
  }

  async pull() {
    let pulled = 0;
    for (let guard = 0; guard < 1000; guard++) {
      const since = Number(meta.get('last_pulled_seq') || 0);
      const rs = await this.client.execute({
        sql: 'SELECT seq, tbl, pk FROM _changes WHERE seq > ? AND origin != ? ORDER BY seq LIMIT ?',
        args: [since, this.deviceId, PULL_BATCH]
      });
      if (!rs.rows.length) break;
      const maxSeq = Number(rs.rows[rs.rows.length - 1][0]);

      // Rows touched, grouped by table.
      const byTable = new Map();
      for (const row of rs.rows) {
        const tbl = row[1];
        const pk = row[2];
        if (!this.tables.has(tbl)) continue;
        if (!byTable.has(tbl)) byTable.set(tbl, new Set());
        byTable.get(tbl).add(String(pk));
      }

      // The current mirror row is the truth: present → upsert, absent → delete.
      const current = new Map();
      for (const [tbl, pks] of byTable) {
        const t = this.tables.get(tbl);
        const found = new Map();
        for (const part of chunk([...pks], hasBlob(t) ? BLOB_FETCH_CHUNK : FETCH_CHUNK)) {
          const res = await this.client.execute({
            sql: `SELECT * FROM ${qi(tbl)} WHERE ${qi(t.pk)} IN (${part.map(() => '?').join(', ')})`,
            args: part
          });
          for (const row of rowsToObjects(res)) found.set(String(row[t.pk]), row);
        }
        current.set(tbl, { pks, found });
      }

      applyingRemote(() => {
        const pending = new Set(db.prepare('SELECT tbl, pk FROM _sync_outbox').all().map((r) => `${r.tbl}\u0000${r.pk}`));
        for (const [tbl, { pks, found }] of current) {
          const t = this.tables.get(tbl);
          const localCols = new Set(t.columns.map((c) => c.name));
          for (const pk of pks) {
            if (pending.has(`${tbl}\u0000${pk}`)) continue; // local edit wins; it will be pushed
            const row = found.get(pk);
            if (row) this.upsertLocal(t, row, localCols);
            else db.prepare(`DELETE FROM ${qi(tbl)} WHERE ${qi(t.pk)} = ?`).run(pk);
            pulled += 1;
          }
        }
        meta.set('last_pulled_seq', maxSeq);
      });

      if (rs.rows.length < PULL_BATCH) break;
    }
    this.status.pulledTotal += pulled;
    this.status.lastPullAt = new Date().toISOString();
    return pulled;
  }

  // Validates credentials without saving them.
  async test(url, authToken) {
    // file: URLs (tests only) need the Node client instead of the web one.
    if (String(url).startsWith('file:') && this.createClient === createClient) {
      this.createClient = (await import('@libsql/client')).createClient;
    }
    const client = this.createClient({ url, authToken: authToken || undefined });
    try {
      await client.execute('SELECT 1');
    } finally {
      client.close();
    }
  }

  async configure({ url, authToken }) {
    if (syncConfig.url) throw new Error('Cloud sync is configured by environment variables on this server.');
    await this.test(url, authToken);
    meta.set('turso_url', url);
    meta.set('turso_token', authToken || '');
    return this.start({ waitMs: 20000 });
  }

  disable() {
    if (syncConfig.url) throw new Error('Cloud sync is configured by environment variables on this server.');
    this.disconnect();
    meta.del('turso_url');
    meta.del('turso_token');
    meta.del('bootstrapped_url');
    // Leftover outbox entries are dropped; a later reconnect re-uploads a full snapshot.
    db.prepare('DELETE FROM _sync_outbox').run();
  }

  getStatus() {
    const pending = db.prepare('SELECT COUNT(*) AS c FROM _sync_outbox').get().c;
    return {
      enabled: !!this.client,
      source: this.source,
      url: maskUrl(this.url),
      deviceId: this.deviceId,
      bootstrapped: this.isBootstrapped(),
      syncing: !!this.running,
      pending,
      intervalSeconds: syncConfig.intervalSeconds,
      tables: [...this.tables.keys()],
      ...this.status,
      online: !!this.client && this.status.consecutiveFailures === 0 && !!this.status.lastPullAt
    };
  }
}

export const tursoSync = new TursoSync();
