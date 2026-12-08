import 'dotenv/config';

export const appConfig = {
  name: 'IVVHOA AttendTrack',
  port: Number(process.env.PORT || 4000),
  host: process.env.HOST || '0.0.0.0',
  env: process.env.NODE_ENV || 'development',
  // Comma-separated list of extra origins allowed to call the API from a
  // different domain. Not needed when the frontend is served by this server.
  corsOrigins: (process.env.CORS_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean)
};
