import { describe, expect, it } from 'vitest';
import { ORDER_STATUSES, assertTransition, canTransition, InvalidTransitionError, type OrderStatus } from '../src/order-status';

const allowed: Array<[OrderStatus, OrderStatus]> = [
  ['pending_payment', 'paid'],
  ['pending_payment', 'payment_failed'],
  ['pending_payment', 'expired'],
  ['paid', 'preparing'],
  ['paid', 'cancelled'],
  ['preparing', 'shipped'],
  ['preparing', 'cancelled'],
  ['shipped', 'delivered'],
  ['cancelled', 'refunded'],
];

describe('order state machine', () => {
  it('allows exactly the documented transitions', () => {
    const key = (a: string, b: string) => `${a}>${b}`;
    const allowedKeys = new Set(allowed.map(([a, b]) => key(a, b)));
    for (const from of ORDER_STATUSES) {
      for (const to of ORDER_STATUSES) {
        expect(canTransition(from, to), key(from, to)).toBe(allowedKeys.has(key(from, to)));
      }
    }
  });

  it('throws a Turkish error for invalid transitions', () => {
    expect(() => assertTransition('delivered', 'paid')).toThrow(InvalidTransitionError);
    expect(() => assertTransition('shipped', 'cancelled')).toThrow(/Kargoya verildi → İptal edildi/);
    expect(() => assertTransition('expired', 'paid')).toThrow();
  });

  it('has terminal states', () => {
    for (const s of ['delivered', 'payment_failed', 'expired', 'refunded'] as const) {
      expect(ORDER_STATUSES.some((to) => canTransition(s, to))).toBe(false);
    }
  });
});
