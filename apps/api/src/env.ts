/** Bindings and variables of the Worker. See wrangler.toml and .dev.vars.example. */
export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  ORDER_RATE_LIMITER: RateLimit;
  TRACK_RATE_LIMITER: RateLimit;
  CONTACT_RATE_LIMITER: RateLimit;
  VOTE_RATE_LIMITER: RateLimit;

  ENVIRONMENT: 'production' | 'staging' | 'development' | 'test';
  SITE_URL: string;
  PAYMENT_PROVIDER: string;
  MAIL_TRANSPORT: string;
  MAIL_FROM: string;
  ADMIN_NOTIFY_EMAIL: string;
  TURNSTILE_SITE_KEY: string;
  ACCESS_TEAM_DOMAIN: string;
  ACCESS_AUD: string;
  /** Admin panel origin(s), comma separated (separate bindex-admin app), e.g. https://admin.bindextr.com */
  ADMIN_ORIGINS: string;
  /** Base URL of the admin panel, used for links in admin e-mails. */
  ADMIN_URL: string;

  // secrets
  TURNSTILE_SECRET_KEY?: string;
  RESEND_API_KEY?: string;
  PAYMENT_CALLBACK_SECRET?: string;
  DEV_ADMIN_BYPASS?: string;
}

export type AppEnv = {
  Bindings: Env;
  Variables: {
    requestId: string;
    adminEmail: string;
  };
};

export class ConfigError extends Error {
  override name = 'ConfigError';
}

const isProd = (env: Env): boolean => env.ENVIRONMENT === 'production';

/**
 * Validates the runtime configuration. Called on every request and cron run
 * (cheap; result cached per isolate). In production the app refuses to start
 * with development-only settings instead of silently running unsafely.
 */
export function checkConfig(env: Env, implementedProviders: readonly string[]): string[] {
  const problems: string[] = [];
  const allowedEnvs = ['production', 'staging', 'development', 'test'];
  if (!allowedEnvs.includes(env.ENVIRONMENT)) problems.push(`ENVIRONMENT must be one of ${allowedEnvs.join(', ')}`);
  if (!implementedProviders.includes(env.PAYMENT_PROVIDER)) {
    problems.push(`PAYMENT_PROVIDER "${env.PAYMENT_PROVIDER}" is not implemented (available: ${implementedProviders.join(', ')})`);
  }
  if (!['console', 'resend'].includes(env.MAIL_TRANSPORT)) problems.push('MAIL_TRANSPORT must be "console" or "resend"');
  if (!env.PAYMENT_CALLBACK_SECRET || env.PAYMENT_CALLBACK_SECRET.length < 32) {
    problems.push('PAYMENT_CALLBACK_SECRET must be set (at least 32 characters)');
  }
  if (!env.TURNSTILE_SECRET_KEY) problems.push('TURNSTILE_SECRET_KEY must be set');

  if (isProd(env)) {
    if (env.DEV_ADMIN_BYPASS !== undefined) problems.push('DEV_ADMIN_BYPASS must not be set in production');
    if (env.PAYMENT_PROVIDER === 'mock') problems.push('PAYMENT_PROVIDER=mock is not allowed in production');
    if (env.MAIL_TRANSPORT !== 'resend') problems.push('MAIL_TRANSPORT must be "resend" in production');
    if (!env.RESEND_API_KEY) problems.push('RESEND_API_KEY must be set in production');
    if (!env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD) problems.push('ACCESS_TEAM_DOMAIN and ACCESS_AUD must be set in production');
    if (!env.TURNSTILE_SITE_KEY) problems.push('TURNSTILE_SITE_KEY must be set in production');
    if (!env.SITE_URL.startsWith('https://')) problems.push('SITE_URL must use https in production');
    if (!env.ADMIN_URL?.startsWith('https://')) problems.push('ADMIN_URL must use https in production');
    if (adminOrigins(env).some((o) => !o.startsWith('https://'))) problems.push('ADMIN_ORIGINS must use https in production');
    if (adminOrigins(env).length === 0) problems.push('ADMIN_ORIGINS must list the admin panel origin in production');
  }
  if (env.MAIL_TRANSPORT === 'resend' && !env.RESEND_API_KEY) problems.push('RESEND_API_KEY is required for MAIL_TRANSPORT=resend');
  return problems;
}

/** DEV_ADMIN_BYPASS only ever works outside production, and only when explicitly "true". */
export const adminBypassEnabled = (env: Env): boolean => !isProd(env) && env.DEV_ADMIN_BYPASS === 'true';

/** Parsed ADMIN_ORIGINS (normalised origins). */
export function adminOrigins(env: Pick<Env, 'ADMIN_ORIGINS'>): string[] {
  return (env.ADMIN_ORIGINS ?? '')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}
