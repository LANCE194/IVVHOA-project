import { db } from '../database/db.js';
import { nowPH } from '../database/models/Session.js';
import { AuditLog } from '../database/models/AuditLog.js';
import { penaltyEngine } from './penaltyEngine.js';

const DEFAULT_INTERVAL_MS = 60_000;

export const scheduler = {
  _intervalId: null,

  checkAndAutoOpenSessions() {
    const currentPH = nowPH();
    const sessions = db.prepare(
      "SELECT id, name FROM sessions WHERE status = 'pending' AND scheduled_start <= ?"
    ).all(currentPH);

    for (const session of sessions) {
      db.prepare("UPDATE sessions SET status = 'open', opened_at = ? WHERE id = ?").run(
        currentPH,
        session.id
      );
      AuditLog.record({
        userId: null,
        action: 'session_auto_open',
        targetType: 'session',
        targetId: session.id,
        details: { session_name: session.name }
      });
    }

    return sessions.length;
  },

  // Mirrors the manual close path (routes/sessions.js POST /:id/close): a
  // session still 'open' once its scheduled end has passed gets flipped to
  // 'closed', its absentees charged, and an audit entry recorded.
  //
  // The schema stores the event's end as a time-of-day string (time_out_end,
  // e.g. "17:00") separate from the datetime scheduled_start, so we synthesize
  // the event end by taking the DATE part of scheduled_start and appending the
  // time_out_end clock time. This is approximate for events that run past
  // midnight (the end would land on scheduled_start's day), which we accept.
  // Sessions without a time_out_end are left open rather than guessed at.
  checkAndAutoCloseSessions() {
    const currentPH = nowPH();
    const sessions = db.prepare(`
      SELECT id, name, scheduled_start, time_out_end
      FROM sessions
      WHERE status = 'open'
        AND time_out_end IS NOT NULL
    `).all();

    const closed = [];
    for (const session of sessions) {
      // "YYYY-MM-DD" + "T" + "HH:MM" -> a datetime comparable with nowPH()
      const end = `${session.scheduled_start.slice(0, 10)}T${session.time_out_end}`;
      if (end > currentPH) continue; // event not over yet

      db.prepare("UPDATE sessions SET status = 'closed', closed_at = ? WHERE id = ?").run(
        currentPH,
        session.id
      );
      penaltyEngine.chargeAbsenteesForSession(session.id);
      AuditLog.record({
        userId: null,
        action: 'session_auto_close',
        targetType: 'session',
        targetId: session.id,
        details: { session_name: session.name }
      });
      closed.push(session);
    }

    return closed.length;
  },

  start(intervalMs) {
    if (this._intervalId) this.stop();
    const interval = intervalMs || Number(process.env.SESSION_AUTO_TRANSITION_INTERVAL_MS) || DEFAULT_INTERVAL_MS;
    this._intervalId = setInterval(() => {
      try {
        const opened = this.checkAndAutoOpenSessions();
        const closed = this.checkAndAutoCloseSessions();
        if (opened > 0) console.log(`[scheduler] Auto-opened ${opened} session(s)`);
        if (closed > 0) console.log(`[scheduler] Auto-closed ${closed} session(s)`);
      } catch (err) {
        console.error('[scheduler] Error during auto-transition check:', err);
      }
    }, interval);
    console.log(`[scheduler] Auto-transition checker started (interval: ${interval}ms)`);
  },

  stop() {
    if (this._intervalId) {
      clearInterval(this._intervalId);
      this._intervalId = null;
      console.log('[scheduler] Auto-transition checker stopped');
    }
  }
};