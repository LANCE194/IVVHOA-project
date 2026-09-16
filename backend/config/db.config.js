import 'dotenv/config';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const dbConfig = {
  path: process.env.DB_PATH === ':memory:'
    ? ':memory:'
    : process.env.DB_PATH
      ? path.resolve(__dirname, '..', process.env.DB_PATH)
      : path.resolve(__dirname, '..', 'database', 'ivgva.db')
};
