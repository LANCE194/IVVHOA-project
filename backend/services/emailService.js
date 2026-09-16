import { emailConfig } from '../config/email.config.js';

// Sends emails for password reset and QR delivery. No SMTP provider is
// wired up yet, so this logs instead of sending when disabled — swap in
// nodemailer or a transactional email API here when ready.
export const emailService = {
  async sendPasswordReset(toEmail, resetToken) {
    const link = `${emailConfig.appBaseUrl}/reset-password?token=${resetToken}`;
    const subject = 'IVGVA AttendTrack — Password Reset';
    const body = `Click the link below to reset your password (expires in 30 minutes):\n${link}`;
    return this._dispatch(toEmail, subject, body);
  },
  async sendQrCode(toEmail, memberName, qrCodeValue) {
    const subject = 'IVGVA AttendTrack — Your QR Code';
    const body = `Hi ${memberName}, here is your attendance QR code value: ${qrCodeValue}`;
    return this._dispatch(toEmail, subject, body);
  },
  async _dispatch(toEmail, subject, body) {
    if (!emailConfig.enabled) {
      console.log(`[emailService] (disabled) would send to ${toEmail} | ${subject}\n${body}`);
      return { sent: false, reason: 'Email provider not configured' };
    }
    // TODO: integrate real SMTP/API provider using emailConfig
    console.log(`[emailService] sending to ${toEmail} | ${subject}`);
    return { sent: true };
  }
};
