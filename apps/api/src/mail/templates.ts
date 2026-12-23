import { formatKurus, formatTrPhone, ORDER_STATUS_LABELS, isOrderStatus, withCustomName } from '@bindex/shared';
import type { OrderItemRow, OrderRow } from '../db/schema';
import { esc, layout, textFooter, ui } from './layout';
import type { EmailType, RenderedEmail } from './types';

/**
 * Turkish e-mail templates. Every template returns subject + HTML + plain text.
 * They receive the order snapshot (prices as charged), never live catalogue data.
 */

export interface MailContext {
  order: OrderRow;
  items: OrderItemRow[];
  siteUrl: string;
  /** Admin panel base URL (ADMIN_URL). */
  adminUrl: string;
}

const dateTr = (ms: number): string =>
  new Intl.DateTimeFormat('tr-TR', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Europe/Istanbul' }).format(ms);

function itemsHtml(items: OrderItemRow[]): string {
  return items
    .map(
      (i) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse"><tr>
<td style="padding:12px 0;border-bottom:1px solid #E8E2D8;font:600 15px/1.4 Inter,-apple-system,Arial,sans-serif;color:#1D1D1F">${esc(i.productName)}
<div style="font-weight:400;font-size:13px;color:#6E6E73">${esc(withCustomName(i.variantName, i.customName))} · ${i.qty} adet</div>
${i.stockMode === 'preorder' ? `<div style="font-weight:500;font-size:13px;color:#7A5C30">Ön sipariş · Tahmini kargo: ${esc(i.preorderEtaText ?? 'en kısa sürede')}</div>` : ''}
</td><td align="right" valign="top" style="padding:12px 0;border-bottom:1px solid #E8E2D8;font:600 15px Inter,-apple-system,Arial,sans-serif;color:#1D1D1F;white-space:nowrap">${esc(formatKurus(i.lineTotalKurus))}</td></tr></table>`,
    )
    .join('');
}

function itemsText(items: OrderItemRow[]): string {
  return items
    .map(
      (i) =>
        `- ${i.productName} (${withCustomName(i.variantName, i.customName)}) × ${i.qty}: ${formatKurus(i.lineTotalKurus)}` +
        (i.stockMode === 'preorder' ? `\n  Ön sipariş · Tahmini kargo: ${i.preorderEtaText ?? 'en kısa sürede'}` : ''),
    )
    .join('\n');
}

function totalsRows(o: OrderRow): Array<[string, string, boolean?]> {
  return [
    ['Ara toplam', formatKurus(o.subtotalKurus)],
    ['Kargo', o.shippingKurus === 0 ? 'Ücretsiz' : formatKurus(o.shippingKurus)],
    [`Toplam (KDV dahil)`, formatKurus(o.totalKurus), true],
    [`İçerdiği KDV (%${o.vatRateBp / 100})`, formatKurus(o.vatKurus)],
  ];
}

function totalsText(o: OrderRow): string {
  return [
    `Ara toplam: ${formatKurus(o.subtotalKurus)}`,
    `Kargo: ${o.shippingKurus === 0 ? 'Ücretsiz' : formatKurus(o.shippingKurus)}`,
    `Toplam (KDV dahil): ${formatKurus(o.totalKurus)}`,
    `İçerdiği KDV: ${formatKurus(o.vatKurus)}`,
  ].join('\n');
}

const trackUrl = (siteUrl: string) => `${siteUrl}/siparis-takip`;

function orderConfirmation({ order: o, items, siteUrl }: MailContext): RenderedEmail {
  const preorder = items.some((i) => i.stockMode === 'preorder');
  const subject = `Siparişin alındı — ${o.publicNo}`;
  const lead = `Merhaba ${o.firstName}, ödemen onaylandı ve siparişin bize ulaştı. Teşekkür ederiz.`;
  const shipNote = preorder
    ? 'Siparişinde ön siparişli ürün var; tahmini kargo tarihi ürünün yanında yazıyor. Kargoya verdiğimizde takip bilgisini e-postayla göndereceğiz.'
    : 'Siparişini hazırlayıp kargoya verdiğimizde takip bilgisini e-postayla göndereceğiz.';
  const html = layout({
    preheader: `${o.publicNo} numaralı siparişin onaylandı.`,
    siteUrl,
    body: [
      ui.h1('Siparişin alındı.'),
      ui.p(esc(lead)),
      ui.rows([
        ['Sipariş no', o.publicNo, true],
        ['Tarih', dateTr(o.paidAt ?? o.createdAt)],
      ]),
      ui.h2('Ürünler'),
      itemsHtml(items),
      ui.rows(totalsRows(o)),
      ui.h2('Teslimat'),
      ui.p(`${esc(o.firstName)} ${esc(o.lastName)}<br>${esc(o.shipAddress)}<br>${esc(o.shipDistrict)} / ${esc(o.shipCity)}${o.shipPostalCode ? ` ${esc(o.shipPostalCode)}` : ''}<br>${esc(formatTrPhone(o.phone))}`),
      ui.muted(esc(shipNote)),
      ui.button(trackUrl(siteUrl), 'Siparişimi takip et'),
      ui.muted('Faturan, sipariş kargoya verildiğinde e-posta adresine gönderilir. Cayma hakkı ve iade koşulları için Mesafeli Satış Sözleşmesi’ne bakabilirsin.'),
    ].join(''),
  });
  const text = `${lead}

Sipariş no: ${o.publicNo}
Tarih: ${dateTr(o.paidAt ?? o.createdAt)}

Ürünler:
${itemsText(items)}

${totalsText(o)}

Teslimat adresi:
${o.firstName} ${o.lastName}
${o.shipAddress}
${o.shipDistrict} / ${o.shipCity}${o.shipPostalCode ? ` ${o.shipPostalCode}` : ''}

${shipNote}
Sipariş takibi: ${trackUrl(siteUrl)}
${textFooter(siteUrl)}`;
  return { subject, html, text };
}

function orderShipped({ order: o, items, siteUrl }: MailContext): RenderedEmail {
  const subject = `Siparişin kargoda — ${o.publicNo}`;
  const lead = `Merhaba ${o.firstName}, siparişin ${o.carrierName ?? 'kargo firmasına'} teslim edildi.`;
  const html = layout({
    preheader: `${o.publicNo} kargoya verildi. Takip no: ${o.trackingNumber ?? ''}`,
    siteUrl,
    body: [
      ui.h1('Siparişin yolda.'),
      ui.p(esc(lead)),
      ui.rows([
        ['Sipariş no', o.publicNo, true],
        ['Kargo firması', o.carrierName],
        ['Takip numarası', o.trackingNumber, true],
      ]),
      o.trackingUrl ? ui.button(o.trackingUrl, 'Kargomu takip et') : '',
      ui.h2('Paketin içinde'),
      itemsHtml(items),
      ui.muted(`Teslimat: ${esc(o.shipDistrict)} / ${esc(o.shipCity)}`),
    ].join(''),
  });
  const text = `${lead}

Sipariş no: ${o.publicNo}
Kargo firması: ${o.carrierName ?? '-'}
Takip numarası: ${o.trackingNumber ?? '-'}
${o.trackingUrl ? `Takip: ${o.trackingUrl}\n` : ''}
Paketin içinde:
${itemsText(items)}
${textFooter(siteUrl)}`;
  return { subject, html, text };
}

function orderCancelled({ order: o, items, siteUrl }: MailContext): RenderedEmail {
  const subject = `Siparişin iptal edildi — ${o.publicNo}`;
  const lead = `Merhaba ${o.firstName}, ${o.publicNo} numaralı siparişin iptal edildi.`;
  const refundNote = 'Ödediğin tutarın iadesi başlatıldığında ayrıca bilgilendireceğiz. İade, bankana bağlı olarak kartına birkaç iş günü içinde yansır.';
  const html = layout({
    preheader: `${o.publicNo} iptal edildi.`,
    siteUrl,
    body: [ui.h1('Siparişin iptal edildi.'), ui.p(esc(lead)), itemsHtml(items), ui.rows(totalsRows(o)), ui.muted(esc(refundNote))].join(''),
  });
  const text = `${lead}

${itemsText(items)}

${totalsText(o)}

${refundNote}
${textFooter(siteUrl)}`;
  return { subject, html, text };
}

function orderRefunded({ order: o, siteUrl }: MailContext): RenderedEmail {
  const subject = `İaden yapıldı — ${o.publicNo}`;
  const lead = `Merhaba ${o.firstName}, ${o.publicNo} numaralı siparişin için ${formatKurus(o.refundedKurus)} iade ettik.`;
  const note = 'Tutarın kartına yansıması bankana bağlı olarak birkaç iş günü sürebilir.';
  const html = layout({
    preheader: `${formatKurus(o.refundedKurus)} iade edildi.`,
    siteUrl,
    body: [ui.h1('İaden yapıldı.'), ui.p(esc(lead)), ui.rows([['Sipariş no', o.publicNo, true], ['İade tutarı', formatKurus(o.refundedKurus), true]]), ui.muted(esc(note))].join(''),
  });
  return { subject, html, text: `${lead}\n\n${note}\n${textFooter(siteUrl)}` };
}

function adminNewOrder({ order: o, items, siteUrl, adminUrl }: MailContext): RenderedEmail {
  const url = `${adminUrl}/siparisler/${encodeURIComponent(o.id)}`;
  const subject = `Yeni sipariş: ${o.publicNo} — ${formatKurus(o.totalKurus)}`;
  const html = layout({
    preheader: `${o.publicNo} · ${formatKurus(o.totalKurus)}`,
    siteUrl,
    body: [
      ui.h1('Yeni sipariş'),
      ui.rows([
        ['Sipariş no', o.publicNo, true],
        ['Tutar', formatKurus(o.totalKurus), true],
        ['Teslimat', `${o.shipDistrict} / ${o.shipCity}`],
        ['Fatura', o.billingType === 'corporate' ? 'Kurumsal' : 'Bireysel'],
      ]),
      ui.h2('Ürünler'),
      itemsHtml(items),
      ui.button(url, 'Admin panelinde aç'),
    ].join(''),
  });
  const text = `Yeni sipariş: ${o.publicNo}
Tutar: ${formatKurus(o.totalKurus)}
Teslimat: ${o.shipDistrict} / ${o.shipCity}

${itemsText(items)}

Admin: ${url}`;
  return { subject, html, text };
}

function adminPaymentIssue({ order: o, siteUrl, adminUrl }: MailContext): RenderedEmail {
  const url = `${adminUrl}/siparisler/${encodeURIComponent(o.id)}`;
  const status = isOrderStatus(o.status) ? ORDER_STATUS_LABELS[o.status] : o.status;
  const subject = `DİKKAT: ${o.publicNo} için ödeme alındı ama sipariş "${status}"`;
  const body = `Ödeme sağlayıcısı ${o.publicNo} için başarılı ödeme bildirdi, ancak sipariş artık ödeme beklemiyor (durum: ${status}). Ödeme sağlayıcısı panelinden kontrol edip gerekirse iade edin.`;
  const html = layout({ preheader: subject, siteUrl, body: [ui.h1('Ödeme / sipariş uyuşmazlığı'), ui.p(esc(body)), ui.button(url, 'Siparişi aç')].join('') });
  return { subject, html, text: `${body}\n\nAdmin: ${url}` };
}

const TEMPLATES: Record<EmailType, (ctx: MailContext) => RenderedEmail> = {
  order_confirmation: orderConfirmation,
  order_shipped: orderShipped,
  order_cancelled: orderCancelled,
  order_refunded: orderRefunded,
  admin_new_order: adminNewOrder,
  admin_payment_issue: adminPaymentIssue,
};

export function renderEmail(type: EmailType, ctx: MailContext): RenderedEmail {
  return TEMPLATES[type](ctx);
}
