// Applies pending migrations without starting the server.
import { runMigrations } from '../database/db.js';
import { tursoSync } from '../database/sync/tursoSync.js';

const applied = runMigrations();
tursoSync.init();
console.log(applied.length ? `Applied: ${applied.join(', ')}` : 'Database is up to date.');
