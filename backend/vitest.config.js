export default {
  test: {
    environment: 'node',
    env: {
      DB_PATH: ':memory:',
    },
    setupFiles: ['./database/test/setup.js'],
    include: ['**/*.test.js'],
    pool: 'forks',
  },
};
