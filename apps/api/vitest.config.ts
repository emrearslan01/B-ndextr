import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig(async () => {
  const migrations = await readD1Migrations(here('./migrations'));
  const seedSql = await readFile(here('./seed/seed.sql'), 'utf8');

  return {
    plugins: [
      cloudflareTest({
        wrangler: { configPath: here('../../wrangler.toml') },
        miniflare: {
          // Test-only configuration (overrides wrangler.toml [vars]).
          bindings: {
            ENVIRONMENT: 'test',
            SITE_URL: 'https://bindex.test',
            PAYMENT_PROVIDER: 'mock',
            MAIL_TRANSPORT: 'console',
            MAIL_FROM: 'BINDEX <siparis@bindex.test>',
            ADMIN_NOTIFY_EMAIL: 'admin@bindex.test',
            TURNSTILE_SITE_KEY: '1x00000000000000000000AA',
            TURNSTILE_SECRET_KEY: '1x0000000000000000000000000000000AA',
            PAYMENT_CALLBACK_SECRET: 'test-callback-secret-0123456789abcdef',
            ACCESS_TEAM_DOMAIN: 'bindex-test.cloudflareaccess.com',
            ACCESS_AUD: 'test-aud',
            ADMIN_ORIGINS: 'http://admin.test',
            ADMIN_URL: 'http://admin.test',
            // .dev.vars is read too: make sure the local bypass never leaks into tests.
            DEV_ADMIN_BYPASS: 'false',
            TEST_MIGRATIONS: migrations,
            TEST_SEED_SQL: seedSql,
          },
        },
      }),
    ],
    test: {
      setupFiles: ['./test/setup.ts'],
    },
  };
});
