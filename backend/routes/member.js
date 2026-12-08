import { Router } from 'express';
import { db } from '../database/db.js';
import { nowPH } from '../utils/time.js';
import { Member } from '../database/models/Member.js';
import { Penalty } from '../database/models/Penalty.js';
import { Payment } from '../database/models/Payment.js';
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
  res.json({ penalties: Penalty.findByMember(memberId), balance: Penalty.balanceForMember(memberId) });
});

router.get('/payments', (req, res) => {
  const memberId = selfMemberId(req, res);
  if (!memberId) return;
  res.json({ payments: Payment.findByMember(memberId) });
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
