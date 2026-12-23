import { formatKurus, type CustomerOrderSummary, withCustomName } from '@bindex/shared';

/** Renders a customer order summary (result page, order tracking) with DOM APIs only. */

const dateTr = (ms: number, time = true): string =>
  new Intl.DateTimeFormat('tr-TR', { dateStyle: 'long', ...(time ? { timeStyle: 'short' } : {}), timeZone: 'Europe/Istanbul' }).format(ms);

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}

function kv(rows: Array<[string, string | Node]>): HTMLDListElement {
  const dl = el('dl', 'bx-kv');
  for (const [k, v] of rows) {
    const dd = el('dd');
    dd.append(v);
    dl.append(el('dt', undefined, k), dd);
  }
  return dl;
}

export function renderOrder(o: CustomerOrderSummary): HTMLElement {
  const card = el('section', 'bx-card');
  card.setAttribute('aria-label', `Sipariş ${o.publicNo}`);
  const head = el('div');
  head.style.cssText = 'display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between';
  head.append(el('h2', 'bx-checkout__summary-title', `Sipariş ${o.publicNo}`), el('span', 'bx-status', o.statusLabel));
  card.append(head);

  const rows: Array<[string, string | Node]> = [
    ['Sipariş tarihi', dateTr(o.createdAt)],
    ['Teslimat', `${o.delivery.district} / ${o.delivery.city}`],
  ];
  if (o.shipment) {
    rows.push(['Kargo firması', o.shipment.carrierName]);
    if (o.shipment.trackingUrl) {
      const a = el('a', 'bx-link-md', o.shipment.trackingNumber);
      a.href = o.shipment.trackingUrl;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      rows.push(['Takip numarası', a]);
    } else rows.push(['Takip numarası', o.shipment.trackingNumber]);
  }
  card.append(kv(rows));

  const list = el('ul', 'bx-lines');
  for (const i of o.items) {
    const li = el('li', 'bx-line');
    li.style.gridTemplateColumns = '1fr auto';
    const info = el('div', 'bx-line__info');
    info.append(el('p', 'bx-line__name', i.name), el('p', 'bx-line__variant', `${withCustomName(i.variantName, i.customName)} · ${i.qty} adet`));
    if (i.preorderEtaText) info.append(el('p', 'bx-line__eta', `Ön sipariş · Tahmini kargo: ${i.preorderEtaText}`));
    li.append(info, el('p', 'bx-line__price', formatKurus(i.lineTotalKurus)));
    list.append(li);
  }
  card.append(list);

  const sum = el('dl', 'bx-sum');
  const row = (k: string, v: string, total = false): void => {
    const d = el('div', `bx-sum__row${total ? ' bx-sum__row--total' : ''}`);
    d.append(el('dt', undefined, k), el('dd', undefined, v));
    sum.append(d);
  };
  row('Ara toplam', formatKurus(o.subtotalKurus));
  row('Kargo', o.shippingKurus === 0 ? 'Ücretsiz' : formatKurus(o.shippingKurus));
  row('Toplam (KDV dahil)', formatKurus(o.totalKurus), true);
  row('İçerdiği KDV', formatKurus(o.vatKurus));
  card.append(sum);

  if (o.timeline.length) {
    const ol = el('ol', 'bx-timeline');
    for (const t of o.timeline) {
      const li = el('li');
      li.append(el('span', 'bx-timeline__label', t.label), el('time', 'bx-timeline__at', dateTr(t.at)));
      ol.append(li);
    }
    card.append(el('h3', 'bx-label', 'Sipariş geçmişi'), ol);
  }
  return card;
}
