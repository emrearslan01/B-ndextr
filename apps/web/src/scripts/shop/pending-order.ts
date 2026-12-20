/**
 * The order number + one-time access token returned when an order is created.
 * Kept in sessionStorage (this tab only) so the result page can show the order
 * without putting the token in a URL.
 */
export interface PendingOrder {
  publicNo: string;
  accessToken: string;
}

const KEY = 'bindex.order.pending.v1';

export function savePendingOrder(o: PendingOrder): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(o));
  } catch {
    /* private mode: the result page falls back to order tracking */
  }
}

export function readPendingOrder(): PendingOrder | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Partial<PendingOrder> | null;
    return v && typeof v.publicNo === 'string' && typeof v.accessToken === 'string' ? { publicNo: v.publicNo, accessToken: v.accessToken } : null;
  } catch {
    return null;
  }
}
