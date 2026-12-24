import { calculateTotals, formatKurus, MAX_QTY_PER_LINE, variantName, type ProductsResponse, type PublicVariant } from '@bindex/shared';
import { COVER, PULLS } from '../config';
import { isEn, t } from '../i18n';
import { getProducts } from './api';
import { cartCount, onCartChange, readCart, removeFromCart, setQty, type CartLine } from './cart';

const $ = <E extends Element = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector<E>(sel);

let dialog: HTMLDialogElement | null = null;
let lastFocus: HTMLElement | null = null;

export function openCart(): void {
  if (!dialog) return;
  lastFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  if (!dialog.open) dialog.showModal();
  document.documentElement.classList.add('bx-noscroll');
  $<HTMLButtonElement>('[data-cart-close]', dialog)?.focus();
}

export function closeCart(): void {
  if (!dialog?.open) return;
  dialog.classList.add('is-closing');
  const done = (): void => {
    dialog?.classList.remove('is-closing');
    dialog?.close();
  };
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) done();
  else setTimeout(done, 220);
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text !== undefined) node.textContent = text;
  return node;
}

/** "Gece Siyahı · Mor çekecek" from the catalogue, or the English names on English pages. */
function variantLabel(v: PublicVariant): string {
  const color = v.color === COVER.id ? COVER : null, pull = PULLS.find((p) => p.id === v.pull);
  return isEn && color && pull ? `${color.nameEn} · ${pull.nameEn} zipper pull` : variantName(v.colorName, v.pullName);
}

function lineView(line: CartLine, v: PublicVariant | undefined, imageUrl: string): HTMLElement {
  const li = el('li', { class: 'bx-line' });
  const img = el('img', { class: 'bx-line__img', src: imageUrl, alt: '', width: '72', height: '72', loading: 'lazy', decoding: 'async' });
  li.append(img);

  const info = el('div', { class: 'bx-line__info' });
  info.append(el('p', { class: 'bx-line__name' }, document.documentElement.lang === 'en' ? 'BINDEX Standard' : 'BINDEX Standart'));
  info.append(el('p', { class: 'bx-line__variant' }, v ? variantLabel(v) : line.sku));
  if (line.customName) {
    const name = el('p', { class: 'bx-line__variant' }, t('İsim: ', 'Name: '));
    name.append(el('b', { class: 'bx-line__custom' }, line.customName));
    info.append(name);
  }
  if (v?.stockMode === 'preorder') {
    info.append(el('p', { class: 'bx-line__eta' }, isEn ? 'Pre-order' : v.preorderEtaText ? `Ön sipariş · Tahmini kargo: ${v.preorderEtaText}` : 'Ön sipariş'));
  }
  if (!v || !v.purchasable) info.append(el('p', { class: 'bx-line__error', role: 'alert' }, t('Bu ürün şu an satışta değil. Lütfen sepetten çıkar.', 'This item is not for sale right now. Please remove it.')));

  const controls = el('div', { class: 'bx-line__controls' });
  const label = [v ? variantLabel(v) : line.sku, line.customName].filter(Boolean).join(', ');
  const minus = el('button', { type: 'button', class: 'bx-qty__btn', 'aria-label': t(`${label}: adedi azalt`, `${label}: decrease quantity`) }, '−');
  const qty = el('span', { class: 'bx-qty__value', 'aria-live': 'polite', 'aria-label': t(`Adet: ${line.qty}`, `Quantity: ${line.qty}`) }, String(line.qty));
  const plus = el('button', { type: 'button', class: 'bx-qty__btn', 'aria-label': t(`${label}: adedi artır`, `${label}: increase quantity`) }, '+');
  const maxQty = v?.stockMode === 'in_stock' && v.availableQty !== null ? Math.min(v.availableQty, MAX_QTY_PER_LINE) : MAX_QTY_PER_LINE;
  minus.disabled = line.qty <= 1;
  plus.disabled = line.qty >= maxQty;
  minus.addEventListener('click', () => setQty(line, line.qty - 1));
  plus.addEventListener('click', () => setQty(line, line.qty + 1));
  const stepper = el('div', { class: 'bx-qty', role: 'group', 'aria-label': t('Adet', 'Quantity') });
  stepper.append(minus, qty, plus);
  const remove = el('button', { type: 'button', class: 'bx-line__remove' }, t('Kaldır', 'Remove'));
  remove.setAttribute('aria-label', t(`${label} ürününü sepetten kaldır`, `Remove ${label} from the cart`));
  remove.addEventListener('click', () => removeFromCart(line));
  controls.append(stepper, remove);
  info.append(controls);
  li.append(info);

  li.append(el('p', { class: 'bx-line__price' }, v ? formatKurus(v.priceKurus * line.qty) : '—'));
  return li;
}

