import { Router } from 'express';
import { Settings } from '../database/models/Settings.js';
import { AuditLog } from '../database/models/AuditLog.js';
import { authGuard } from '../middleware/authGuard.js';
import { roleCheck } from '../middleware/roleCheck.js';

const router = Router();

router.use(authGuard);

// Reading settings is allowed for any authenticated user (e.g. the member
// portal applies the saved UI font size). Writing stays admin-only.
const SECRET_KEYS = ['email_host', 'email_port', 'email_user', 'email_pass', 'email_from', 'email_secure', 'sms_provider', 'sms_api_key', 'sms_sender_id'];

const NUMERIC_KEYS = ['penalty_late_amount', 'penalty_absent_amount', 'session_checkin_window_min', 'session_timeout_minutes', 'archive_after_days', 'ui_font_size'];

router.get('/', roleCheck(['admin', 'secretary', 'treasurer', 'member']), (req, res) => {
  const settings = Settings.getAll();
  if (req.user.role !== 'admin') {
    for (const key of SECRET_KEYS) delete settings[key];
  }
  res.json({ settings });
});

// Admin changes everything; secretary and treasurer only their font size.
router.put('/', roleCheck(['admin', 'secretary', 'treasurer']), (req, res) => {
  const body = req.user.role === 'admin'
    ? (req.body || {})
    : (req.body?.ui_font_size !== undefined ? { ui_font_size: req.body.ui_font_size } : {});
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