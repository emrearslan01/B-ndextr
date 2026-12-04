import { ProviderNotImplementedError, type PaymentProvider } from './provider';

/**
 * iyzico adapter — SKELETON, not implemented yet.
 *
 * How to implement (Checkout Form, 3D Secure):
 *
 * 1. Secrets: `wrangler secret put IYZICO_API_KEY`, `IYZICO_SECRET_KEY`; add
 *    IYZICO_BASE_URL to [vars] (sandbox: https://sandbox-api.iyzipay.com,
 *    live: https://api.iyzipay.com) and the new fields to Env (src/env.ts).
 * 2. createPayment: POST /payment/iyzipos/checkoutform/initialize/auth/ecom with
 *      locale "tr", conversationId = order.id, price/paidPrice = order.totalKurus / 100
 *      as a decimal STRING ("3499.00"; build it from kuruş with integer math),
 *      currency "TRY", basketId = order.publicNo, callbackUrl = ctx.callbackUrl,
 *      buyer {id, name, surname, gsmNumber, email, identityNumber, ip: ctx.buyerIp,
 *      registrationAddress, city, country "Turkey"}, shippingAddress, billingAddress
 *      and basketItems (one per order_items row, itemType "PHYSICAL").
 *    Auth: "IYZWSv2" HMAC-SHA256 signature (see iyzico docs, "Authentication").
 *    Note: iyzico requires buyer.identityNumber. TCKN is optional in our checkout,
 *    so decide with the accountant/iyzico whether to require it or send the
 *    documented placeholder for buyers who did not enter one.
 *    Return { redirectUrl: paymentPageUrl } (the checkout page only follows
 *    redirects; an embedded checkoutFormContent would need CSP changes)
 *    and providerRef = token.
 * 3. verifyCallback: iyzico POSTs `token` to callbackUrl. Never trust the POST
 *    itself: call /payment/iyzipos/checkoutform/auth/ecom/detail with the token,
 *    verify the response signature, then map paymentStatus SUCCESS → 'paid'
 *    (anything else → 'failed'), conversationId → orderId, paidPrice → amountKurus
 *    (parse the decimal string to kuruş without floats), token → providerRef.
 *    Store the response as `raw` (iyzico never returns full card numbers).
 * 4. refund: POST /payment/refund per paymentTransactionId (amount as decimal string).
 * 5. Set `implemented: true`, add the adapter to registry.ts, add a CSP entry for
 *    iyzico's form/script domains (apps/web/integrations/security-headers.ts,
 *    form-action/script-src/frame-src) and run the contract tests in
 *    apps/api/test/payments.test.ts against the sandbox.
 */
export const iyzicoProvider: PaymentProvider = {
  id: 'iyzico',
  implemented: false,
  createPayment() {
    throw new ProviderNotImplementedError('iyzico adapter is not implemented yet');
  },
  verifyCallback() {
    throw new ProviderNotImplementedError('iyzico adapter is not implemented yet');
  },
  refund() {
    throw new ProviderNotImplementedError('iyzico adapter is not implemented yet');
  },
};
