import bcrypt from 'bcryptjs';
import { addColumnIfMissing } from './helpers.js';

// The old seed created three accounts with passwords printed in the README.
// Any account still using one of them must pick a new password at next login.
const LEGACY_DEFAULT_PASSWORDS = ['ChangeMe123!', 'Treasurer123!', 'Secretary123!'];

export function up(db) {
  addColumnIfMissing(db, 'users', 'full_name', 'TEXT');
  addColumnIfMissing(db, 'users', 'must_change_password', 'INTEGER NOT NULL DEFAULT 0');
  addColumnIfMissing(db, 'users', 'last_login_at', 'TEXT');

  flagLegacyDefaultPasswords(db);
  db.exec('CREATE INDEX IF NOT EXISTS idx_users_member ON users(member_id)');
}

// Also used when importing a database from an older version.
// Since 1.3 the default officer passwords are kept on purpose
// (DEFAULT_OFFICER_ACCOUNTS, on by default), so nothing is flagged then.
export function flagLegacyDefaultPasswords(db) {
  if (process.env.DEFAULT_OFFICER_ACCOUNTS !== 'false') return 0;
  const users = db.prepare("SELECT id, password_hash FROM users WHERE email LIKE '%@ivgva.local'").all();
  const flag = db.prepare('UPDATE users SET must_change_password = 1 WHERE id = ?');
  let flagged = 0;
  for (const u of users) {
    if (LEGACY_DEFAULT_PASSWORDS.some((pw) => bcrypt.compareSync(pw, u.password_hash))) {
      flag.run(u.id);
      flagged += 1;
    }
  }
  return flagged;
}
