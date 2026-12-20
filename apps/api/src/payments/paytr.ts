import { ProviderNotImplementedError, type PaymentProvider } from './provider';

/**
 * PayTR adapter — SKELETON, not implemented yet.
 *
 * How to implement (iFrame API):
 *
 * 1. Secrets: PAYTR_MERCHANT_ID, PAYTR_MERCHANT_KEY, PAYTR_MERCHANT_SALT
 *    (`wrangler secret put …`) and their Env fields.
 * 2. createPayment: POST https://www.paytr.com/odeme/api/get-token with
 *      merchant_oid = order.publicNo without dashes (PayTR allows only alphanumerics),
 *      payment_amount = order.totalKurus (PayTR already expects kuruş as an integer),
 *      user_basket = base64(JSON [[name, unit price "3499.00", qty], …]),
 *      user_ip = ctx.buyerIp, merchant_ok_url / merchant_fail_url = /odeme/sonuc,
 *      paytr_token = base64(HMAC-SHA256(merchant_key, concat(fields) + merchant_salt)).
 *    Return { formHtml: <iframe src="https://www.paytr.com/odeme/guvenli/{token}"> }
 *    and providerRef = merchant_oid.
 * 3. verifyCallback: PayTR POSTs server-to-server to the "Bildirim URL" (set it to
 *    ctx.callbackUrl in the PayTR panel). Verify
 *      hash = base64(HMAC-SHA256(merchant_key, merchant_oid + merchant_salt + status + total_amount))
 *    with a constant-time compare, map status "success" → 'paid', total_amount → amountKurus.
 *    The route must answer the plain text "OK" for PayTR (see routes/payments.ts).
 * 4. refund: POST https://www.paytr.com/odeme/iade with its own paytr_token.
 * 5. Set `implemented: true`, register it in registry.ts, allow frame-src
 *    https://www.paytr.com in the CSP and run the payment contract tests.
 */
export const paytrProvider: PaymentProvider = {
  id: 'paytr',
  implemented: false,
  createPayment() {
    throw new ProviderNotImplementedError('PayTR adapter is not implemented yet');
  },
  verifyCallback() {
    throw new ProviderNotImplementedError('PayTR adapter is not implemented yet');
  },
  refund() {
    throw new ProviderNotImplementedError('PayTR adapter is not implemented yet');
  },
};
