import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    // Each test file gets its own in-memory database and a throwaway treasury key; nothing reads .env.
    env: {
      RAMPEAR_SKIP_ENV_FILE: '1',
      DATABASE_PATH: ':memory:',
      TRON_NETWORK: 'nile',
      TRON_TREASURY_PRIVATE_KEY: '4f3edf983ac636a65a842ce7c78d9aa706d3b113bce9c46f30d7d21715b23b1d',
      FIAT_PAYOUTS: 'dry-run',
      CRYPTO_SENDS: 'dry-run',
    },
  },
});
