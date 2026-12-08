import 'dotenv/config';

export const archiveConfig = {
  // Closed sessions older than this are eligible for auto-archive.
  archiveAfterDays: Number(process.env.ARCHIVE_AFTER_DAYS || 90)
};
