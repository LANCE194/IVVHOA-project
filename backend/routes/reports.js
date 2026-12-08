import { Router } from 'express';
import { db } from '../database/db.js';
import { exportService } from '../services/exportService.js';
import { endOfDay } from '../utils/time.js';
import { authGuard } from '../middleware/authGuard.js';
import { roleCheck } from '../middleware/roleCheck.js';

const router = Router();
router.use(authGuard);
router.use(roleCheck(['admin', 'treasurer', 'secretary']));

router.get('/attendance', (req, res) => {
  const { sessionId, from, to, memberId } = req.query;
  let query = `
    SELECT a.*, m.full_name, m.address, s.name AS session_name, s.scheduled_start
    FROM attendance a
    JOIN members m ON m.id = a.member_id
    JOIN sessions s ON s.id = a.session_id
    WHERE 1=1
  `;
  const params = [];
  if (sessionId) { query += ' AND a.session_id = ?'; params.push(sessionId); }
  if (memberId) { query += ' AND a.member_id = ?'; params.push(memberId); }
  if (from) { query += ' AND a.created_at >= ?'; params.push(from); }
  if (to) { query += ' AND a.created_at <= ?'; params.push(endOfDay(to)); }
  query += ' ORDER BY a.created_at DESC';

  const rows = db.prepare(query).all(...params);

  if (req.query.format === 'csv') {
    // One row per member with real Present/Late/Absent totals (not a '1'
    // marker plus blank filler rows) — e.g. a member late twice across
    // different sessions shows Late: 2. Check In/Check Out show that
    // member's earliest check-in and latest check-out on record. Events
    // Attended lists every distinct session (event) that member has a
    // record for, since a single member can span more than one.
    const byMember = new Map();
    for (const r of rows) {
      let g = byMember.get(r.member_id);
      if (!g) {
        g = { full_name: r.full_name, address: r.address, events: new Set(), present: 0, late: 0, absent: 0, checkIn: null, checkOut: null };
        byMember.set(r.member_id, g);
      }
      if (r.session_name) g.events.add(r.session_name);
      if (r.status === 'present') g.present += 1;
      else if (r.status === 'late') g.late += 1;
      else if (r.status === 'absent') g.absent += 1;
      if (r.check_in_at && (!g.checkIn || r.check_in_at < g.checkIn)) g.checkIn = r.check_in_at;
      if (r.check_out_at && (!g.checkOut || r.check_out_at > g.checkOut)) g.checkOut = r.check_out_at;
    }
    const summaryRows = [...byMember.values()]
      .sort((a, b) => (a.full_name || '').localeCompare(b.full_name || ''))
      .map((g) => ({
        ...g,
        events: [...g.events].join(', '),
        checkIn: g.checkIn || '',
        checkOut: g.checkOut || ''
      }));

    const csv = exportService.toCsv(summaryRows, [
      { key: 'full_name', label: 'Member' },
      { key: 'address', label: 'Address' },
      { key: 'events', label: 'Events Attended' },
      { key: 'present', label: 'Present' },
      { key: 'late', label: 'Late' },
      { key: 'absent', label: 'Absent' },
      { key: 'checkIn', label: 'Check In' },
      { key: 'checkOut', label: 'Check Out' }
    ]);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="attendance-report.csv"');
    return res.send(csv);
  }

  res.json({ attendance: rows });
});

router.get('/contributions', (req, res) => {
  const { from, to, purpose } = req.query;
  let query = `
    SELECT c.*, m.full_name
    FROM contributions c
    JOIN members m ON m.id = c.member_id
    WHERE c.voided = 0
  `;
  const params = [];
  if (from) { query += ' AND c.created_at >= ?'; params.push(from); }
  if (to) { query += ' AND c.created_at <= ?'; params.push(to); }
  if (purpose) { query += ' AND c.purpose = ?'; params.push(purpose); }
  query += ' ORDER BY c.created_at DESC';

  const rows = db.prepare(query).all(...params);

  if (req.query.format === 'csv') {
    const csv = exportService.toCsv(rows, [
      { key: 'full_name', label: 'Member' },
      { key: 'purpose', label: 'Purpose' },
      { key: 'amount', label: 'Amount' },
      { key: 'method', label: 'Method' },
      { key: 'reference_no', label: 'Reference No' },
      { key: 'created_at', label: 'Date' }
    ]);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="contributions-report.csv"');
    return res.send(csv);
  }

  res.json({ contributions: rows });
});

router.get('/penalties', (req, res) => {
  const { sessionId, memberId, from, to } = req.query;
  let query = `
    SELECT p.*, m.full_name, COALESCE(s.name, s2.name) AS session_name
    FROM penalties p
    JOIN members m ON m.id = p.member_id
    LEFT JOIN sessions s ON s.id = p.session_id
    LEFT JOIN attendance a ON a.id = p.attendance_id
    LEFT JOIN sessions s2 ON s2.id = a.session_id
    WHERE 1=1
  `;
  const params = [];
  if (sessionId) {
    query += ' AND (p.session_id = ? OR a.session_id = ?)';
    params.push(sessionId, sessionId);
  }
  if (memberId) { query += ' AND p.member_id = ?'; params.push(memberId); }
  if (from) { query += ' AND p.created_at >= ?'; params.push(from); }
  if (to) { query += ' AND p.created_at <= ?'; params.push(endOfDay(to)); }
  query += ' ORDER BY p.created_at DESC';

  const rows = db.prepare(query).all(...params);

  if (req.query.format === 'csv') {
    const csv = exportService.toCsv(rows, [
      { key: 'full_name', label: 'Member' },
      { key: 'reason', label: 'Reason' },
      { key: 'amount', label: 'Amount' },
      { key: 'created_at', label: 'Charged On' },
      { key: 'session_name', label: 'Event' }
    ]);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="penalties-report.csv"');
    return res.send(csv);
  }

  res.json({ penalties: rows });
});

export default router;