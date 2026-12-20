import { formatFromPrice, formatKurus, type ProductsResponse, type PublicVariant } from '@bindex/shared';
import { DEFAULT_SELECTION, PRICE_TEMPLATE_FALLBACK } from '../config';
import type { Selection } from '../showroom';
import { getProducts } from './api';
import { addToCart } from './cart';
import { openCart } from './drawer';

/** Text shown next to the price for a variant. */
export function stockLabel(v: PublicVariant): string {
  if (v.stockMode === 'unavailable' || !v.purchasable) return 'Tükendi';
  if (v.stockMode === 'preorder') return v.preorderEtaText ? `Ön sipariş · ${v.preorderEtaText}` : 'Ön sipariş';
  if (v.availableQty !== null && v.availableQty <= 3) return `Son ${v.availableQty} adet`;
  return 'Stokta';
}

/**
 * Connects the 3D configurator to the catalogue: shows the selected variant's
 * price and availability, adds it to the cart, and fills the landing price line.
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
      status.textContent = 'Bu kombinasyon satışta değil';
      button.disabled = true;
      return;
    }
    price.textContent = formatKurus(current.priceKurus);
    status.textContent = stockLabel(current);
    status.dataset.state = current.purchasable ? current.stockMode : 'soldout';
    button.disabled = !current.purchasable;
    button.textContent = current.purchasable ? 'Sepete ekle' : 'Tükendi';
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
      document.querySelectorAll<HTMLElement>('[data-config="priceText"]').forEach((el) => {
        // The template is editable in the admin panel; the Worker puts it in data-template.
        const template = el.dataset.template || PRICE_TEMPLATE_FALLBACK;
        el.textContent = template.replace('{price}', formatFromPrice(res.product.minPriceKurus));
      });
    })
    .catch(() => {
      // Catalogue unavailable: keep the static price text, hide the buy box.
      box.hidden = true;
    });
}
