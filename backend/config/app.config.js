import 'dotenv/config';

export const appConfig = {
  name: 'IVGVA AttendTrack',
  port: process.env.PORT || 4000,
  env: process.env.NODE_ENV || 'development'
};
