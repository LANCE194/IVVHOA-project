import { db } from '../database/db.js';
import { User } from '../database/models/User.js';
import { hashPassword } from './authService.js';
import { setupAllowedHere } from './portal.js';

// The HOA's standard officer accounts. Every new officers' installation starts
// with them (no setup screen, no temporary password), so the president,
// secretary and treasurer can sign in right away. Only bcrypt hashes are kept
// here: the passwords themselves are handed to the officers, never published.
// Put the accounts back to these with
//   npm run reset-default-officers --prefix backend
// A password changed later (Change my password / Settings → User Accounts) is
// kept; these are only used when an installation is new or reset.
// DEFAULT_OFFICER_PASSWORD_PRESIDENT / _SECRETARY / _TREASURER override the
// passwords (e.g. tests, or another HOA). DEFAULT_OFFICER_ACCOUNTS=false brings
// back the first-run setup screen instead.
export const DEFAULT_OFFICERS = [
  { username: 'president', role: 'admin', fullName: 'President', envKey: 'DEFAULT_OFFICER_PASSWORD_PRESIDENT',
    passwordHash: '$2a$12$xdGwDvvCSAxfGt2m43cyQ.zKEuzwiYuz3y18gHwS7k2DtXKXtseua' },
  { username: 'secretary', role: 'secretary', fullName: 'Secretary', envKey: 'DEFAULT_OFFICER_PASSWORD_SECRETARY',
    passwordHash: '$2a$12$p7KS9zmWZsqsGtEtjCB1Eu6AeyMFRk7T5ByMsmkuvRvwD/7wx/.TS' },
  { username: 'treasurer', role: 'treasurer', fullName: 'Treasurer', envKey: 'DEFAULT_OFFICER_PASSWORD_TREASURER',
    passwordHash: '$2a$12$/sAH7jasVZwGnxz2LtZh3Od2GY.z8U8VDovI6Ez/80aStyUPFKyyW' }
];

function defaultHash(d) {
  const override = process.env[d.envKey];
  return override ? hashPassword(override) : d.passwordHash;
}

const SEEDED_KEY = 'seeded_default_users';

export const defaultAccountsEnabled = () => process.env.DEFAULT_OFFICER_ACCOUNTS !== 'false';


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
// Only a brand-new (empty) installation gets the accounts: deleting one later
// is respected.
export function ensureDefaultOfficerAccounts({ waitingForCloud = false, cloudConnected = false } = {}) {
  if (!defaultAccountsEnabled() || !setupAllowedHere() || waitingForCloud) return { skipped: true };
  if (User.count() > 0) return { created: [] };
  const create = () => DEFAULT_OFFICERS.map((d) => {
    const taken = User.findByUsername(d.username);
    if (taken) return taken.id;
    return User.create({ username: d.username, passwordHash: defaultHash(d), role: d.role, fullName: d.fullName }).id;
  });
  if (cloudConnected) {
    create();
  } else {
    // Brand-new, not linked to the cloud yet: kept local until this device
    // joins an empty cloud database (or replaced by the cloud's accounts).
    const ids = withoutSyncCapture(create);
    if (syncMetaReady()) {
      db.prepare('INSERT OR REPLACE INTO _sync_meta (key, value) VALUES (?, ?)').run(SEEDED_KEY, JSON.stringify(ids));
    }
  }
  return { created: DEFAULT_OFFICERS.map((d) => d.username) };
}

// Puts the three officer accounts back to the default username, password and
// role (creating any that are missing), unlocks and re-activates them, and
// makes sure no password change is demanded.
export function resetDefaultOfficerAccounts() {
  const report = [];
  for (const d of DEFAULT_OFFICERS) {
    const existing = User.findByUsername(d.username);
    if (existing) {
      User.updatePassword(existing.id, defaultHash(d), { mustChange: false });
      User.update(existing.id, { role: d.role, isActive: true });
      User.resetFailedAttempts(existing.id);
      report.push({ username: d.username, role: d.role, action: 'reset' });
    } else {
      User.create({ username: d.username, passwordHash: defaultHash(d), role: d.role, fullName: d.fullName });
      report.push({ username: d.username, role: d.role, action: 'created' });
    }
  }
  return report;
}
