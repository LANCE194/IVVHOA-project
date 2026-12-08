import bcrypt from 'bcryptjs';
import { db } from '../database/db.js';
import { User } from '../database/models/User.js';
import { hashPassword } from './authService.js';
import { setupAllowedHere } from './portal.js';

// The HOA's standard officer accounts. Every officers' installation has them,
// so a new desktop is ready to use without a setup step, and anyone who
// forgets a password can be put back to these with
//   npm run reset-default-officers --prefix backend
// Passwords changed later (Settings → User Accounts or "Change my password")
// are kept: these are only used when an account is created or reset.
// Set DEFAULT_OFFICER_ACCOUNTS=false to use the first-run setup screen instead.
export const DEFAULT_OFFICERS = [
  { email: 'admin@ivgva.local', password: 'ChangeMe123!', role: 'admin', fullName: 'President' },
  { email: 'secretary@ivgva.local', password: 'Secretary123!', role: 'secretary', fullName: 'Secretary' },
  { email: 'treasurer@ivgva.local', password: 'Treasurer123!', role: 'treasurer', fullName: 'Treasurer' }
];

const SEEDED_KEY = 'seeded_default_users';

export const defaultAccountsEnabled = () => process.env.DEFAULT_OFFICER_ACCOUNTS !== 'false';

export function isDefaultPassword(email, passwordHash) {
  const def = DEFAULT_OFFICERS.find((d) => d.email === String(email || '').toLowerCase());
  return !!def && !!passwordHash && bcrypt.compareSync(def.password, passwordHash);
}

function syncMetaReady() {
  return !!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = '_sync_meta'").get();
}

// Runs fn without recording the changes for cloud upload.
function withoutSyncCapture(fn) {
  if (!syncMetaReady()) return db.transaction(fn)();
  return db.transaction(() => {
    db.prepare("INSERT OR REPLACE INTO _sync_meta (key, value) VALUES ('applying', '1')").run();
    try { return fn(); } finally {
      db.prepare("INSERT OR REPLACE INTO _sync_meta (key, value) VALUES ('applying', '0')").run();
    }
  })();
}

// Accounts this device created on its own while it had no data. If the device
// later connects to a cloud database that already has the officers, these are
// replaced by the real ones instead of being uploaded as duplicates.
export function seededDefaultUserIds() {
  if (!syncMetaReady()) return [];
  const raw = db.prepare('SELECT value FROM _sync_meta WHERE key = ?').get(SEEDED_KEY)?.value;
  let ids = [];
  try { ids = JSON.parse(raw || '[]'); } catch { ids = []; }
  return ids.filter((id) => db.prepare('SELECT 1 FROM users WHERE id = ?').get(id));
}

export function dropSeededDefaultUsers() {
  const ids = seededDefaultUserIds();
  if (!syncMetaReady()) return 0;
  withoutSyncCapture(() => {
    for (const id of ids) {
      db.prepare("DELETE FROM _sync_outbox WHERE tbl = 'users' AND pk = ?").run(id);
      db.prepare('DELETE FROM users WHERE id = ?').run(id);
    }
    db.prepare('DELETE FROM _sync_meta WHERE key = ?').run(SEEDED_KEY);
  });
  return ids.length;
}

// Called at startup on officers' installations (never on the member website).
// waitingForCloud: a device linked to Turso that hasn't downloaded yet must not
// create accounts that the cloud already has.
// cloudConnected: linked and already downloaded; an empty database then means
// the cloud is empty too, so the new accounts are uploaded like any change.
export function ensureDefaultOfficerAccounts({ waitingForCloud = false, cloudConnected = false } = {}) {
  if (!defaultAccountsEnabled() || !setupAllowedHere() || waitingForCloud) return { skipped: true };
  const report = { created: [], unflagged: [] };

  if (User.count() === 0 && !cloudConnected) {
    // Brand-new installation: create all three locally (uploaded only once
    // this device connects to an empty cloud database).
    const ids = withoutSyncCapture(() => DEFAULT_OFFICERS.map((d) => {
      const user = User.create({ email: d.email, passwordHash: hashPassword(d.password), role: d.role, fullName: d.fullName });
      report.created.push(d.email);
      return user.id;
    }));
    if (syncMetaReady()) {
      db.prepare('INSERT OR REPLACE INTO _sync_meta (key, value) VALUES (?, ?)').run(SEEDED_KEY, JSON.stringify(ids));
    }
    return report;
  }

  for (const d of DEFAULT_OFFICERS) {
    const existing = User.findByEmail(d.email);
    if (!existing) {
      User.create({ email: d.email, passwordHash: hashPassword(d.password), role: d.role, fullName: d.fullName });
      report.created.push(d.email);
    } else if (existing.must_change_password && isDefaultPassword(d.email, existing.password_hash)) {
      // Older versions forced these default passwords to be changed.
      User.updatePassword(existing.id, existing.password_hash, { mustChange: false });
      report.unflagged.push(d.email);
    }
  }
  return report;
}

// Puts the three officer accounts back to the default email, password and role
// (creating any that are missing), unlocks them and clears "must change password".
export function resetDefaultOfficerAccounts() {
  const report = [];
  for (const d of DEFAULT_OFFICERS) {
    const existing = User.findByEmail(d.email);
    if (existing) {
      User.updatePassword(existing.id, hashPassword(d.password), { mustChange: false });
      User.update(existing.id, { role: d.role, isActive: true });
      User.resetFailedAttempts(existing.id);
      report.push({ email: d.email, action: 'reset' });
    } else {
      User.create({ email: d.email, passwordHash: hashPassword(d.password), role: d.role, fullName: d.fullName });
      report.push({ email: d.email, action: 'created' });
    }
  }
  return report;
}
