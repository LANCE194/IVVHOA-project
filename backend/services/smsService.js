import { getSmsConfig } from './messagingConfig.js';

// SMS through Semaphore (https://semaphore.co), a Philippine SMS gateway.
// Configure the API key and sender name in Settings → Email & SMS.
const SEMAPHORE_URL = 'https://api.semaphore.co/api/v4/messages';

export function normalizePhPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (/^09\d{9}$/.test(digits)) return digits;
  if (/^639\d{9}$/.test(digits)) return `0${digits.slice(2)}`;
  if (/^9\d{9}$/.test(digits)) return `0${digits}`;
  return null;
}

export const smsService = {
  isConfigured() {
    return getSmsConfig().enabled;
  },

  async send(toPhoneNumber, message) {
    const cfg = getSmsConfig();
    const number = normalizePhPhone(toPhoneNumber);
    if (!number) return { sent: false, reason: `Not a valid PH mobile number: ${toPhoneNumber}` };
    if (!cfg.enabled || !cfg.apiKey) {
      console.log(`[sms] (not configured) would send to ${number}: ${message}`);
      return { sent: false, reason: 'SMS is not configured. Set it up in Settings → Email & SMS.' };
    }
    const body = new URLSearchParams({ apikey: cfg.apiKey, number, message });
    if (cfg.senderId) body.set('sendername', cfg.senderId);
    const res = await fetch(SEMAPHORE_URL, { method: 'POST', body, signal: AbortSignal.timeout(15000) });
    const data = await res.json().catch(() => null);
    if (!res.ok || !Array.isArray(data)) {
      const reason = (data && (data.message || JSON.stringify(data))) || `HTTP ${res.status}`;
      return { sent: false, reason: `SMS provider error: ${reason}` };
    }
    return { sent: true, providerId: data[0]?.message_id };
  }
};
