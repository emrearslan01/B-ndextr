import { formatKurus, type ProductsResponse, type PublicVariant } from '@bindex/shared';
import { DEFAULT_SELECTION } from '../config';
import { isEn, t } from '../i18n';
import type { Selection } from '../showroom';
import { getProducts } from './api';
import { addToCart } from './cart';
import { openCart } from './drawer';

/** Text shown next to the price for a variant. */
export function stockLabel(v: PublicVariant): string {
  if (v.stockMode === 'unavailable' || !v.purchasable) return t('Tükendi', 'Sold out');
  // The estimated shipping text comes from the catalogue, which is Turkish only.
  if (v.stockMode === 'preorder' && isEn) return 'Pre-order';
  if (v.stockMode === 'preorder') return v.preorderEtaText ? `Ön sipariş · ${v.preorderEtaText}` : 'Ön sipariş';
  if (v.availableQty !== null && v.availableQty <= 3) return t(`Son ${v.availableQty} adet`, `Only ${v.availableQty} left`);
  return t('Stokta', 'In stock');
}

/**
 * Connects the 3D configurator to the catalogue: shows the selected variant's
 * price and availability and adds it to the cart.
 */
export function initProductOffer(section: HTMLElement | null): void {
  if (!section) return;
  const box = section.querySelector<HTMLElement>('[data-offer]');
  const price = section.querySelector<HTMLElement>('[data-offer-price]');
  const status = section.querySelector<HTMLElement>('[data-offer-status]');
  const button = section.querySelector<HTMLButtonElement>('[data-offer-add]');
  if (!box || !price || !status || !button) return;

  let selection = { color: DEFAULT_SELECTION.color, pull: DEFAULT_SELECTION.pull };
  let data: ProductsResponse | null = null;
  let current: PublicVariant | null = null;

  const render = (): void => {
    if (!data) return;
    current = data.product.variants.find((v) => v.color === selection.color && v.pull === selection.pull) ?? null;
    box.hidden = false;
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

  button.addEventListener('click', () => {
    if (!current?.purchasable) return;
    addToCart(current.sku, 1);
    openCart();
  });

  getProducts()
    .then((res) => {
      data = res;
      render();
    })
    .catch(() => {
      // Catalogue unavailable: hide the buy box.
      box.hidden = true;
    });
}
