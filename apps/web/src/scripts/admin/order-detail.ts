import { ORDER_STATUS_LABELS, formatKurus, formatTrPhone, isOrderStatus, parseTlToKurus, type Carrier } from '@bindex/shared';
import { adminGet, adminSend, badge, dateTime, h, initAdmin, showError, showOk, withBusy } from './common';

interface Detail {
  order: Record<string, unknown> & {
    id: string;
    publicNo: string;
    status: string;
    statusLabel: string;
    totalKurus: number;
    subtotalKurus: number;
    shippingKurus: number;
    vatKurus: number;
    vatRateBp: number;
    refundedKurus: number;
    createdAt: number;
  };
  items: Array<{ sku: string; productName: string; variantName: string; qty: number; unitPriceKurus: number; lineTotalKurus: number; stockMode: string; preorderEtaText: string | null; reserved: boolean }>;
  events: Array<{ id: number; type: string; fromStatus: string | null; toStatus: string | null; actor: string; note: string | null; createdAt: number }>;
  payments: Array<{ id: number; provider: string; providerRef: string | null; status: string | null; amountKurus: number | null; signatureValid: boolean; result: string; detail: string | null; createdAt: number }>;
  emails: Array<{ id: number; type: string; recipient: string; status: string; attempts: number; lastError: string | null; updatedAt: number }>;
  nextStatuses: string[];
  carriers: Carrier[];
}

const MAIL_STATUS: Record<string, string> = { pending: 'Bekliyor', sending: 'Gönderiliyor', sent: 'Gönderildi', failed: 'Başarısız' };
const label = (s: string | null) => (s && isOrderStatus(s) ? ORDER_STATUS_LABELS[s] : (s ?? '—'));
const str = (v: unknown): string => (v === null || v === undefined || v === '' ? '—' : String(v));

const EMAIL_LABELS: Record<string, string> = {
  order_confirmation: 'Sipariş onayı',
  order_shipped: 'Kargoya verildi',
  order_cancelled: 'İptal',
  order_refunded: 'İade',
  admin_new_order: 'Yeni sipariş (yönetici)',
  admin_payment_issue: 'Ödeme uyuşmazlığı (yönetici)',
};

function kv(rows: Array<[string, Node | string]>): HTMLDListElement {
  const dl = h('dl', { class: 'bx-kv' });
  for (const [k, v] of rows) dl.append(h('dt', {}, k), h('dd', {}, v));
  return dl;
}

function card(title: string, ...children: Array<Node | null>): HTMLElement {
  return h('section', { class: 'ad-card' }, h('h2', {}, title), ...children);
}

function field(id: string, text: string, input: HTMLElement): HTMLElement {
  input.id = id;
  return h('div', { class: 'bx-field' }, h('label', { class: 'bx-label', for: id }, text), input);
}

