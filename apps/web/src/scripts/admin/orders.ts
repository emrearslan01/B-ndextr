import { formatKurus } from '@bindex/shared';
import { adminGet, badge, dateTime, h, initAdmin, showError } from './common';

interface OrderListItem {
  id: string;
  publicNo: string;
  status: string;
  statusLabel: string;
  firstName: string;
  lastName: string;
  email: string;
  city: string;
  totalKurus: number;
  createdAt: number;
  itemCount: number;
}
interface OrderList {
  items: OrderListItem[];
  total: number;
  page: number;
  pageSize: number;
}

export function initOrderList(): void {
  initAdmin();
  const form = document.querySelector<HTMLFormElement>('[data-filter]')!;
  const wrap = document.querySelector<HTMLElement>('[data-orders]')!;
  const pager = document.querySelector<HTMLElement>('[data-pager]')!;
  const params = new URLSearchParams(location.search);
  (form.elements.namedItem('status') as HTMLSelectElement).value = params.get('status') ?? '';
  (form.elements.namedItem('q') as HTMLInputElement).value = params.get('q') ?? '';

  const load = async (): Promise<void> => {
    const qs = new URLSearchParams();
    for (const k of ['status', 'q', 'page']) {
      const v = params.get(k);
      if (v) qs.set(k, v);
    }
    try {
      const data = await adminGet<OrderList>(`/orders?${qs.toString()}`);
      render(data);
    } catch (e) {
      wrap.replaceChildren(h('p', { class: 'ad-empty' }, 'Siparişler yüklenemedi.'));
      showError(e);
    }
  };

  const render = (data: OrderList): void => {
    if (data.items.length === 0) {
      wrap.replaceChildren(h('p', { class: 'ad-empty' }, 'Sipariş bulunamadı.'));
      pager.replaceChildren();
      return;
    }
    const rows = data.items.map((o) =>
      h(
        'tr',
        {},
        h('td', {}, h('a', { href: `/admin/siparis?id=${encodeURIComponent(o.id)}` }, o.publicNo)),
        h('td', {}, dateTime(o.createdAt)),
        h('td', {}, badge(o.status, o.statusLabel)),
        h('td', {}, `${o.firstName} ${o.lastName}`),
        h('td', {}, o.email),
        h('td', {}, o.city),
        h('td', { class: 'num' }, o.itemCount),
        h('td', { class: 'num' }, formatKurus(o.totalKurus)),
      ),
    );
    const head = ['Sipariş no', 'Tarih', 'Durum', 'Müşteri', 'E-posta', 'İl', 'Adet', 'Tutar'];
    wrap.replaceChildren(
      h(
        'table',
        { class: 'ad-table' },
        h('thead', {}, h('tr', {}, ...head.map((t, i) => h('th', { scope: 'col', class: i >= 6 ? 'num' : undefined }, t)))),
        h('tbody', {}, ...rows),
      ),
    );
    const pages = Math.max(1, Math.ceil(data.total / data.pageSize));
    const link = (page: number, text: string) => {
      const p = new URLSearchParams(params);
      p.set('page', String(page));
      return h('a', { class: 'bx-link-md', href: `?${p.toString()}` }, text);
    };
    pager.replaceChildren(
      ...[data.page > 1 ? link(data.page - 1, '‹ Önceki') : null, h('span', {}, `${data.total} sipariş · Sayfa ${data.page}/${pages}`), data.page < pages ? link(data.page + 1, 'Sonraki ›') : null].filter(
        (n): n is HTMLElement => n !== null,
      ),
    );
  };

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const next = new URLSearchParams();
    const status = (form.elements.namedItem('status') as HTMLSelectElement).value;
    const q = (form.elements.namedItem('q') as HTMLInputElement).value.trim();
    if (status) next.set('status', status);
    if (q) next.set('q', q);
    location.search = next.toString();
  });
  void load();
}
