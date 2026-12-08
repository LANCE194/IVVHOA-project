import { db } from '../db.js';
import { randomUUID as uuid } from 'crypto';

// Returns [{ table, column }] for every table that has a foreign key
// column pointing directly at `targetTable`'s primary key.
function findChildTables(targetTable) {
  const tables = db.prepare(`
    SELECT name FROM sqlite_master WHERE type = 'table' AND name != ?
  `).all(targetTable).filter(({ name }) => !name.startsWith('sqlite_') && !name.startsWith('_'));

  const children = [];
  for (const { name } of tables) {
    const fks = db.prepare(`PRAGMA foreign_key_list(${name})`).all();
    for (const fk of fks) {
      if (fk.table === targetTable) {
        children.push({ table: name, column: fk.from });
      }
    }
  }
  return children;
}

// Recursively deletes every row — in every table, at any depth — that is
// tied directly or transitively to the rows matched by `whereClause` in
// `table`, then deletes those rows themselves last.
//
// This is needed because some tables are two (or more) FK-hops away from
// members — e.g. `payments` references `penalties`, which references
// `members`. Deleting a member's `penalties` rows before deleting the
// `payments` rows that point at them throws the exact same
// "FOREIGN KEY constraint failed" error, just one level removed from the
// members/qr_codes cycle. Walking the graph recursively (instead of only
// checking tables that reference `members` directly) handles any chain
// length without needing to hardcode table names.
function cascadeDelete(table, whereClause, params) {
  for (const child of findChildTables(table)) {
    const childWhere = `${child.column} IN (SELECT id FROM ${table} WHERE ${whereClause})`;
    cascadeDelete(child.table, childWhere, params);
  }
  db.prepare(`DELETE FROM ${table} WHERE ${whereClause}`).run(...params);
}

export const Member = {
  findAll() {
    return db.prepare('SELECT * FROM members ORDER BY full_name ASC').all();
  },
  findById(id) {
    return db.prepare('SELECT * FROM members WHERE id = ?').get(id);
  },
  findByQrValue(codeValue) {
    return db.prepare(`
      SELECT m.* FROM members m
      JOIN qr_codes q ON q.member_id = m.id
      WHERE q.code_value = ? AND q.is_active = 1
    `).get(codeValue);
  },
  create({ fullName, address = null, phone = null, email = null, householdId = null, proxyName = null }) {
    const id = uuid();
    db.prepare(`
      INSERT INTO members (id, full_name, address, phone, email, household_id, proxy_name)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(id, fullName, address, phone, email, householdId, proxyName);
    return this.findById(id);
  },
  update(id, fields) {
    const allowed = ['full_name', 'address', 'phone', 'email', 'household_id', 'status', 'qr_code_id', 'proxy_name'];
    const sets = [];
    const values = [];
    for (const key of allowed) {
      if (key in fields) {
        sets.push(`${key} = ?`);
        values.push(fields[key]);
      }
    }
    if (!sets.length) return this.findById(id);
    values.push(id);
    db.prepare(`UPDATE members SET ${sets.join(', ')}, updated_at = datetime('now') WHERE id = ?`)
      .run(...values);
    return this.findById(id);
  },
  remove(id) {
    return db.transaction(() => this._remove(id))();
  },
  _remove(id) {
    // Login accounts aren't FK-linked to members; unlink and disable them.
    db.prepare(`UPDATE users SET member_id = NULL, is_active = 0, updated_at = datetime('now')
                WHERE member_id = ? AND role = 'member'`).run(id);
    // members.qr_code_id points at qr_codes.id, while qr_codes.member_id
    // points back at members.id — a circular FK pair. If we cascade into
    // qr_codes first (as a table referencing members), SQLite's
    // foreign_keys=ON will reject it because this member row still
    // references that qr_codes row via qr_code_id. Null it out first to
    // break the cycle before deleting any child rows.
    db.prepare('UPDATE members SET qr_code_id = NULL WHERE id = ?').run(id);

    for (const child of findChildTables('members')) {
      cascadeDelete(child.table, `${child.column} = ?`, [id]);
    }
    db.prepare('DELETE FROM members WHERE id = ?').run(id);
  },
  // Same idea as remove(), but for every member at once. Break the
  // members<->qr_codes cycle for all rows first, then cascade-delete each
  // child table's rows for the whole members set (not just one id), then
  // wipe members itself. No undo.
  deleteAll() {
    return db.transaction(() => this._deleteAll())();
  },
  _deleteAll() {
    db.prepare(`UPDATE users SET member_id = NULL, is_active = 0, updated_at = datetime('now')
                WHERE member_id IS NOT NULL AND role = 'member'`).run();
    db.prepare('UPDATE members SET qr_code_id = NULL').run();

    for (const child of findChildTables('members')) {
      cascadeDelete(child.table, `${child.column} IN (SELECT id FROM members)`, []);
    }
    const result = db.prepare('DELETE FROM members').run();
    return { deleted: result.changes };
  }
};