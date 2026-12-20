/**
 * Order state machine.
 *
 *   pending_payment → paid → preparing → shipped → delivered
 *   pending_payment → payment_failed | expired
 *   paid | preparing → cancelled → refunded
 */

export const ORDER_STATUSES = [
  'pending_payment',
  'paid',
  'preparing',
  'shipped',
  'delivered',
  'payment_failed',
  'expired',
  'cancelled',
  'refunded',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

const TRANSITIONS: Readonly<Record<OrderStatus, readonly OrderStatus[]>> = {
  pending_payment: ['paid', 'payment_failed', 'expired'],
  paid: ['preparing', 'cancelled'],
  preparing: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  // Return under the 14-day withdrawal right (or a defect): refund after delivery.
  delivered: ['refunded'],
  payment_failed: [],
  expired: [],
  cancelled: ['refunded'],
  refunded: [],
};

export const ORDER_STATUS_LABELS: Readonly<Record<OrderStatus, string>> = {
  pending_payment: 'Ödeme bekleniyor',
  paid: 'Ödendi',
  preparing: 'Hazırlanıyor',
  shipped: 'Kargoya verildi',
  delivered: 'Teslim edildi',
  payment_failed: 'Ödeme başarısız',
  expired: 'Süresi doldu',
  cancelled: 'İptal edildi',
  refunded: 'İade edildi',
};

export function isOrderStatus(value: unknown): value is OrderStatus {
  return typeof value === 'string' && (ORDER_STATUSES as readonly string[]).includes(value);
}

export function nextStatuses(from: OrderStatus): readonly OrderStatus[] {
  return TRANSITIONS[from];
}

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export class InvalidTransitionError extends Error {
  constructor(
    readonly from: OrderStatus,
    readonly to: OrderStatus,
  ) {
    super(`Geçersiz durum geçişi: ${ORDER_STATUS_LABELS[from]} → ${ORDER_STATUS_LABELS[to]}`);
    this.name = 'InvalidTransitionError';
  }
}

export function assertTransition(from: OrderStatus, to: OrderStatus): void {
  if (!canTransition(from, to)) throw new InvalidTransitionError(from, to);
}

/** Statuses in which stock is still held as a reservation (not yet deducted). */
export const RESERVING_STATUSES: readonly OrderStatus[] = ['pending_payment'];

/** Statuses an admin may set by hand; the rest are driven by payment/cron. */
export const ADMIN_SETTABLE_STATUSES: readonly OrderStatus[] = ['preparing', 'shipped', 'delivered', 'cancelled', 'refunded'];
