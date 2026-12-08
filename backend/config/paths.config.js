import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(__dirname, '..');

// Writable folder for everything the app generates at runtime (backups,
// temporary uploads, the generated JWT secret). The desktop app points this
// at %APPDATA%/IVVHOA AttendTrack/storage because the install folder
// (Program Files) is read-only for normal users.
const storageDir = process.env.STORAGE_DIR
  ? path.resolve(backendRoot, process.env.STORAGE_DIR)
  : path.join(backendRoot, 'storage');

export const paths = {
  backendRoot,
  storageDir,
  backupDir: path.join(storageDir, 'backups'),
  uploadTmpDir: path.join(storageDir, 'tmp-uploads'),
  archiveDir: path.join(storageDir, 'archived-files'),
  migrationsDir: path.join(backendRoot, 'database', 'migrations'),
  frontendDist: process.env.FRONTEND_DIST
    ? path.resolve(backendRoot, process.env.FRONTEND_DIST)
    : path.resolve(backendRoot, '..', 'frontend', 'dist')
};

for (const dir of [paths.storageDir, paths.backupDir, paths.uploadTmpDir, paths.archiveDir]) {
  fs.mkdirSync(dir, { recursive: true });
}
