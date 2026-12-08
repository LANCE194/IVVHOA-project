import { db } from '../db.js';
import { randomUUID as uuid } from 'crypto';

export const ContributionPurpose = {
  findById(id) {
    return db.prepare('SELECT * FROM contribution_purposes WHERE id = ?').get(id);
  },

  findAll() {
    return db.prepare(
      'SELECT * FROM contribution_purposes WHERE archived = 0 ORDER BY name'
    ).all();
  },

  create({ name, amount, description = null, createdBy = null }) {
    const id = uuid();
    db.prepare(`
      INSERT INTO contribution_purposes (id, name, amount, description, created_by)
      VALUES (?, ?, ?, ?, ?)
    `).run(id, name.trim(), Number(amount), description || null, createdBy);
    return this.findById(id);
  },

  update(id, { name, amount, description }) {
    db.prepare(`
      UPDATE contribution_purposes
      SET name = ?, amount = ?, description = ?
      WHERE id = ?
    `).run(name.trim(), Number(amount), description || null, id);
    return this.findById(id);
  },

  delete(id) {
    db.prepare('DELETE FROM contribution_purposes WHERE id = ?').run(id);
  },

  archive(id) {
    db.prepare(
      "UPDATE contribution_purposes SET archived = 1 WHERE id = ?"
    ).run(id);
    return this.findById(id);
  }
};
