import type { ApiErrorBody, ProductsResponse } from '@bindex/shared';
import { SHOWCASE } from '../../lib/showcase';
import { showcaseProducts } from './showcase-catalog';

/** Error thrown for any non-2xx API response. `fields` maps "contact.email" → Turkish message. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields: Record<string, string> = {},
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

const NETWORK_MESSAGE = 'Bağlantı kurulamadı. İnternet bağlantını kontrol edip tekrar dene.';

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      headers: { Accept: 'application/json', ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...init.headers },
      credentials: 'same-origin',
    });
  } catch {
    throw new ApiError(0, 'network_error', NETWORK_MESSAGE);
  }
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const err = (body as ApiErrorBody | null)?.error;
    throw new ApiError(res.status, err?.code ?? 'http_error', err?.message ?? 'Beklenmeyen bir hata oluştu. Lütfen tekrar dene.', err?.fields);
  }
  return body as T;
}

export const postJson = <T>(path: string, data: unknown, headers: Record<string, string> = {}): Promise<T> =>
  apiFetch<T>(path, { method: 'POST', body: JSON.stringify(data), headers });

let productsPromise: Promise<ProductsResponse> | null = null;

/** GET /api/products, fetched once per page load. */
export function getProducts(): Promise<ProductsResponse> {
  if (SHOWCASE) return Promise.resolve(showcaseProducts);
  productsPromise ??= apiFetch<ProductsResponse>('/api/products').catch((e: unknown) => {
    productsPromise = null; // allow a retry later
    throw e;
  });
  return productsPromise;
}
