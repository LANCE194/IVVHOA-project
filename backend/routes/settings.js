import { Router } from 'express';
import { Settings } from '../database/models/Settings.js';
import { AuditLog } from '../database/models/AuditLog.js';
import { authGuard } from '../middleware/authGuard.js';
import { roleCheck } from '../middleware/roleCheck.js';

const router = Router();

router.use(authGuard);

// Reading settings is allowed for any authenticated user (e.g. the member
// portal applies the saved UI font size).
// Non-admins only ever see this allow-list, so a secret saved under any other
// key (SMTP password, old SMS API keys, …) can never leak to them.
const PUBLIC_KEYS = ['penalty_late_amount', 'penalty_absent_amount', 'penalty_currency', 'session_checkin_window_min',
  'session_timeout_minutes', 'archive_after_days', 'ui_font_size', 'email_enabled', 'app_public_url',
  'face_verification', 'face_strictness', 'face_liveness'];
const SECRET_KEYS = ['email_host', 'email_port', 'email_user', 'email_pass', 'email_from', 'email_secure'];

const NUMERIC_KEYS = ['penalty_late_amount', 'penalty_absent_amount', 'session_checkin_window_min', 'session_timeout_minutes', 'archive_after_days', 'ui_font_size'];

router.get('/', roleCheck(['admin', 'secretary', 'treasurer', 'member']), (req, res) => {
  const all = Settings.getAll();
  const settings = req.user.role === 'admin'
    ? all
    : Object.fromEntries(PUBLIC_KEYS.filter((k) => k in all).map((k) => [k, all[k]]));
  res.json({ settings });
});

// Admin changes everything; secretary and treasurer only their font size.
router.put('/', roleCheck(['admin', 'secretary', 'treasurer']), (req, res) => {
  const body = req.user.role === 'admin'
    ? (req.body || {})
    : (req.body?.ui_font_size !== undefined ? { ui_font_size: req.body.ui_font_size } : {});
  const choices = { face_verification: ['off', 'optional', 'required'], face_strictness: ['normal', 'strict', 'very_strict'], face_liveness: ['true', 'false'] };
  for (const [key, allowed] of Object.entries(choices)) {
    if (body[key] !== undefined && !allowed.includes(String(body[key]))) {
      return res.status(400).json({ error: `${key.replace(/_/g, ' ')} must be one of: ${allowed.join(', ')}.` });
    }
  }
  for (const key of NUMERIC_KEYS) {
    if (body[key] === undefined) continue;
    const n = Number(body[key]);
    if (String(body[key]).trim() === '' || !Number.isFinite(n) || n < 0) {
      return res.status(400).json({ error: `${key.replace(/_/g, ' ')} must be a number of 0 or more.` });
    }
  }
  const updated = Settings.setMany(body, req.user.id);

  AuditLog.record({
    userId: req.user.id,
    action: 'settings_update',
    targetType: 'settings',
    targetId: 'global',
    details: Object.fromEntries(Object.entries(body).map(([k, v]) => [k, SECRET_KEYS.includes(k) ? '••••' : v]))
  });

  res.json({ settings: updated });
});

export default router;