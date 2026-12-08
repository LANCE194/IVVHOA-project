// Local-only change counter for the messenger. The triggers fire for local
// writes AND for rows applied by a Turso pull, so open chat windows refresh
// whichever installation the message came from. (Not named _sync_*, so the
// replication trigger installer leaves them alone.)
const COUNTED_TABLES = ['conversations', 'conversation_members', 'messages', 'message_files', 'message_reactions', 'message_hides'];

export function installMessengerTriggers(database) {
  database.exec("CREATE TABLE IF NOT EXISTS _messenger_state (key TEXT PRIMARY KEY, value INTEGER NOT NULL); INSERT OR IGNORE INTO _messenger_state (key, value) VALUES ('seq', 0);");
  for (const t of COUNTED_TABLES) {
    const exists = database.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(t);
    if (!exists) continue;
    for (const [suffix, event] of [['ai', 'INSERT'], ['au', 'UPDATE'], ['ad', 'DELETE']]) {
      database.exec(`CREATE TRIGGER IF NOT EXISTS "msgr_${suffix}_${t}" AFTER ${event} ON "${t}"
        BEGIN UPDATE _messenger_state SET value = value + 1 WHERE key = 'seq'; END;`);
    }
  }
}
