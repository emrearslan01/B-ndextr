import { adminGet, dateTime, h, initAdmin, showError } from './common';

interface Message {
  id: number;
  name: string;
  email: string;
  subject: string;
  message: string;
  createdAt: number;
}

export function initMessages(): void {
  initAdmin();
  const wrap = document.querySelector<HTMLElement>('[data-messages]')!;
  adminGet<{ items: Message[] }>('/messages')
    .then(({ items }) => {
      if (!items.length) return wrap.replaceChildren(h('p', { class: 'ad-empty' }, 'Mesaj yok.'));
      wrap.replaceChildren(
        ...items.map((m) =>
          h(
            'article',
            { class: 'ad-card' },
            h('h2', {}, m.subject),
            h('p', { class: 'ad-small' }, `${dateTime(m.createdAt)} · ${m.name} · `, h('a', { href: `mailto:${m.email}?subject=${encodeURIComponent(`Re: ${m.subject}`)}` }, m.email)),
            h('p', { style: 'white-space:pre-line;margin:0' }, m.message),
          ),
        ),
      );
    })
    .catch((e: unknown) => {
      wrap.replaceChildren(h('p', { class: 'ad-empty' }, 'Mesajlar yüklenemedi.'));
      showError(e);
    });
}
