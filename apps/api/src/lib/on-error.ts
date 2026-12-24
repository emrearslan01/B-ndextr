import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { AppEnv } from '../env';
import { HttpError } from './errors';
import { log } from './log';

/** Turns anything thrown in a route into a JSON answer. */
export function onError(err: Error, c: Context<AppEnv>): Response {
  if (err instanceof HttpError) return c.json(err.toBody(), err.status as 400);
  if (err instanceof HTTPException) {
    return c.json({ error: { code: 'http_error', message: err.message || 'İstek işlenemedi.' } }, err.status);
  }
  log.error('request.unhandled', { requestId: c.get('requestId'), path: c.req.path, error: err });
  return c.json({ error: { code: 'internal_error', message: 'Beklenmeyen bir hata oluştu. Lütfen tekrar dene.' } }, 500);
}