function render(lines: readonly CartLine[], data: ProductsResponse | null): void {
  const count = cartCount(lines);
  document.querySelectorAll<HTMLElement>('[data-cart-count]').forEach((b) => {
    b.textContent = String(count);
    b.hidden = count === 0;
  });
  document.querySelectorAll<HTMLElement>('[data-cart-open]').forEach((b) => b.setAttribute('aria-label', count ? t(`Sepet, ${count} ürün`, `Cart, ${count} items`) : t('Sepet, boş', 'Cart, empty')));
  if (!dialog) return;

  const body = $('[data-cart-body]', dialog)!;
  const foot = $('[data-cart-foot]', dialog)!;
  body.replaceChildren();

  if (lines.length === 0) {
    const empty = el('div', { class: 'bx-drawer__empty' });
    empty.append(el('p', { class: 'bx-drawer__empty-title' }, t('Sepetin boş.', 'Your cart is empty.')));
    const link = el('a', { href: t('/magaza', '/en/shop'), class: 'bx-link-md' }, t('Mağazaya göz at ›', 'Visit the shop ›'));
    link.addEventListener('click', () => closeCart());
    empty.append(link);
    body.append(empty);
    foot.hidden = true;
    return;
  }
  if (!data) {
    body.append(el('p', { class: 'bx-drawer__loading' }, t('Fiyatlar yükleniyor…', 'Loading prices…')));
    foot.hidden = true;
    return;
  }

  const bySku = new Map(data.product.variants.map((v) => [v.sku, v]));
  const list = el('ul', { class: 'bx-lines' });
  for (const line of lines) list.append(lineView(line, bySku.get(line.sku), data.product.imageUrl));
  body.append(list);

  const priced = lines.flatMap((l) => {
    const v = bySku.get(l.sku);
    return v ? [{ unitPriceKurus: v.priceKurus, qty: l.qty }] : [];
  });
  const totals = calculateTotals(priced, data.shipping, data.vatRateBp);
  $('[data-cart-subtotal]', foot)!.textContent = formatKurus(totals.subtotalKurus);
  $('[data-cart-shipping]', foot)!.textContent = totals.shippingKurus === 0 ? t('Ücretsiz', 'Free') : formatKurus(totals.shippingKurus);
  $('[data-cart-total]', foot)!.textContent = formatKurus(totals.totalKurus);

  const hint = $('[data-cart-hint]', foot)!;
  const threshold = data.shipping.freeShippingThresholdKurus;
  const blocked = lines.some((l) => !bySku.get(l.sku)?.purchasable);
  if (blocked) {
    hint.textContent = t('Satışta olmayan ürünleri kaldırınca ödemeye geçebilirsin.', 'Remove the unavailable items to check out.');
    hint.hidden = false;
  } else if (threshold !== null && totals.shippingKurus > 0) {
    hint.textContent = t(`${formatKurus(threshold - totals.subtotalKurus)} daha ekle, kargo ücretsiz olsun.`, `Add ${formatKurus(threshold - totals.subtotalKurus)} more for free shipping.`);
    hint.hidden = false;
  } else hint.hidden = true;
  const checkout = $<HTMLAnchorElement>('a[href="/odeme"]', foot)!;
  checkout.toggleAttribute('aria-disabled', blocked);
  checkout.tabIndex = blocked ? -1 : 0;
  foot.hidden = false;
}

export function initCart(): void {
  dialog = document.querySelector<HTMLDialogElement>('#bx-cart');
  let data: ProductsResponse | null = null;
  const rerender = (): void => render(readCart(), data);

  document.querySelectorAll('[data-cart-open]').forEach((b) => b.addEventListener('click', () => openCart()));
  if (dialog) {
    $('[data-cart-close]', dialog)?.addEventListener('click', () => closeCart());
    // click on the backdrop (outside the panel) closes
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) closeCart();
    });
    dialog.addEventListener('cancel', (e) => {
      e.preventDefault();
      closeCart();
    });
    dialog.addEventListener('close', () => {
      document.documentElement.classList.remove('bx-noscroll');
      lastFocus?.focus();
    });
    $('[data-cart-foot] a[href="/odeme"]', dialog)?.addEventListener('click', (e) => {
      if ((e.currentTarget as HTMLElement).hasAttribute('aria-disabled')) e.preventDefault();
    });
  }

  onCartChange(rerender);
  rerender();
  if (readCart().length > 0 || dialog) {
    getProducts()
      .then((res) => {
        data = res;
        rerender();
      })
      .catch(() => {
        /* drawer keeps showing "loading"; checkout re-validates anyway */
      });
  }
}
