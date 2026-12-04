import type { CustomerOrderSummary } from '@bindex/shared';
import { ApiError, postJson } from './api';
import { clearCart } from './cart';
import { readPendingOrder } from './pending-order';
import { renderOrder } from './order-view';

const $ = (sel: string) => document.querySelector<HTMLElement>(sel)!;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function link(href: string, text: string, primary = false): HTMLAnchorElement {
  const a = document.createElement('a');
  a.href = href;
  a.className = primary ? 'bx-btn bx-btn--accent' : 'bx-btn bx-btn--ghost';
  a.textContent = text;
  return a;
}

function show(opts: { eyebrow: string; title: string; lead: string; actions: HTMLElement[]; order?: CustomerOrderSummary }): void {
  $('[data-result-state]').hidden = true;
  $('[data-result-eyebrow]').textContent = opts.eyebrow;
  $('[data-result-title]').textContent = opts.title;
  $('[data-result-lead]').textContent = opts.lead;
  $('[data-result-actions]').replaceChildren(...opts.actions);
  $('[data-result-order]').replaceChildren(...(opts.order ? [renderOrder(opts.order)] : []));
  $('[data-result]').hidden = false;
  $('[data-result-title]').focus();
}

const SUCCESS = new Set(['paid', 'preparing', 'shipped', 'delivered']);

export async function initResult(): Promise<void> {
  const no = new URLSearchParams(location.search).get('no')?.toUpperCase() ?? '';
  const pending = readPendingOrder();
  const track = link('/siparis-takip', 'Sipariş takibi');

  if (!pending || pending.publicNo !== no) {
    show({
      eyebrow: 'Sipariş',
      title: 'Siparişini görüntüleyemiyoruz.',
      lead: no
        ? `${no} numaralı siparişinin durumunu sipariş numaran ve e-posta adresinle Sipariş Takip sayfasından görebilirsin.`
        : 'Siparişinin durumunu sipariş numaran ve e-posta adresinle Sipariş Takip sayfasından görebilirsin.',
      actions: [link('/siparis-takip', 'Sipariş takibi', true)],
    });
    return;
  }

  let order: CustomerOrderSummary | null = null;
  // The callback is processed before the redirect, but give a slow provider a few seconds.
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      order = await postJson<CustomerOrderSummary>('/api/orders/result', { publicNo: pending.publicNo, token: pending.accessToken });
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) break;
    }
    if (order && order.status !== 'pending_payment') break;
    await sleep(2000);
  }

  if (!order) {
    show({ eyebrow: 'Sipariş', title: 'Sipariş bilgisi alınamadı.', lead: 'Bağlantını kontrol edip sayfayı yenile ya da Sipariş Takip sayfasını kullan.', actions: [track] });
    return;
  }
  if (SUCCESS.has(order.status)) {
    clearCart();
    show({
      eyebrow: 'Teşekkürler',
      title: 'Siparişin alındı.',
      lead: `Sipariş numaran ${order.publicNo}. Onay e-postası birkaç dakika içinde gelecek.`,
      actions: [link('/', 'Ana sayfaya dön', true), track],
      order,
    });
  } else if (order.status === 'pending_payment') {
    show({
      eyebrow: 'Ödeme bekleniyor',
      title: 'Ödeme onayı henüz gelmedi.',
      lead: 'Ödeme kuruluşundan onay bekliyoruz. Birkaç dakika sonra Sipariş Takip sayfasından kontrol edebilirsin; sepetin korunuyor.',
      actions: [link(location.href, 'Tekrar kontrol et', true), track],
      order,
    });
  } else {
    show({
      eyebrow: 'Ödeme tamamlanamadı',
      title: order.status === 'expired' ? 'Ödeme süresi doldu.' : 'Ödemen alınamadı.',
      lead: 'Kartından ücret çekilmedi. Sepetin duruyor; bilgilerini kontrol edip tekrar deneyebilirsin.',
      actions: [link('/odeme', 'Tekrar dene', true), link('/', 'Ana sayfa')],
    });
  }
}
