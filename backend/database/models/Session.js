import { db } from '../db.js';
import { v4 as uuid } from 'uuid';

// Philippine Standard Time is a fixed UTC+8 offset (no DST). We compute
// "now" manually instead of relying on SQLite's datetime('now'), because
// that returns UTC and would drift 8 hours from the PH wall-clock time
// implied by `scheduled_start` (which comes straight from a
// <input type="datetime-local"> in the browser — already PH local time).
// Format matches the "YYYY-MM-DDTHH:MM..." shape scheduled_start is stored
// in, so both columns stay comparable and parse the same way on the frontend.
export function nowPH() {
  const phMs = Date.now() + 8 * 60 * 60 * 1000;
  const d = new Date(phMs);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}

export const Session = {
  findAll() {
    return db.prepare('SELECT * FROM sessions ORDER BY scheduled_start DESC').all();
  },
  findById(id) {
    return db.prepare('SELECT * FROM sessions WHERE id = ?').get(id);
  },
  create({
    name, description = null, scheduledStart, timeInStart, timeInEnd, timeOutStart, timeOutEnd, createdBy,
    latePenaltyAmount = null, absentPenaltyAmount = null, location = null
  }) {
    const id = uuid();
    db.prepare(`
      INSERT INTO sessions (
        id, name, description, scheduled_start, time_in_start, time_in_end, time_out_start, time_out_end, created_by,
        late_penalty_amount, absent_penalty_amount, location
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, name, description, scheduledStart, timeInStart, timeInEnd, timeOutStart, timeOutEnd, createdBy,
      latePenaltyAmount, absentPenaltyAmount, location
    );
    return this.findById(id);
  },
  // Lets an admin update a session's default Late/Absent fees after the
  // fact (e.g. via the session "manage" page), without touching its schedule.
  updatePenaltyAmounts(id, { latePenaltyAmount, absentPenaltyAmount } = {}) {
    const existing = this.findById(id);
    if (!existing) return null;
    db.prepare(`
      UPDATE sessions SET late_penalty_amount = ?, absent_penalty_amount = ? WHERE id = ?
    `).run(
      latePenaltyAmount !== undefined ? latePenaltyAmount : existing.late_penalty_amount,
      absentPenaltyAmount !== undefined ? absentPenaltyAmount : existing.absent_penalty_amount,
      id
    );
    return this.findById(id);
  },
  // Updates a session's schedule/details. Only provided fields are changed;
  // anything omitted keeps its current value (same partial-input pattern as
  // updatePenaltyAmounts, so an edit modal can send just what it touches).
  update(id, {
    name, description, scheduledStart, timeInStart, timeInEnd, timeOutStart, timeOutEnd,
    latePenaltyAmount, absentPenaltyAmount, location
  } = {}) {
    const existing = this.findById(id);
    if (!existing) return null;
    db.prepare(`
      UPDATE sessions SET
        name = ?,
        description = ?,
        scheduled_start = ?,
        time_in_start = ?,
        time_in_end = ?,
        time_out_start = ?,
        time_out_end = ?,
        late_penalty_amount = ?,
        absent_penalty_amount = ?,
        location = ?
      WHERE id = ?
    `).run(
      name !== undefined ? name : existing.name,
      description !== undefined ? description : existing.description,
      scheduledStart !== undefined ? scheduledStart : existing.scheduled_start,
      timeInStart !== undefined ? timeInStart : existing.time_in_start,
      timeInEnd !== undefined ? timeInEnd : existing.time_in_end,
      timeOutStart !== undefined ? timeOutStart : existing.time_out_start,
      timeOutEnd !== undefined ? timeOutEnd : existing.time_out_end,
      latePenaltyAmount !== undefined ? latePenaltyAmount : existing.late_penalty_amount,
      absentPenaltyAmount !== undefined ? absentPenaltyAmount : existing.absent_penalty_amount,
      location !== undefined ? location : existing.location,
      id
    );
    return this.findById(id);
  },
  // Destructive: removes one session and everything that hangs off it.
  // Sessions are referenced by attendance, penalties (whose own
  // payments cascade), and archives, so we turn FK enforcement off for just
  // this operation, clear each known relation, then turn it back on (same
  // pattern as deleteAll).
  deleteById(id) {
    const existing = this.findById(id);
    if (!existing) return null;
    db.prepare('PRAGMA foreign_keys = OFF').run();
    try {
      const penaltyIds = db.prepare('SELECT id FROM penalties WHERE session_id = ? OR attendance_id IN (SELECT id FROM attendance WHERE session_id = ?)')
        .all(id, id)
        .map((p) => p.id);
      const placeholders = penaltyIds.map(() => '?').join(',');
      if (placeholders) {
        db.prepare(`DELETE FROM payments WHERE penalty_id IN (${placeholders})`).run(...penaltyIds);
      }
      db.prepare('DELETE FROM penalties WHERE session_id = ? OR attendance_id IN (SELECT id FROM attendance WHERE session_id = ?)').run(id, id);
      db.prepare('DELETE FROM attendance WHERE session_id = ?').run(id);
      db.prepare('DELETE FROM archives WHERE session_id = ?').run(id);
      db.prepare('DELETE FROM sessions WHERE id = ?').run(id);
    } catch (err) {
      try { db.prepare('DELETE FROM sessions WHERE id = ?').run(id); } catch { /* best-effort */ }
      throw err;
    } finally {
      db.prepare('PRAGMA foreign_keys = ON').run();
    }
    return existing;
  },
  open(id) {
    db.prepare(`UPDATE sessions SET status = 'open', opened_at = ? WHERE id = ?`).run(nowPH(), id);
    return this.findById(id);
  },
  close(id) {
    db.prepare(`UPDATE sessions SET status = 'closed', closed_at = ? WHERE id = ?`).run(nowPH(), id);
    return this.findById(id);
  },
  // Destructive: wipes every session and everything that hangs off it.
  // We don't actually know the full dependency graph (there's at least
  // penalties -> session_id/attendance_id, attendance -> session_id, and
  // likely a payments table -> penalty_id on top of that), so rather than
  // hard-coding a delete order that might miss a table, we turn off FK
  // enforcement for just this operation, wipe the known tables, then turn
  // it back on. No undo.
  deleteAll() {
    db.prepare('PRAGMA foreign_keys = OFF').run();
    try {
      db.prepare('DELETE FROM payments').run();
    } catch { /* no payments table, or already empty — fine either way */ }
    db.prepare('DELETE FROM penalties').run();
    db.prepare('DELETE FROM attendance').run();
    const result = db.prepare('DELETE FROM sessions').run();
    db.prepare('PRAGMA foreign_keys = ON').run();
    return { deleted: result.changes };
  }
};