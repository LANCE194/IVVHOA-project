// Puts the president, secretary and treasurer accounts back to their default
// logins (admin@ivgva.local, secretary@ivgva.local, treasurer@ivgva.local) and
// default passwords, unlocked and with no password change required.
// Close the desktop app first. Usage (from the project folder):
//   npm run reset-default-officers --prefix backend                  (repo database)
//   npm run reset-default-officers --prefix backend -- "C:\path\to\ivgva.db"
// The change syncs to the other computers through Turso like any other edit.
import path from 'path';

const target = process.argv[2];
if (target) process.env.DB_PATH = path.resolve(target);

const { runMigrations } = await import('../database/db.js');
const { tursoSync } = await import('../database/sync/tursoSync.js');
const { resetDefaultOfficerAccounts } = await import('../services/defaultAccounts.js');

runMigrations();
tursoSync.init(); // installs change capture so the reset is uploaded next time the app syncs
for (const r of resetDefaultOfficerAccounts()) {
  console.log(`${r.action.padEnd(7)} ${r.role.padEnd(9)} ${r.email}  (default password)`);
}
process.exit(0);
