import os from 'os';
import path from 'path';

export default {
  test: {
    environment: 'node',
    env: {
      DB_PATH: ':memory:',
      STORAGE_DIR: path.join(os.tmpdir(), 'ivvhoa-test-storage'),
      AUTO_BACKUP_HOURS: '0',
      // Most API tests sign in as officers and members on one server.
      PORTAL: 'all',
      API_RATE_LIMIT: '100000'
    },
    setupFiles: ['./database/test/setup.js'],
    include: ['**/*.test.js'],
    exclude: ['node_modules/**'],
    pool: 'forks'
  }
};
