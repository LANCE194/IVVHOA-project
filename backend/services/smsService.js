import { smsConfig } from '../config/sms.config.js';

// Connects to an SMS provider to send messages. No provider is wired up
// yet (smsConfig.provider === 'none' by default), so this currently logs
// instead of sending — swap in a real provider call here when ready.
export const smsService = {
  async send(toPhoneNumber, message) {
    if (!smsConfig.enabled || smsConfig.provider === 'none') {
      console.log(`[smsService] (disabled) would send to ${toPhoneNumber}: ${message}`);
      return { sent: false, reason: 'SMS provider not configured' };
    }
    // TODO: integrate real provider (Semaphore, Twilio, etc.) using smsConfig.apiKey
    console.log(`[smsService] sending to ${toPhoneNumber}: ${message}`);
    return { sent: true };
  }
};
