// Which tables hold permanent data (replicated to Turso) and which are
// local-only. Anything not listed in LOCAL_ONLY is permanent, so new tables
// added by future migrations are synced automatically.
export const LOCAL_ONLY = new Set([
  'schema_migrations',
  'temp_store',
  'password_resets',
  // Uploaded files stay on the computer that uploaded them, so their index does too.
  'archive_files'
]);

export function isInternal(name) {
  return name.startsWith('sqlite_') || name.startsWith('_');
}

export function listAllTables(db) {
  return db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all().map((r) => r.name);
}

// Tables the user owns (exportable/importable): excludes SQLite and sync
// bookkeeping, plus temporary data.
export function listDataTables(db) {
  return listAllTables(db).filter((t) => !isInternal(t) && !LOCAL_ONLY.has(t));
}

export function tableInfo(db, table) {
  const cols = db.prepare(`PRAGMA table_info("${table}")`).all();
  const pkCols = cols.filter((c) => c.pk > 0);
  return {
    name: table,
    columns: cols.map((c) => ({ name: c.name, type: c.type || '' })),
    pk: pkCols.length === 1 ? pkCols[0].name : null
  };
}

// Permanent tables that can be replicated (need a single-column primary key).
export function listSyncedTables(db) {
  return listDataTables(db).map((t) => tableInfo(db, t)).filter((t) => t.pk);
}

// (Re)creates the capture triggers. Called on every boot after migrations,
// because a migration that rebuilds a table drops its triggers.
export function installTriggers(db) {
  const synced = listSyncedTables(db);
  const guard = "(SELECT value FROM _sync_meta WHERE key = 'applying') = '0'";
  const existing = db.prepare("SELECT name FROM sqlite_master WHERE type = 'trigger' AND name LIKE '_sync_%'").all();

  db.transaction(() => {
    for (const { name } of existing) db.exec(`DROP TRIGGER IF EXISTS "${name}"`);
    for (const t of synced) {
      const q = `"${t.name}"`;
      const pk = `"${t.pk}"`;
      db.exec(`
        CREATE TRIGGER "_sync_ai_${t.name}" AFTER INSERT ON ${q} WHEN ${guard}
        BEGIN INSERT INTO _sync_outbox (tbl, pk, op) VALUES ('${t.name}', NEW.${pk}, 'upsert'); END;
        CREATE TRIGGER "_sync_au_${t.name}" AFTER UPDATE ON ${q} WHEN ${guard}
        BEGIN
          INSERT INTO _sync_outbox (tbl, pk, op) SELECT '${t.name}', OLD.${pk}, 'delete' WHERE OLD.${pk} IS NOT NEW.${pk};
          INSERT INTO _sync_outbox (tbl, pk, op) VALUES ('${t.name}', NEW.${pk}, 'upsert');
        END;
        CREATE TRIGGER "_sync_ad_${t.name}" AFTER DELETE ON ${q} WHEN ${guard}
        BEGIN INSERT INTO _sync_outbox (tbl, pk, op) VALUES ('${t.name}', OLD.${pk}, 'delete'); END;
      `);
    }
  })();
  return synced.map((t) => t.name);
}
