import { customNameOf, formatKurus, MAX_QTY_PER_LINE, type ProductsResponse, type PublicVariant } from '@bindex/shared';
import { SHOWCASE } from '../../lib/showcase';
import { DEFAULT_SELECTION } from '../config';
import { isEn, t } from '../i18n';
import type { Selection } from '../configurator';
import { getProducts } from './api';
import { addToCart } from './cart';
import { openCart } from './drawer';

/** Text shown next to the price for a variant. */
export function stockLabel(v: PublicVariant): string {
  if (SHOWCASE) return t('KDV dahil · Yakında satışta', 'VAT included · On sale soon');
  if (v.stockMode === 'unavailable' || !v.purchasable) return t('Tükendi', 'Sold out');
  // The estimated shipping text comes from the catalogue, which is Turkish only.
  if (v.stockMode === 'preorder' && isEn) return 'Pre-order';
  if (v.stockMode === 'preorder') return v.preorderEtaText ? `Ön sipariş · ${v.preorderEtaText}` : 'Ön sipariş';
  if (v.availableQty !== null && v.availableQty <= 3) return t(`Son ${v.availableQty} adet`, `Only ${v.availableQty} left`);
  return t('Stokta', 'In stock');
}

/**
 * Connects the shop page to the catalogue: shows the price and availability of
 * the chosen variant and adds it to the cart.
 */
export function initProductOffer(section: HTMLElement | null): void {
  if (!section) return;
  const price = section.querySelector<HTMLElement>('[data-offer-price]');
  const status = section.querySelector<HTMLElement>('[data-offer-status]');
  const button = section.querySelector<HTMLButtonElement>('[data-offer-add]');
  if (!price || !status || !button) return;

  // Quantity stepper
  const qtyValue = section.querySelector<HTMLElement>('[data-qty-value]');
  const qtyButtons = section.querySelectorAll<HTMLButtonElement>('[data-qty-step]');
  let qty = 1;
  const renderQty = (): void => {
    const max = current?.stockMode === 'in_stock' && current.availableQty !== null ? Math.min(current.availableQty, MAX_QTY_PER_LINE) : MAX_QTY_PER_LINE;
    qty = Math.max(1, Math.min(qty, max));
    if (qtyValue) qtyValue.textContent = String(qty);
    qtyButtons.forEach((b) => (b.disabled = !current?.purchasable || (Number(b.dataset.qtyStep) < 0 ? qty <= 1 : qty >= max)));
  };
  qtyButtons.forEach((b) =>
    b.addEventListener('click', () => {
      qty += Number(b.dataset.qtyStep);
      renderQty();
    }),
  );

  let selection = { color: DEFAULT_SELECTION.color, pull: DEFAULT_SELECTION.pull };
  let data: ProductsResponse | null = null;
  let current: PublicVariant | null = null;

  const render = (): void => {
    if (!data) return;
    current = data.product.variants.find((v) => v.color === selection.color && v.pull === selection.pull) ?? null;
    renderQty();
    if (!current) {
      price.textContent = '';
      status.textContent = t('Bu kombinasyon satışta değil', 'This combination is not for sale');
      button.disabled = true;
      return;
    }
    price.textContent = formatKurus(current.priceKurus);
    status.textContent = stockLabel(current);
    status.dataset.state = current.purchasable ? current.stockMode : 'soldout';
    button.disabled = !current.purchasable;
    button.textContent = current.purchasable ? t('Sepete ekle', 'Add to cart') : t('Tükendi', 'Sold out');
  };

  section.addEventListener('bx:selection', (e) => {
    const { color, pull } = (e as CustomEvent<Selection>).detail;
    selection = { color: color.id, pull: pull.id };
    render();
  });

  let failed = false;
  button.addEventListener('click', () => {
    if (failed) return load();
    if (!current?.purchasable) return;
    addToCart(current.sku, qty, customNameOf(section.querySelector<HTMLInputElement>('[data-name]')?.value ?? '', isEn));
    openCart();
  });

  function load(): void {
    failed = false;
    getProducts()
      .then((res) => {
        data = res;
        render();
      })
      .catch(() => {
        failed = true;
        status!.textContent = t('Fiyat yüklenemedi. Bağlantını kontrol et.', 'The price could not be loaded. Check your connection.');
        button!.textContent = t('Tekrar dene', 'Try again');
        button!.disabled = false;
      });
  }
  load();
}
