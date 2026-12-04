import { STOCK_MODES, formatKurus, parseTlToKurus, type StockMode } from '@bindex/shared';
import { adminGet, adminSend, h, initAdmin, showError, showOk, withBusy } from './common';

interface Variant {
  sku: string;
  colorName: string;
  pullName: string;
  priceKurus: number;
  stockQty: number;
  reservedQty: number;
  stockMode: StockMode;
  preorderEtaText: string | null;
  active: boolean;
}

const MODE_LABELS: Record<StockMode, string> = { in_stock: 'Stokta', preorder: 'Ön sipariş', unavailable: 'Satışta değil' };
const tl = (kurus: number) => (kurus / 100).toFixed(2).replace('.', ',');

function row(v: Variant): HTMLTableRowElement {
  const price = h('input', { class: 'bx-input', inputmode: 'decimal', value: tl(v.priceKurus), 'aria-label': `${v.sku} fiyat (₺, KDV dahil)` });
  const stock = h('input', { class: 'bx-input', type: 'number', min: '0', step: '1', value: String(v.stockQty), 'aria-label': `${v.sku} stok` });
  const mode = h('select', { class: 'bx-select', 'aria-label': `${v.sku} stok modu` }, ...STOCK_MODES.map((m) => h('option', { value: m, selected: m === v.stockMode }, MODE_LABELS[m])));
  const eta = h('input', { class: 'bx-input', maxlength: '120', value: v.preorderEtaText ?? '', style: 'min-width:220px', 'aria-label': `${v.sku} tahmini kargo metni` });
  const active = h('input', { type: 'checkbox', checked: v.active, 'aria-label': `${v.sku} aktif` });
  const save = h('button', { type: 'button', class: 'bx-btn bx-btn--accent', style: 'min-height:38px;padding:0 16px;font-size:14px' }, 'Kaydet');
  const reserved = h('td', { class: 'num' }, v.reservedQty);
  const tr = h(
    'tr',
    {},
    h('td', {}, h('strong', {}, v.sku), h('div', { class: 'ad-small' }, `${v.colorName} · ${v.pullName}`)),
    h('td', {}, price),
    h('td', {}, mode),
    h('td', {}, stock),
    reserved,
    h('td', {}, eta),
    h('td', {}, active),
    h('td', {}, save),
  );
  save.addEventListener('click', async () => {
    const priceKurus = parseTlToKurus(price.value);
    if (priceKurus === null) return showError(new Error(`${v.sku}: fiyat geçersiz.`));
    const updated = await withBusy(save, () =>
      adminSend<Variant>('PATCH', `/variants/${v.sku}`, {
        priceKurus,
        stockQty: Number(stock.value),
        stockMode: mode.value,
        preorderEtaText: eta.value || null,
        active: active.checked,
      }),
    );
    if (updated) {
      price.value = tl(updated.priceKurus);
      reserved.textContent = String(updated.reservedQty);
      showOk(`${updated.sku} kaydedildi (${formatKurus(updated.priceKurus)}, ${MODE_LABELS[updated.stockMode]}).`);
    }
  });
  return tr;
}

export function initVariants(): void {
  initAdmin();
  const wrap = document.querySelector<HTMLElement>('[data-variants]')!;
  adminGet<{ items: Variant[] }>('/variants')
    .then(({ items }) => {
      const head = ['Varyant', 'Fiyat (₺, KDV dahil)', 'Stok modu', 'Stok', 'Ayrılmış', 'Tahmini kargo metni', 'Aktif', ''];
      wrap.replaceChildren(h('table', { class: 'ad-table' }, h('thead', {}, h('tr', {}, ...head.map((t) => h('th', { scope: 'col' }, t)))), h('tbody', {}, ...items.map(row))));
    })
    .catch((e: unknown) => {
      wrap.replaceChildren(h('p', { class: 'ad-empty' }, 'Ürünler yüklenemedi.'));
      showError(e);
    });
}
