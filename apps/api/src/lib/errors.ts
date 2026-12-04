import type { z } from 'zod';
import { fieldErrors, type ApiErrorBody } from '@bindex/shared';

/** An error that maps 1:1 to a JSON error response. Messages are shown to users, so they are Turkish. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields?: Record<string, string>,
  ) {
    super(message);
    this.name = 'HttpError';
  }

  toBody(): ApiErrorBody {
    return { error: { code: this.code, message: this.message, ...(this.fields ? { fields: this.fields } : {}) } };
  }
}

export const badRequest = (message: string, code = 'bad_request') => new HttpError(400, code, message);
export const notFound = (message = 'Bulunamadı.') => new HttpError(404, 'not_found', message);
export const conflict = (message: string, code = 'conflict', fields?: Record<string, string>) => new HttpError(409, code, message, fields);
export const tooManyRequests = () =>
  new HttpError(429, 'rate_limited', 'Çok fazla deneme yaptın. Lütfen bir dakika sonra tekrar dene.');

/** Parses `data` with `schema` or throws a 422 with Turkish, per-field messages. */
export function parseOrThrow<S extends z.ZodType>(schema: S, data: unknown): z.output<S> {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw new HttpError(422, 'validation_error', 'Lütfen işaretli alanları kontrol et.', fieldErrors(result.error));
  }
  return result.data;
}

/** Reads a JSON body, turning malformed JSON into a 400 instead of a 500. */
export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw badRequest('İstek gövdesi geçerli bir JSON değil.', 'invalid_json');
  }
}
