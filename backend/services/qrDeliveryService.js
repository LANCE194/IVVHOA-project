import { db } from '../database/db.js';
import { Member } from '../database/models/Member.js';
import { smsService } from './smsService.js';
import { emailService } from './emailService.js';

export const qrDeliveryService = {
  async deliver(memberId, channel = 'email') {
    const member = Member.findById(memberId);
    if (!member) throw new Error('Member not found.');

    const qr = db.prepare('SELECT * FROM qr_codes WHERE member_id = ? AND is_active = 1').get(memberId);
    if (!qr) throw new Error('Member has no active QR code. Generate one first.');

    if (channel === 'sms') {
      if (!member.phone) throw new Error('Member has no phone number on file.');
      return smsService.send(member.phone, `Your IVGVA QR code: ${qr.code_value}`);
    }

    if (channel === 'email') {
      if (!member.email) throw new Error('Member has no email on file.');
      return emailService.sendQrCode(member.email, member.full_name, qr.code_value);
    }

    throw new Error(`Unknown delivery channel: ${channel}`);
  }
};
