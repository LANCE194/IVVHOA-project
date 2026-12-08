import { db } from '../database/db.js';
import { Member } from '../database/models/Member.js';
import QRCode from 'qrcode';
import { emailService } from './emailService.js';
import { User } from '../database/models/User.js';
import { sendDirect } from './messengerService.js';

export const qrDeliveryService = {
  // channel: 'email' or 'messenger' (a direct chat message with the QR image,
  // sent from the officer who clicked the button).
  async deliver(memberId, channel = 'email', sender = null) {
    const member = Member.findById(memberId);
    if (!member) throw new Error('Member not found.');

    const qr = db.prepare('SELECT * FROM qr_codes WHERE member_id = ? AND is_active = 1').get(memberId);
    if (!qr) throw new Error('Member has no active QR code. Generate one first.');

    if (channel === 'messenger') {
      const account = User.findByMemberId(memberId);
      if (!account || !account.is_active) {
        return { sent: false, reason: `${member.full_name} has no member login yet. Create one under User Accounts first.` };
      }
      if (!sender) throw new Error('Sender is required for messenger delivery.');
      const png = await QRCode.toBuffer(qr.code_value, { width: 600, margin: 2, errorCorrectionLevel: 'H' });
      const safeName = member.full_name.replace(/[^\w .-]+/g, '').trim() || 'member';
      sendDirect(sender, account.id, {
        body: `Hi ${member.full_name}! Here is your IVVHOA QR attendance pass. Show it at the entrance to check in.`,
        files: [{ originalname: `QR Pass - ${safeName}.png`, mimetype: 'image/png', size: png.length, buffer: png }]
      });
      return { sent: true, channel: 'messenger' };
    }

    if (channel === 'email') {
      if (!member.email) throw new Error('Member has no email on file.');
      return emailService.sendQrCode(member.email, member.full_name, qr.code_value);
    }

    throw new Error(`Unknown delivery channel: ${channel}`);
  }
};
