import 'dotenv/config';

export const sessionTimeoutConfig = {
  // How long a user can be inactive before they're treated as logged out.
  inactivityMinutes: Number(process.env.SESSION_TIMEOUT_MINUTES || 30)
};
