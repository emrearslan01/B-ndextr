import { customNameSchema, MAX_LINES, MAX_QTY_PER_LINE } from '@bindex/shared';

/**
 * Browser-side cart. Only SKUs, quantities and the name for the cover are stored; prices always come from
 * the API and the server recalculates everything when the order is placed.
 */

export interface CartLine {
  sku: string;
  qty: number;
  /** Name printed on the cover. */
  customName?: string;
}

/** The same product with another name is a line of its own. */
const sameLine = (a: Omit<CartLine, 'qty'>, b: Omit<CartLine, 'qty'>): boolean => a.sku === b.sku && a.customName === b.customName;

const KEY = 'bindex.cart.v1';
type Listener = (lines: readonly CartLine[]) => void;
const listeners = new Set<Listener>();

function sanitize(value: unknown): CartLine[] {
  if (!Array.isArray(value)) return [];
  const out: CartLine[] = [];
  for (const v of value) {
    if (!v || typeof v !== 'object') continue;
    const { sku, qty, customName } = v as Record<string, unknown>;
    if (typeof sku !== 'string' || !/^BDX-[A-Z]{3}-[A-Z]{3}$/.test(sku)) continue;
    if (typeof qty !== 'number' || !Number.isInteger(qty) || qty < 1) continue;
    const name = customNameSchema.safeParse(customName);
    const line: CartLine = { sku, qty: Math.min(qty, MAX_QTY_PER_LINE), ...(name.success ? { customName: name.data } : {}) };
    if (!out.some((l) => sameLine(l, line))) out.push(line);
  }
  return out.slice(0, MAX_LINES);
}

export function readCart(): CartLine[] {
  try {
    return sanitize(JSON.parse(localStorage.getItem(KEY) ?? '[]'));
  } catch {
    return [];
  }
}

function write(lines: CartLine[]): void {
  const clean = sanitize(lines);
  try {
    localStorage.setItem(KEY, JSON.stringify(clean));
  } catch {
    /* private mode / quota: the cart simply does not persist */
  }
  listeners.forEach((fn) => fn(clean));
}

export function addToCart(sku: string, qty = 1, customName?: string): void {
  const added: CartLine = { sku, qty, ...(customName ? { customName } : {}) };
  const lines = readCart();
  const line = lines.find((l) => sameLine(l, added));
  if (line) line.qty = Math.min(line.qty + qty, MAX_QTY_PER_LINE);
  else lines.push(added);
  write(lines);
}

export function setQty(line: CartLine, qty: number): void {
  write(qty < 1 ? readCart().filter((l) => !sameLine(l, line)) : readCart().map((l) => (sameLine(l, line) ? { ...l, qty } : l)));
}

export const removeFromCart = (line: CartLine): void => setQty(line, 0);
export const clearCart = (): void => write([]);
export const cartCount = (lines: readonly CartLine[] = readCart()): number => lines.reduce((n, l) => n + l.qty, 0);

export function onCartChange(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// Keep tabs in sync.
window.addEventListener('storage', (e) => {
  if (e.key === KEY) listeners.forEach((fn) => fn(readCart()));
});
