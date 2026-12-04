import { z } from 'zod';
import { base64UrlDecode, base64UrlEncode, hmacSha256Hex, randomToken, sha256Hex, timingSafeEqual } from '../lib/crypto';
import { CallbackSignatureError, type PaymentProvider } from './provider';

/**
 * Local test provider. Behaves like a hosted payment page:
 *
 *   createPayment  → stores a one-time session, returns /api/payments/mock/:token
 *   test page      → "Başarılı öde" / "Başarısız" buttons (routes/payments.ts)
 *   outcome        → browser auto-POSTs an HMAC-signed payload to
 *                    /api/payments/callback/mock, exactly like a real provider.
 *
 * Refused in production by the config guard (env.ts).
 */

export const MOCK_SESSION_TTL_MS = 30 * 60 * 1000;
/** Callbacks older than this are rejected even with a valid signature (replay window). */
export const MOCK_CALLBACK_MAX_AGE_MS = 60 * 60 * 1000;

export const mockPayloadSchema = z.object({
  orderId: z.string().min(1),
  providerRef: z.string().min(1),
  status: z.enum(['paid', 'failed']),
  amountKurus: z.number().int().nonnegative(),
  issuedAt: z.number().int(),
});
export type MockPayload = z.infer<typeof mockPayloadSchema>;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export async function signMockPayload(secret: string, payload: MockPayload): Promise<{ payload: string; signature: string }> {
  const encoded = base64UrlEncode(encoder.encode(JSON.stringify(payload)));
  return { payload: encoded, signature: await hmacSha256Hex(secret, encoded) };
}

export const mockProvider: PaymentProvider = {
  id: 'mock',
  implemented: true,

  async createPayment(order, _items, ctx) {
    const token = randomToken(32);
    const providerRef = `mock_${randomToken(12)}`;
    await ctx.env.DB.prepare(
      `INSERT INTO payment_sessions (token_hash, order_id, provider, amount_kurus, expires_at) VALUES (?, ?, 'mock', ?, ?)`,
    )
      .bind(await sha256Hex(token), order.id, order.totalKurus, Math.min(order.expiresAt, Date.now() + MOCK_SESSION_TTL_MS))
      .run();
    return { redirectUrl: `/api/payments/mock/${token}`, providerRef };
  },

  async verifyCallback(request, ctx) {
    const form = await request.formData();
    const payload = String(form.get('payload') ?? '');
    const signature = String(form.get('signature') ?? '');
    const raw = { payload, signature: signature ? '[present]' : '[missing]' };
    const secret = ctx.env.PAYMENT_CALLBACK_SECRET ?? '';

    if (!payload || !/^[0-9a-f]{64}$/.test(signature)) throw new CallbackSignatureError('missing payload or signature', raw);
    const expected = await hmacSha256Hex(secret, payload);
    if (!timingSafeEqual(expected, signature)) throw new CallbackSignatureError('signature mismatch', raw);

    let data: MockPayload;
    try {
      data = mockPayloadSchema.parse(JSON.parse(decoder.decode(base64UrlDecode(payload))));
    } catch {
      throw new CallbackSignatureError('malformed payload', raw);
    }
    if (Date.now() - data.issuedAt > MOCK_CALLBACK_MAX_AGE_MS) throw new CallbackSignatureError('callback too old', raw);

    return { orderId: data.orderId, status: data.status, providerRef: data.providerRef, amountKurus: data.amountKurus, raw: data };
  },

  async refund() {
    return { refundRef: `mock_refund_${randomToken(12)}` };
  },
};
