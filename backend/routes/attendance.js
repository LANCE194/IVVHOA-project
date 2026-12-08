import { Router } from 'express';
import { db } from '../database/db.js';
import { Member } from '../database/models/Member.js';
import { Attendance } from '../database/models/Attendance.js';
import { AuditLog } from '../database/models/AuditLog.js';
import { authGuard } from '../middleware/authGuard.js';
import { roleCheck } from '../middleware/roleCheck.js';
import { timeWindow } from '../middleware/timeWindow.js';
import { penaltyEngine } from '../services/penaltyEngine.js';
import { checkInStatus } from '../utils/time.js';

const router = Router();

router.use(authGuard);


// Live attendance feed for a session
router.get('/session/:sessionId', roleCheck(['admin', 'secretary']), (req, res) => {
  res.json({ attendance: Attendance.findBySession(req.params.sessionId) });
});

// Attendance history for a specific member (used by member-profile page)
router.get('/member/:memberId', roleCheck(['admin', 'secretary', 'treasurer']), (req, res) => {
  const rows = db.prepare(`
    SELECT a.*, s.name AS session_name, s.scheduled_start
    FROM attendance a JOIN sessions s ON s.id = a.session_id
    WHERE a.member_id = ? ORDER BY s.scheduled_start DESC
  `).all(req.params.memberId);
  res.json({ attendance: rows });
});

// QR scan (or manually typed ID code): check in
router.post('/check-in', roleCheck(['admin', 'secretary']), timeWindow, (req, res) => {
  const { sessionId, qrValue } = req.body;
  if (typeof qrValue !== 'string' || !qrValue.trim()) return res.status(400).json({ error: 'qrValue is required.' });

  const member = Member.findByQrValue(qrValue.trim());
  if (!member) return res.status(404).json({ error: 'No member matches this QR code.' });
  if (member.status !== 'active') return res.status(400).json({ error: 'Member is not active.' });

  // On-time vs late from the session's time-in window (PH wall-clock).
  const status = checkInStatus(req.session_record);

  const record = Attendance.checkIn({
    sessionId,
    memberId: member.id,
    status,
    recordedBy: req.user.id
  });

  AuditLog.record({
    userId: req.user.id,
    action: 'attendance_check_in',
    targetType: 'attendance',
    targetId: record.id,
    details: { sessionId, memberId: member.id, status }
  });

  const penalty = penaltyEngine.chargeForAttendance(record);

  res.json({ attendance: record, member: { id: member.id, fullName: member.full_name }, status, penalty });
});

// QR scan (or manually typed ID code): check out
router.post('/check-out', roleCheck(['admin', 'secretary']), timeWindow, (req, res) => {
  const { sessionId, qrValue } = req.body;
  if (typeof qrValue !== 'string' || !qrValue.trim()) return res.status(400).json({ error: 'qrValue is required.' });

  const member = Member.findByQrValue(qrValue.trim());
  if (!member) return res.status(404).json({ error: 'No member matches this QR code.' });

  const record = Attendance.checkOut({ sessionId, memberId: member.id, recordedBy: req.user.id });
  if (!record) {
    return res.status(400).json({ error: 'Member has not checked in to this session yet.' });
  }

  AuditLog.record({
    userId: req.user.id,
    action: 'attendance_check_out',
    targetType: 'attendance',
    targetId: record.id,
    details: { sessionId, memberId: member.id }
  });

  res.json({ attendance: record, member: { id: member.id, fullName: member.full_name } });
});

// Manual correction of a single record (Edit Record modal on the live
// attendance page) — status and/or timestamps. Admin-only: secretaries
// may scan members in/out but cannot rewrite existing records.
router.put('/:id', roleCheck(['admin']), (req, res) => {
  const { status, checkInAt, checkOutAt } = req.body;
  const record = Attendance.update(req.params.id, { status, checkInAt, checkOutAt });
  if (!record) return res.status(404).json({ error: 'Attendance record not found.' });

  AuditLog.record({
    userId: req.user.id,
    action: 'attendance_update',
    targetType: 'attendance',
    targetId: record.id,
    details: { status, checkInAt, checkOutAt }
  });

  res.json({ attendance: record });
});

// Undo a scan — removes the record entirely so the member can scan again.
// Admin-only for the same reason as PUT above.
router.delete('/:id', roleCheck(['admin']), (req, res) => {
  const result = Attendance.delete(req.params.id);
  if (!result.deleted) return res.status(404).json({ error: 'Attendance record not found.' });

  AuditLog.record({
    userId: req.user.id,
    action: 'attendance_delete',
    targetType: 'attendance',
    targetId: req.params.id
  });

  res.json(result);
});

export default router;