import { randomUUID as uuid } from 'crypto';
import { db } from '../database/db.js';
import { Member } from '../database/models/Member.js';

export const qrService = {
  generateForMember(memberId) {
    const member = Member.findById(memberId);
    if (!member) throw new Error('Member not found.');

    const id = uuid();
    // Embeds the member's full database ID (not truncated) so the code
    // itself carries their real ID number. A short random suffix is still
    // appended so renew() (which calls this again) always produces a
    // distinct code_value, in case that column has a UNIQUE constraint.
    const codeValue = `${memberId}-${uuid().slice(0, 8)}`;

    db.prepare(`
      INSERT INTO qr_codes (id, member_id, code_value, is_active)
      VALUES (?, ?, ?, 1)
    `).run(id, memberId, codeValue);

    Member.update(memberId, { qr_code_id: id });

    return { id, memberId, codeValue };
  },
  renew(memberId) {
    db.prepare('UPDATE qr_codes SET is_active = 0 WHERE member_id = ?').run(memberId);
    return this.generateForMember(memberId);
  }
};