import 'dotenv/config';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Root folder for all writable runtime files (backups, temp uploads).
// The packaged desktop app sets STORAGE_ROOT to a per-user writable
// location — the install dir (e.g. Program Files) is read-only for
// normal users, so nothing may be written there at runtime.
export const storageConfig = {
  root: process.env.STORAGE_ROOT
    ? path.resolve(process.env.STORAGE_ROOT)
    : path.resolve(__dirname, '..', 'storage')
};
