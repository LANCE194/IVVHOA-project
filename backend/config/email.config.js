import 'dotenv/config';

export const emailConfig = {
  enabled: process.env.EMAIL_ENABLED === 'true',
  host: process.env.EMAIL_HOST || '',
  port: Number(process.env.EMAIL_PORT || 587),
  user: process.env.EMAIL_USER || '',
  pass: process.env.EMAIL_PASS || '',
  fromAddress: process.env.EMAIL_FROM || 'no-reply@ivgva.local',
  appBaseUrl: process.env.APP_BASE_URL || 'http://localhost:5173'
};
