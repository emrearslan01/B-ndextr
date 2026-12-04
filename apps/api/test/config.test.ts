import { createExecutionContext, env } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { checkConfig, type Env } from '../src/env';

const prod: Env = {
  ...env,
  ENVIRONMENT: 'production',
  PAYMENT_PROVIDER: 'mock',
  MAIL_TRANSPORT: 'resend',
  RESEND_API_KEY: 're_test',
  SITE_URL: 'https://bindextr.com',
};

describe('configuration guard', () => {
  it('refuses DEV_ADMIN_BYPASS, mock payments and console mail in production', () => {
    const problems = checkConfig({ ...prod, DEV_ADMIN_BYPASS: 'true', MAIL_TRANSPORT: 'console' }, ['mock']);
    expect(problems.join('\n')).toMatch(/DEV_ADMIN_BYPASS/);
    expect(problems.join('\n')).toMatch(/PAYMENT_PROVIDER=mock/);
    expect(problems.join('\n')).toMatch(/MAIL_TRANSPORT must be "resend"/);
  });

  it('refuses a provider that has no adapter yet', () => {
    expect(checkConfig({ ...prod, PAYMENT_PROVIDER: 'iyzico' }, ['mock']).join('\n')).toMatch(/iyzico.*not implemented/);
  });

  it('serves 503 for every request when misconfigured', async () => {
    const res = await createApp().fetch(new Request('https://bindextr.com/api/products'), { ...prod }, createExecutionContext());
    expect(res.status).toBe(503);
  });

  it('accepts a complete production configuration (once the payment adapter exists)', () => {
    const live: Env = {
      ...prod,
      PAYMENT_PROVIDER: 'iyzico',
      DEV_ADMIN_BYPASS: undefined,
      ACCESS_TEAM_DOMAIN: 'bindex.cloudflareaccess.com',
      ACCESS_AUD: 'aud-tag',
      TURNSTILE_SITE_KEY: '0x4AAAAAAA',
      ADMIN_ORIGINS: 'https://admin.bindextr.com',
      ADMIN_URL: 'https://admin.bindextr.com',
    };
    expect(checkConfig(live, ['mock', 'iyzico'])).toEqual([]);
    const noAdmin = checkConfig({ ...live, ADMIN_ORIGINS: '', ADMIN_URL: 'http://admin.bindextr.com' }, ['mock', 'iyzico']).join(' | ');
    expect(noAdmin).toMatch(/ADMIN_ORIGINS must list/);
    expect(noAdmin).toMatch(/ADMIN_URL must use https/);
  });

  it('accepts the test configuration', () => {
    expect(checkConfig(env, ['mock'])).toEqual([]);
  });
});
