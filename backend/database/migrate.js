import { db, runMigrations } from './db.js';
import { seedDefaultAccounts, seedMembers } from './seed.js';

runMigrations();
console.log('✓ Schema applied');

seedDefaultAccounts();
seedMembers();

console.log('Migration complete.');
