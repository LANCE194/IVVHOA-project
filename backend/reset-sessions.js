// One-off script: deletes every row in the sessions table.
// Run once from your project root: node reset-sessions.js
import { Session } from './database/models/Session.js'; // adjust path to match your project

const result = Session.deleteAll();
console.log(`Deleted ${result.deleted} session(s).`);