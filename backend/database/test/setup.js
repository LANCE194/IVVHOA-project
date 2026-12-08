import { db, runMigrations } from '../db.js';
import { tursoSync } from '../sync/tursoSync.js';

runMigrations();
tursoSync.init(); // capture triggers, exactly like server start

export { db };
