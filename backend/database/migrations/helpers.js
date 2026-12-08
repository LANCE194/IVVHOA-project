export function columnNames(db, table) {
  return new Set(db.prepare(`PRAGMA table_info("${table}")`).all().map((c) => c.name));
}

export function addColumnIfMissing(db, table, column, definition) {
  if (!columnNames(db, table).has(column)) {
    db.exec(`ALTER TABLE "${table}" ADD COLUMN "${column}" ${definition}`);
  }
}
