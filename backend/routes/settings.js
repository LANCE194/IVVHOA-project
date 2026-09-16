import { Router } from 'express';
import { Settings } from '../database/models/Settings.js';
import { AuditLog } from '../database/models/AuditLog.js';
import { authGuard } from '../middleware/authGuard.js';
import { roleCheck } from '../middleware/roleCheck.js';

const router = Router();

router.use(authGuard);

// Reading settings is allowed for any authenticated user (e.g. the member
// portal applies the saved UI font size). Writing stays admin-only.
router.get('/', roleCheck(['admin', 'secretary', 'treasurer']), (req, res) => {
  res.json({ settings: Settings.getAll() });
});

// Secretary and treasurer can update font size; admin can update all settings
router.put('/', roleCheck(['admin', 'secretary', 'treasurer']), (req, res) => {
  let settingsToUpdate = req.body;

  // Non-admin users can only update ui_font_size
  if (req.user.role !== 'admin') {
    settingsToUpdate = { ui_font_size: req.body.ui_font_size };
  }

  const updated = Settings.setMany(settingsToUpdate, req.user.id);

  AuditLog.record({
    userId: req.user.id,
    action: 'settings_update',
    targetType: 'settings',
    targetId: 'global',
    details: settingsToUpdate
  });

  res.json({ settings: updated });
});

export default router;