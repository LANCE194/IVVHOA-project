import { Router } from 'express';
import { db } from '../database/db.js';
import { nowPH } from '../utils/time.js';
import { Member } from '../database/models/Member.js';
import { authGuard } from '../middleware/authGuard.js';
import { roleCheck } from '../middleware/roleCheck.js';

const router = Router();
router.use(authGuard);
router.use(roleCheck(['member']));


function selfMemberId(req, res) {
  if (!req.user.memberId) {
    res.status(400).json({ error: 'This account is not linked to a member record.' });
    return null;
  }
  return req.user.memberId;
}

router.get('/attendance', (req, res) => {
  const memberId = selfMemberId(req, res);
  if (!memberId) return;
  const rows = db.prepare(`
    SELECT a.*, s.name AS session_name, s.scheduled_start
    FROM attendance a JOIN sessions s ON s.id = a.session_id
    WHERE a.member_id = ? ORDER BY s.scheduled_start DESC
  `).all(memberId);
  res.json({ attendance: rows });
});

router.get('/penalties', (req, res) => {
  const memberId = selfMemberId(req, res);
  if (!memberId) return;
  const penalties = db.prepare(`
    SELECT p.*, s.name AS session_name, s.scheduled_start FROM penalties p
    LEFT JOIN sessions s ON s.id = p.session_id
    WHERE p.member_id = ? AND p.archived = 0 ORDER BY p.created_at DESC
  `).all(memberId).map((p) => (p.waived_by ? { ...p, status: 'waived' } : p));
  const balance = penalties
    .filter((p) => !p.waived_by)
    .reduce((sum, p) => sum + Math.max(0, (p.amount || 0) - (p.amount_paid || 0)), 0);
  res.json({ penalties, balance });
});

router.get('/payments', (req, res) => {
  const memberId = selfMemberId(req, res);
  if (!memberId) return;
  // Penalty payments and contributions, newest first.
  const payments = db.prepare(`
    SELECT pp.id, pp.amount, pp.method, pp.reference_no, pp.created_at AS paid_at,
           'penalty' AS kind, p.reason AS description, s.name AS session_name
    FROM penalty_payments pp
    JOIN penalties p ON p.id = pp.penalty_id
    LEFT JOIN sessions s ON s.id = p.session_id
    WHERE p.member_id = ?
    UNION ALL
    SELECT c.id, c.amount, c.method, c.reference_no, c.created_at AS paid_at,
           'contribution' AS kind, c.purpose AS description, NULL AS session_name
    FROM contributions c
    WHERE c.member_id = ? AND c.voided = 0
    ORDER BY paid_at DESC
  `).all(memberId, memberId);
  res.json({ payments });
});

router.get('/qr', (req, res) => {
  const memberId = selfMemberId(req, res);
  if (!memberId) return;
  const qr = db.prepare('SELECT * FROM qr_codes WHERE member_id = ? AND is_active = 1').get(memberId);
  if (!qr) return res.status(404).json({ error: 'No active QR code yet — ask the admin to generate one.' });
  res.json({ qrCode: qr });
});

router.get('/calendar', (req, res) => {
  res.json({ sessions: db.prepare(`SELECT * FROM sessions WHERE scheduled_start >= ? ORDER BY scheduled_start ASC`).all(nowPH()) });
});

router.get('/profile', (req, res) => {
  const memberId = selfMemberId(req, res);
  if (!memberId) return;
  const member = Member.findById(memberId);
  if (!member) return res.status(404).json({ error: 'Member record not found.' });
  res.json({ member });
});

export default router;