export function initOrderDetail(): void {
  initAdmin();
  const root = document.querySelector<HTMLElement>('[data-order]')!;
  const id = new URLSearchParams(location.search).get('id') ?? '';

  const render = (d: Detail): void => {
    const o = d.order;
    document.title = `${o.publicNo} — BINDEX Yönetim`;
    document.querySelector('.ad-title')!.textContent = `Sipariş ${o.publicNo}`;
    const act = (btn: HTMLButtonElement, fn: () => Promise<Detail>, ok: string) =>
      btn.addEventListener('click', async () => {
        const next = await withBusy(btn, fn);
        if (next) {
          render(next);
          showOk(ok);
        }
      });

    // ---- actions
    const actions = h('div', { class: 'ad-actions' });
    const forms: HTMLElement[] = [];
    if (o.status === 'paid') {
      const b = h('button', { type: 'button', class: 'bx-btn bx-btn--accent' }, 'Hazırlanıyor olarak işaretle');
      act(b, () => adminSend<Detail>('POST', `/orders/${id}/status`, { to: 'preparing' }), 'Sipariş hazırlanıyor.');
      actions.append(b);
    }
    if (o.status === 'preparing') {
      const carrier = h('select', { class: 'bx-select' }, ...d.carriers.map((c) => h('option', { value: c.id }, c.name)));
      const tracking = h('input', { class: 'bx-input', maxlength: '40', autocomplete: 'off' });
      const b = h('button', { type: 'button', class: 'bx-btn bx-btn--accent' }, 'Kargoya ver');
      act(b, () => adminSend<Detail>('POST', `/orders/${id}/shipment`, { carrierId: carrier.value, trackingNumber: tracking.value }), 'Kargoya verildi; müşteriye e-posta gönderiliyor.');
      forms.push(
        h(
          'div',
          { class: 'ad-toolbar' },
          d.carriers.length ? field('ship-carrier', 'Kargo firması', carrier) : h('p', { class: 'ad-small' }, 'Önce Ayarlar’dan kargo firması ekleyin.'),
          field('ship-tracking', 'Takip numarası', tracking),
          b,
        ),
      );
    }
    if (o.status === 'shipped') {
      const b = h('button', { type: 'button', class: 'bx-btn bx-btn--accent' }, 'Teslim edildi');
      act(b, () => adminSend<Detail>('POST', `/orders/${id}/status`, { to: 'delivered' }), 'Teslim edildi olarak işaretlendi.');
      actions.append(b);
    }
    if (o.status === 'paid' || o.status === 'preparing') {
      const b = h('button', { type: 'button', class: 'bx-btn bx-btn--accent ad-btn-danger' }, 'Siparişi iptal et');
      b.addEventListener('click', async () => {
        const note = prompt('İptal nedeni (müşteriye gönderilmez):', '');
        if (note === null) return;
        const next = await withBusy(b, () => adminSend<Detail>('POST', `/orders/${id}/cancel`, { note: note || undefined }));
        if (next) {
          render(next);
          showOk('Sipariş iptal edildi, stok geri eklendi. Ücret iadesini aşağıdan yapın.');
        }
      });
      actions.append(b);
    }
    if (o.status === 'cancelled') {
      const amount = h('input', { class: 'bx-input', inputmode: 'decimal', value: (o.totalKurus / 100).toFixed(2).replace('.', ',') });
      const b = h('button', { type: 'button', class: 'bx-btn bx-btn--accent ad-btn-danger' }, 'Ödeme sağlayıcısından iade et');
      b.addEventListener('click', async () => {
        const kurus = parseTlToKurus(amount.value);
        if (kurus === null || kurus <= 0) return showError(new Error('İade tutarı geçersiz.'));
        if (!confirm(`${formatKurus(kurus)} iade edilecek. Bu işlem geri alınamaz. Devam edilsin mi?`)) return;
        const next = await withBusy(b, () => adminSend<Detail>('POST', `/orders/${id}/refund`, { amountKurus: kurus }));
        if (next) {
          render(next);
          showOk('İade yapıldı; müşteriye e-posta gönderiliyor.');
        }
      });
      forms.push(h('div', { class: 'ad-toolbar' }, field('refund-amount', 'İade tutarı (₺)', amount), b));
    }
    const note = h('input', { class: 'bx-input', maxlength: '500' });
    const noteBtn = h('button', { type: 'button', class: 'bx-btn bx-btn--ghost' }, 'Not ekle');
    act(noteBtn, () => adminSend<Detail>('POST', `/orders/${id}/notes`, { note: note.value }), 'Not eklendi.');

    const actionCard = card(
      'İşlemler',
      h('div', { style: 'display:flex;gap:12px;align-items:center' }, badge(o.status, o.statusLabel), h('span', { class: 'ad-small' }, dateTime(o.createdAt))),
      actions.childElementCount ? actions : null,
      ...forms,
      h('div', { class: 'ad-toolbar' }, h('div', { class: 'bx-field', style: 'flex:1' }, h('label', { class: 'bx-label', for: 'note' }, 'İç not'), Object.assign(note, { id: 'note' })), noteBtn),
    );

    // ---- customer & addresses
    const phone = typeof o['phone'] === 'string' ? formatTrPhone(o['phone']) : '—';
    const email = h('a', { href: `mailto:${str(o['email'])}` }, str(o['email']));
    const customer = card(
      'Müşteri',
      kv([
        ['Ad soyad', `${str(o['firstName'])} ${str(o['lastName'])}`],
        ['E-posta', email],
        ['Telefon', phone],
        ['Pazarlama izni', o['marketingConsent'] ? `Evet (${dateTime(o['marketingConsentAt'] as number)})` : 'Hayır'],
      ]),
    );
    const address = (prefix: 'ship' | 'bill') =>
      `${str(o[`${prefix}Address`])}\n${str(o[`${prefix}District`])} / ${str(o[`${prefix}City`])}${o[`${prefix}PostalCode`] ? ` ${String(o[`${prefix}PostalCode`])}` : ''}`;
    const pre = (t: string) => h('span', { style: 'white-space:pre-line' }, t);
    const billing = card(
      'Teslimat ve fatura',
      kv([
        ['Teslimat adresi', pre(address('ship'))],
        ['Fatura tipi', o['billingType'] === 'corporate' ? 'Kurumsal' : 'Bireysel'],
        ...(o['billingType'] === 'corporate'
          ? ([
              ['Unvan', str(o['billingCompany'])],
              ['Vergi dairesi / no', `${str(o['billingTaxOffice'])} / ${str(o['billingTaxNumber'])}`],
            ] as Array<[string, string]>)
          : ([
              ['Ad soyad', str(o['billingName'])],
              ['T.C. kimlik no', str(o['billingTckn'])],
            ] as Array<[string, string]>)),
        ['Fatura adresi', o['billingSameAsShipping'] ? 'Teslimat adresiyle aynı' : pre(address('bill'))],
      ]),
    );

    // ---- items & totals
    const itemsTable = h(
      'table',
      { class: 'ad-table' },
      h('thead', {}, h('tr', {}, h('th', {}, 'Ürün'), h('th', {}, 'SKU'), h('th', { class: 'num' }, 'Adet'), h('th', { class: 'num' }, 'Birim'), h('th', { class: 'num' }, 'Tutar'))),
      h(
        'tbody',
        {},
        ...d.items.map((i) =>
          h(
            'tr',
            {},
            h('td', {}, `${i.variantName}`, i.stockMode === 'preorder' ? h('div', { class: 'ad-small' }, `Ön sipariş · ${i.preorderEtaText ?? ''}`) : null),
            h('td', {}, i.sku),
            h('td', { class: 'num' }, i.qty),
            h('td', { class: 'num' }, formatKurus(i.unitPriceKurus)),
            h('td', { class: 'num' }, formatKurus(i.lineTotalKurus)),
          ),
        ),
      ),
    );
    const totals = kv([
      ['Ara toplam', formatKurus(o.subtotalKurus)],
      ['Kargo', formatKurus(o.shippingKurus)],
      ['Toplam (KDV dahil)', formatKurus(o.totalKurus)],
      [`KDV (%${o.vatRateBp / 100})`, formatKurus(o.vatKurus)],
      ...(o.refundedKurus ? ([['İade edilen', formatKurus(o.refundedKurus)]] as Array<[string, string]>) : []),
      ['Ödeme', `${str(o['paymentProvider'])} · ${str(o['paymentRef'])}`],
      ...(o['trackingNumber']
        ? ([['Kargo', o['trackingUrl'] ? h('a', { href: String(o['trackingUrl']), target: '_blank', rel: 'noopener noreferrer' }, `${str(o['carrierName'])} · ${str(o['trackingNumber'])}`) : `${str(o['carrierName'])} · ${str(o['trackingNumber'])}`]] as Array<[string, Node | string]>)
        : []),
    ]);
    const items = card('Ürünler', h('div', { class: 'ad-table-wrap' }, itemsTable), totals);

    // ---- history
    const events = card(
      'Geçmiş',
      h(
        'ol',
        { class: 'ad-events' },
        ...d.events.map((e) =>
          h(
            'li',
            {},
            h('time', {}, dateTime(e.createdAt)),
            h('div', {}, h('strong', {}, e.type === 'note' ? 'Not' : `${e.fromStatus ? `${label(e.fromStatus)} → ` : ''}${label(e.toStatus)}`), h('div', { class: 'ad-small' }, e.actor), e.note ? h('div', {}, e.note) : null),
          ),
        ),
      ),
    );
    const payments = card(
      'Ödeme bildirimleri',
      d.payments.length
        ? h(
            'div',
            { class: 'ad-table-wrap' },
            h(
              'table',
              { class: 'ad-table' },
              h('thead', {}, h('tr', {}, h('th', {}, 'Tarih'), h('th', {}, 'Sonuç'), h('th', {}, 'Durum'), h('th', { class: 'num' }, 'Tutar'), h('th', {}, 'İmza'))),
              h(
                'tbody',
                {},
                ...d.payments.map((p) =>
                  h(
                    'tr',
                    {},
                    h('td', {}, dateTime(p.createdAt)),
                    h('td', {}, p.result, p.detail ? h('div', { class: 'ad-small' }, p.detail) : null),
                    h('td', {}, str(p.status)),
                    h('td', { class: 'num' }, p.amountKurus === null ? '—' : formatKurus(p.amountKurus)),
                    h('td', {}, p.signatureValid ? 'Geçerli' : 'GEÇERSİZ'),
                  ),
                ),
              ),
            ),
          )
        : h('p', { class: 'ad-small' }, 'Henüz bildirim yok.'),
    );
    const emails = card(
      'E-postalar',
      d.emails.length
        ? h(
            'ul',
            { class: 'ad-events' },
            ...d.emails.map((m) =>
              h('li', {}, h('time', {}, dateTime(m.updatedAt)), h('div', {}, h('strong', {}, EMAIL_LABELS[m.type] ?? m.type), ' ', badge(m.status, MAIL_STATUS[m.status] ?? m.status), h('div', { class: 'ad-small' }, `${m.recipient} · ${m.attempts} deneme${m.lastError ? ` · ${m.lastError}` : ''}`))),
            ),
          )
        : h('p', { class: 'ad-small' }, 'E-posta yok.'),
    );

    root.replaceChildren(h('div', { class: 'ad-grid' }, actionCard, customer, billing), h('div', { class: 'ad-grid' }, items, events), h('div', { class: 'ad-grid' }, payments, emails));
  };

  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    root.replaceChildren(h('p', { class: 'ad-empty' }, 'Geçersiz sipariş bağlantısı.'));
    return;
  }
  adminGet<Detail>(`/orders/${encodeURIComponent(id)}`)
    .then(render)
    .catch((e: unknown) => {
      root.replaceChildren(h('p', { class: 'ad-empty' }, 'Sipariş yüklenemedi.'));
      showError(e);
    });
}
