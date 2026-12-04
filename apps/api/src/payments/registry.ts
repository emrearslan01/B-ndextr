import type { Env } from '../env';
import { iyzicoProvider } from './iyzico';
import { mockProvider } from './mock';
import { paytrProvider } from './paytr';
import type { PaymentProvider } from './provider';

const PROVIDERS: Readonly<Record<string, PaymentProvider>> = {
  mock: mockProvider,
  iyzico: iyzicoProvider,
  paytr: paytrProvider,
};

/** Providers that can actually take payments. The config guard rejects any other. */
export const IMPLEMENTED_PROVIDERS: readonly string[] = Object.values(PROVIDERS)
  .filter((p) => p.implemented)
  .map((p) => p.id);

/** The active provider (PAYMENT_PROVIDER). The config guard guarantees it exists and is implemented. */
export function activeProvider(env: Env): PaymentProvider {
  const provider = PROVIDERS[env.PAYMENT_PROVIDER];
  if (!provider?.implemented) throw new Error(`payment provider ${env.PAYMENT_PROVIDER} unavailable`);
  return provider;
}

/** Provider by id, for callbacks (a callback may arrive for the provider an order was created with). */
export function providerById(id: string): PaymentProvider | null {
  const provider = PROVIDERS[id];
  return provider?.implemented ? provider : null;
}
