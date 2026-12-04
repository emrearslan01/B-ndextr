import { adminGet, adminSend, badge, dateTime, h, initAdmin, showError, showOk, withBusy } from './common';

interface EmailItem {
  id: number;
  type: string;
  orderId: string | null;
  publicNo: string | null;
  recipient: string;
  status: string;
  attempts: number;
  lastError: string | null;
  subject: string | null;
  updatedAt: number;
}

const STATUS: Record<string, string> = { pending: 'Bekliyor', sending: 'Gönderiliyor', sent: 'Gönderildi', failed: 'Başarısız' };

export function initEmails(): void {
  initAdmin();
  const wrap = document.querySelector<HTMLElement>('[data-emails]')!;
  const filter = document.querySelector<HTMLSelectElement>('[data-email-status]')!;

  const load = async (): Promise<void> => {
    try {
      const { items } = await adminGet<{ items: EmailItem[] }>(`/emails${filter.value ? `?status=${filter.value}` : ''}`);
      if (!items.length) {
        wrap.replaceChildren(h('p', { class: 'ad-empty' }, 'Kayıt yok.'));
        return;
      }
      const head = ['Tarih', 'Tür', 'Sipariş', 'Alıcı', 'Durum', 'Deneme', 'Hata', ''];
      wrap.replaceChildren(
        h(
          'table',
          { class: 'ad-table' },
          h('thead', {}, h('tr', {}, ...head.map((t) => h('th', { scope: 'col' }, t)))),
          h(
            'tbody',
            {},
            ...items.map((m) => {
              const retry = m.status === 'failed' ? h('button', { type: 'button', class: 'bx-btn bx-btn--ghost', style: 'min-height:34px;padding:0 14px;font-size:13px' }, 'Tekrar gönder') : null;
              retry?.addEventListener('click', async () => {
                const ok = await withBusy(retry, () => adminSend('POST', `/emails/${m.id}/retry`, {}));
                if (ok) {
                  showOk('E-posta yeniden kuyruğa alındı.');
                  void load();
                }
              });
              return h(
                'tr',
                {},
                h('td', {}, dateTime(m.updatedAt)),
                h('td', {}, m.subject ?? m.type),
                h('td', {}, m.orderId ? h('a', { href: `/admin/siparis?id=${encodeURIComponent(m.orderId)}` }, m.publicNo ?? '—') : '—'),
                h('td', {}, m.recipient),
                h('td', {}, badge(m.status, STATUS[m.status] ?? m.status)),
                h('td', { class: 'num' }, m.attempts),
                h('td', { style: 'white-space:normal;max-width:280px' }, m.lastError ?? ''),
                h('td', {}, retry),
              );
            }),
          ),
        ),
      );
    } catch (e) {
      wrap.replaceChildren(h('p', { class: 'ad-empty' }, 'Kayıtlar yüklenemedi.'));
      showError(e);
    }
  };
  filter.addEventListener('change', () => void load());
  void load();
}
