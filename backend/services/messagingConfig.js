import { Settings } from '../database/models/Settings.js';
import { emailConfig } from '../config/email.config.js';

// Email settings come from Settings → Email (stored in the
// database) and fall back to environment variables.
const pick = (key, fallback) => {
  const v = Settings.getStored(key);
  return v !== undefined && v !== null && v !== '' ? v : fallback;
};

export function getEmailConfig() {
  const host = pick('email_host', emailConfig.host);
  const user = pick('email_user', emailConfig.user);
  return {
    enabled: pick('email_enabled', String(emailConfig.enabled)) === 'true' && !!host,
    host,
    port: Number(pick('email_port', emailConfig.port)) || 587,
    secure: pick('email_secure', 'false') === 'true',
    user,
    pass: pick('email_pass', emailConfig.pass),
    from: pick('email_from', emailConfig.fromAddress !== 'no-reply@ivgva.local' ? emailConfig.fromAddress : user)
  };
}

// Public address of the web app, for links in emails. Prefers the configured
// value, then the address the request came in on.
export function publicBaseUrl(req) {
  const configured = pick('app_public_url', process.env.APP_BASE_URL || '');
  if (configured) return configured.replace(/\/+$/, '');
  if (req) return `${req.protocol}://${req.get('host')}`;
  return 'http://localhost:4000';
}
