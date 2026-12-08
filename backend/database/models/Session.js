import { db } from '../db.js';
import { randomUUID as uuid } from 'crypto';
import { nowPH } from '../../utils/time.js';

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
  // Destructive: removes one session and everything that hangs off it
  // (attendance, guests, penalties and their payments, archive entries),
  // atomically.
  deleteById(id) {
    const existing = this.findById(id);
    if (!existing) return null;
    db.transaction(() => {
      const penaltyFilter = 'session_id = ? OR attendance_id IN (SELECT id FROM attendance WHERE session_id = ?)';
      db.prepare(`DELETE FROM payments WHERE penalty_id IN (SELECT id FROM penalties WHERE ${penaltyFilter})`).run(id, id);
      db.prepare(`DELETE FROM penalties WHERE ${penaltyFilter}`).run(id, id);
      db.prepare('DELETE FROM attendance WHERE session_id = ?').run(id);
      db.prepare('DELETE FROM guests WHERE session_id = ?').run(id);
      db.prepare('DELETE FROM archives WHERE session_id = ?').run(id);
      db.prepare('DELETE FROM sessions WHERE id = ?').run(id);
    })();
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
  // Manual penalties that were never tied to a session are kept. No undo.
  deleteAll() {
    return db.transaction(() => {
      const sessionPenalties = 'session_id IS NOT NULL OR attendance_id IS NOT NULL';
      db.prepare(`DELETE FROM payments WHERE penalty_id IN (SELECT id FROM penalties WHERE ${sessionPenalties})`).run();
      db.prepare(`DELETE FROM penalties WHERE ${sessionPenalties}`).run();
      db.prepare('DELETE FROM attendance').run();
      db.prepare('DELETE FROM guests').run();
      db.prepare('DELETE FROM archives').run();
      const result = db.prepare('DELETE FROM sessions').run();
      return { deleted: result.changes };
    })();
  }
};