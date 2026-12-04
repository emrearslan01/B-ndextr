import type { Env } from '../env';
import { HttpError } from './errors';
import { log } from './log';

const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

interface SiteverifyResponse {
  success: boolean;
  'error-codes'?: string[];
  action?: string;
}

/**
 * Verifies a Cloudflare Turnstile token server-side. Throws a 400 with a Turkish
 * message when the challenge failed; a 503 when Cloudflare cannot be reached
 * (fail closed: no order without a verified challenge).
 */
export async function verifyTurnstile(env: Env, token: string, ip: string, expectedAction?: string): Promise<void> {
  const secret = env.TURNSTILE_SECRET_KEY;
  if (!secret) throw new HttpError(503, 'turnstile_unconfigured', 'Doğrulama hizmeti yapılandırılmamış.');

  const form = new FormData();
  form.append('secret', secret);
  form.append('response', token);
  form.append('remoteip', ip);
  form.append('idempotency_key', crypto.randomUUID());

  let data: SiteverifyResponse;
  try {
    const res = await fetch(VERIFY_URL, { method: 'POST', body: form });
    data = await res.json<SiteverifyResponse>();
  } catch (error) {
    log.error('turnstile.unreachable', { error });
    throw new HttpError(503, 'turnstile_unavailable', 'Robot doğrulaması şu an yapılamıyor. Lütfen biraz sonra tekrar dene.');
  }

  const actionOk = expectedAction === undefined || data.action === undefined || data.action === expectedAction;
  if (!data.success || !actionOk) {
    log.warn('turnstile.failed', { codes: data['error-codes'] ?? [] });
    throw new HttpError(400, 'turnstile_failed', 'Robot doğrulaması başarısız oldu. Lütfen tekrar dene.', {
      turnstileToken: 'Robot doğrulaması başarısız oldu. Lütfen tekrar dene.',
    });
  }
}
