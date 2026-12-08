import nodemailer from 'nodemailer';
import QRCode from 'qrcode';
import { getEmailConfig } from './messagingConfig.js';

const APP = 'IVVHOA AttendTrack';

let cached = { key: null, transport: null };
function transport(cfg) {
  const key = JSON.stringify([cfg.host, cfg.port, cfg.secure, cfg.user, cfg.pass]);
  if (cached.key !== key) {
    cached = {
      key,
      transport: nodemailer.createTransport({
        host: cfg.host,
        port: cfg.port,
        secure: cfg.secure,
        auth: cfg.user ? { user: cfg.user, pass: cfg.pass } : undefined,
        connectionTimeout: 15000
      })
    };
  }
  return cached.transport;
}

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function layout(title, bodyHtml) {
  return `<!doctype html><html><body style="margin:0;background:#f4f4f2;font-family:Segoe UI,Arial,sans-serif;color:#222">
  <div style="max-width:520px;margin:24px auto;background:#fff;border-radius:10px;overflow:hidden;border:1px solid #e5e5e0">
    <div style="background:linear-gradient(135deg,#177FE1,#0A9D23 45%,#E37F1C);color:#fff;padding:18px 24px;font-weight:700">Isla Verde Village HOA</div>
    <div style="padding:24px"><h2 style="margin-top:0;font-size:18px">${escapeHtml(title)}</h2>${bodyHtml}</div>
    <div style="padding:12px 24px;font-size:12px;color:#888;border-top:1px solid #eee">Sent by ${APP}</div>
  </div></body></html>`;
}

export const emailService = {
  isConfigured() {
    return getEmailConfig().enabled;
  },

  async send({ to, subject, text, html, attachments }) {
    const cfg = getEmailConfig();
    if (!cfg.enabled) {
      console.log(`[email] (not configured) would send to ${to}: ${subject}`);
      return { sent: false, reason: 'Email is not configured. Set it up in Settings → Email & SMS.' };
    }
    await transport(cfg).sendMail({ from: cfg.from || cfg.user, to, subject, text, html, attachments });
    return { sent: true };
  },

  async verify() {
    const cfg = getEmailConfig();
    if (!cfg.enabled) throw new Error('Email is turned off or has no SMTP host.');
    await transport(cfg).verify();
  },

  async sendPasswordReset(toEmail, resetToken, baseUrl) {
    const link = `${baseUrl}/reset-password?token=${encodeURIComponent(resetToken)}`;
    return this.send({
      to: toEmail,
      subject: `${APP} — Password reset`,
      text: `Someone asked to reset the password for this account.\n\nOpen this link within 30 minutes to choose a new password:\n${link}\n\nIf this wasn't you, ignore this email.`,
      html: layout('Reset your password', `<p>Someone asked to reset the password for this account.</p>
        <p><a href="${escapeHtml(link)}" style="display:inline-block;background:#0A9D23;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none">Choose a new password</a></p>
        <p style="font-size:13px;color:#666">The link expires in 30 minutes. If this wasn't you, ignore this email.</p>`)
    });
  },

  async sendQrCode(toEmail, memberName, qrCodeValue) {
    const png = await QRCode.toBuffer(qrCodeValue, { width: 360, margin: 2 });
    return this.send({
      to: toEmail,
      subject: `${APP} — Your attendance QR pass`,
      text: `Hi ${memberName},\n\nAttached is your attendance QR pass. Show it at the entrance during association events.\nPass code: ${qrCodeValue}`,
      html: layout('Your attendance QR pass', `<p>Hi ${escapeHtml(memberName)},</p>
        <p>Show this QR code at the entrance during association events.</p>
        <p style="text-align:center"><img src="cid:qrpass" width="240" height="240" alt="QR pass"></p>
        <p style="font-size:12px;color:#666;text-align:center">Pass code: ${escapeHtml(qrCodeValue)}</p>`),
      attachments: [{ filename: 'qr-pass.png', content: png, cid: 'qrpass' }]
    });
  },

  async sendTest(toEmail) {
    return this.send({
      to: toEmail,
      subject: `${APP} — Test email`,
      text: 'Email delivery is working.',
      html: layout('Email delivery is working', '<p>Your SMTP settings are correct.</p>')
    });
  }
};
