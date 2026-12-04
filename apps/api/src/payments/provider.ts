import type { Env } from '../env';
import type { OrderItemRow, OrderRow } from '../db/schema';

/**
 * Provider-independent payment interface. Every adapter (mock, iyzico, PayTR, …)
 * implements it; the rest of the app never talks to a provider directly.
 */

export interface PaymentContext {
  env: Env;
  /** Absolute origin, e.g. https://bindextr.com */
  siteUrl: string;
  /** Where the provider must POST its result: {siteUrl}/api/payments/callback/{provider} */
  callbackUrl: string;
  /** Buyer IP (iyzico requires it). */
  buyerIp: string;
}

export interface CreatePaymentResult {
  /** Send the buyer here (hosted payment page)… */
  redirectUrl?: string;
  /** …or render this HTML (provider's embedded form). */
  formHtml?: string;
  /** Provider's reference for this payment attempt; stored on the order. */
  providerRef: string;
}

export interface VerifiedCallback {
  orderId: string;
  status: 'paid' | 'failed';
  providerRef: string;
  /** Amount the provider says was charged, in kuruş. Compared with the order total. */
  amountKurus: number;
  /** Provider payload, stored verbatim in payment_events. Must not contain card data. */
  raw: unknown;
}

export interface RefundResult {
  refundRef: string;
}

export interface PaymentProvider {
  readonly id: string;
  /** false for skeleton adapters; the app refuses to start with an unimplemented provider. */
  readonly implemented: boolean;
  createPayment(order: OrderRow, items: OrderItemRow[], ctx: PaymentContext): Promise<CreatePaymentResult>;
  /** Verifies the signature of an incoming callback. Throws CallbackSignatureError when invalid. */
  verifyCallback(request: Request, ctx: PaymentContext): Promise<VerifiedCallback>;
  refund(order: OrderRow, amountKurus: number, ctx: PaymentContext): Promise<RefundResult>;
}

export class CallbackSignatureError extends Error {
  override name = 'CallbackSignatureError';
  constructor(
    message: string,
    readonly raw: unknown,
  ) {
    super(message);
  }
}

export class ProviderNotImplementedError extends Error {
  override name = 'ProviderNotImplementedError';
}
