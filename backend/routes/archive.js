import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import { ArchiveFile } from '../database/models/ArchiveFile.js';
import { AuditLog } from '../database/models/AuditLog.js';
import { authGuard } from '../middleware/authGuard.js';
import { roleCheck } from '../middleware/roleCheck.js';
import { storageConfig } from '../config/storage.config.js';

const archiveVaultDir = path.join(storageConfig.root, 'archived-files');
if (!fs.existsSync(archiveVaultDir)) fs.mkdirSync(archiveVaultDir, { recursive: true });

const upload = multer({
  dest: archiveVaultDir,
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter(req, file, cb) {
    const allowed = /\.(csv|pdf|xls|xlsx|doc|docx)$/i;
    if (allowed.test(path.extname(file.originalname))) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported file type. Allowed: csv, pdf, xls, xlsx, doc, docx'));
    }
  }
});

const router = Router();
router.use(authGuard);

// File vault where auto-saved reports land.
// --- File vault endpoints ---
const fileVaultRoles = ['admin', 'treasurer', 'secretary'];
router.get('/files', roleCheck(fileVaultRoles), (req, res) => {
  res.json({ files: ArchiveFile.findAll() });
});

router.get('/files/:id/download', roleCheck(fileVaultRoles), (req, res) => {
  const file = ArchiveFile.findById(req.params.id);
  if (!file) return res.status(404).json({ error: 'File not found.' });
  const filePath = path.join(archiveVaultDir, file.stored_name);
  if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'File missing from disk.' });
  res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
  return res.download(filePath, file.original_name, (err) => {
    if (err && !res.headersSent) {
      res.status(500).json({ error: 'Could not send file.' });
    }
  });
});

router.post('/files', roleCheck(fileVaultRoles), upload.single('archiveFile'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded.' });
  try {
    const storedName = path.basename(req.file.path);
    const archiveFile = ArchiveFile.create({
      originalName: req.file.originalname,
      storedName,
      mimeType: req.file.mimetype,
      size: req.file.size,
      uploadedBy: req.user.id,
      label: req.body.label || null
    });
    AuditLog.record({ userId: req.user.id, action: 'archive_file_import', targetType: 'archive_file', targetId: archiveFile.id });
    res.status(201).json({ file: archiveFile });
  } catch (err) {
    try { fs.unlinkSync(req.file.path); } catch {}
    res.status(500).json({ error: err.message || 'Upload failed.' });
  }
});

router.delete('/files/:id', roleCheck(fileVaultRoles), (req, res) => {
  const file = ArchiveFile.findById(req.params.id);
  if (!file) return res.status(404).json({ error: 'File not found.' });
  const filePath = path.join(archiveVaultDir, file.stored_name);
  try { if (fs.existsSync(filePath)) fs.unlinkSync(filePath); } catch {}
  ArchiveFile.delete(req.params.id);
  AuditLog.record({ userId: req.user.id, action: 'archive_file_delete', targetType: 'archive_file', targetId: req.params.id });
  res.json({ success: true });
});

export default router;
