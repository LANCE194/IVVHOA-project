import 'dotenv/config';

export const jwtConfig = {
  secret: process.env.JWT_SECRET || 'dev_insecure_secret_change_me',
  expiresIn: process.env.JWT_EXPIRES_IN || '8h'
};
