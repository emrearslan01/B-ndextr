import type { MiddlewareHandler } from 'hono';
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';
import { adminBypassEnabled, adminOrigins, type AppEnv, type Env } from '../env';
import { HttpError } from '../lib/errors';
import { log } from '../lib/log';

/**
 * Cloudflare Access guard for /admin and /api/admin/*.
 *
 * Access sits in front of these paths at the edge, but the Worker does not trust
 * that alone: every request must carry a Cf-Access-Jwt-Assertion header whose
 * signature (team JWKS), issuer and audience (the Access application's AUD tag)
 * verify. The verified e-mail becomes the actor of every admin action.
 *
 * DEV_ADMIN_BYPASS=true skips this outside production only (see env.ts; the
 * config guard refuses to start production with the variable set at all).
 */

const jwksCache = new Map<string, JWTVerifyGetKey>();

export function teamOrigin(teamDomain: string): string {
  return `https://${teamDomain.replace(/^https?:\/\//, '').replace(/\/+$/, '')}`;
}

function jwksFor(teamDomain: string): JWTVerifyGetKey {
  const origin = teamOrigin(teamDomain);
  let jwks = jwksCache.get(origin);
  if (!jwks) {
    jwks = createRemoteJWKSet(new URL(`${origin}/cdn-cgi/access/certs`), { cooldownDuration: 30_000, cacheMaxAge: 10 * 60_000 });
    jwksCache.set(origin, jwks);
  }
  return jwks;
}

const unauthorized = () => new HttpError(401, 'unauthorized', 'Bu alana erişim için yönetici girişi gerekli.');

export async function verifyAccessJwt(token: string, teamDomain: string, aud: string): Promise<string> {
  const { payload } = await jwtVerify(token, jwksFor(teamDomain), {
    issuer: teamOrigin(teamDomain),
    audience: aud,
    algorithms: ['RS256'],
    clockTolerance: 30,
  });
  const email = typeof payload['email'] === 'string' ? payload['email'].trim().toLowerCase() : '';
  if (!email) throw new Error('token without email');
  return email;
}

/**
 * In production the admin API answers only on the admin panel's host(s), i.e.
 * requests the panel Worker forwards over its service binding. On the shop's
 * own domain and on workers.dev it does not exist (404), so a leaked or
 * mis-scoped Access token cannot be used there. Outside production (local dev,
 * tests) every host is accepted.
 */
export function adminHostAllowed(env: Pick<Env, 'ENVIRONMENT' | 'ADMIN_ORIGINS'>, requestUrl: string): boolean {
  if (env.ENVIRONMENT !== 'production') return true;
  const host = new URL(requestUrl).host;
  return adminOrigins(env).some((o) => {
    try {
      return new URL(o).host === host;
    } catch {
      return false;
    }
  });
}

export const adminAuth: MiddlewareHandler<AppEnv> = async (c, next) => {
  c.header('Cache-Control', 'no-store');
  c.header('X-Robots-Tag', 'noindex, nofollow');
  if (!adminHostAllowed(c.env, c.req.url)) throw new HttpError(404, 'not_found', 'Bulunamadı.');

  // CSRF: state-changing admin calls must be JSON from this origin or the admin panel's (ADMIN_ORIGINS).
  if (!['GET', 'HEAD'].includes(c.req.method)) {
    const origin = c.req.header('Origin');
    if (origin && origin !== new URL(c.req.url).origin && !adminOrigins(c.env).includes(origin)) throw new HttpError(403, 'forbidden_origin', 'İzin verilmeyen istek kaynağı.');
    if (c.req.method !== 'DELETE' && !(c.req.header('Content-Type') ?? '').startsWith('application/json')) {
      throw new HttpError(415, 'unsupported_media_type', 'İstek JSON olmalı.');
    }
  }

  if (adminBypassEnabled(c.env)) {
    c.set('adminEmail', 'dev@localhost');
    return next();
  }

  const token = c.req.header('Cf-Access-Jwt-Assertion');
  if (!token || !c.env.ACCESS_TEAM_DOMAIN || !c.env.ACCESS_AUD) throw unauthorized();
  let email: string;
  try {
    email = await verifyAccessJwt(token, c.env.ACCESS_TEAM_DOMAIN, c.env.ACCESS_AUD);
  } catch (error) {
    log.warn('admin.jwt_rejected', { reason: error instanceof Error ? error.name : 'unknown' });
    throw unauthorized();
  }
  c.set('adminEmail', email);
  await next();
};
