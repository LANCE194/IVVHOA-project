// One-off push/pull with Turso (uses TURSO_DATABASE_URL / TURSO_AUTH_TOKEN
// or the credentials saved from Settings → Cloud Sync).
import { runMigrations } from '../database/db.js';
import { tursoSync } from '../database/sync/tursoSync.js';

runMigrations();
tursoSync.init();
if (!tursoSync.connect()) {
  console.error('Turso is not configured.');
  process.exit(1);
}
try {
  const result = await tursoSync.sync();
  console.log('Sync complete:', result, tursoSync.getStatus());
} catch (err) {
  console.error('Sync failed:', err.message);
  process.exitCode = 1;
} finally {
  tursoSync.disconnect();
}
