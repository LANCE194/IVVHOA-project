import { db } from '../db.js';
import { v4 as uuid } from 'uuid';

export const ArchiveFile = {
  findAll() {
    return db.prepare('SELECT * FROM archive_files ORDER BY uploaded_at DESC').all();
  },

  findById(id) {
    return db.prepare('SELECT * FROM archive_files WHERE id = ?').get(id);
  },

  create({ originalName, storedName, mimeType, size, uploadedBy, label = null }) {
    const id = uuid();
    db.prepare(`
      INSERT INTO archive_files (id, original_name, stored_name, mime_type, size, uploaded_by, label)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(id, originalName, storedName, mimeType || null, size, uploadedBy || null, label);
    return this.findById(id);
  },

  delete(id) {
    return db.prepare('DELETE FROM archive_files WHERE id = ?').run(id);
  }
};
