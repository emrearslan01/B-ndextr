import { describe, expect, it, vi } from 'vitest';
import type { OrderItemRow, OrderRow } from '../src/db/schema';
import { renderEmail } from '../src/mail/templates';
import { sendMail } from '../src/mail/transport';
import { EMAIL_TYPES } from '../src/mail/types';
import type { Env } from '../src/env';

const order = {
  id: 'ord_1',
  publicNo: 'BDX-2026-000042',
  status: 'shipped',
  firstName: '<b>Ayşe</b>',
  lastName: 'Yılmaz',
  email: 'ayse@example.com',
  phone: '+905321234567',
  shipCity: 'İstanbul',
  shipDistrict: 'Kadıköy',
  shipAddress: 'Moda Cad. No: 1',
  shipPostalCode: null,
  billingType: 'individual',
  subtotalKurus: 349900,
  shippingKurus: 0,
  vatKurus: 58317,
  vatRateBp: 2000,
  totalKurus: 349900,
  refundedKurus: 349900,
  carrierName: 'Yurtiçi Kargo',
  trackingNumber: 'YK123456',
  trackingUrl: 'https://kargo.example/track?no=YK123456',
  createdAt: Date.UTC(2026, 11, 4, 10, 0),
  paidAt: Date.UTC(2026, 11, 4, 10, 5),
} as unknown as OrderRow;

const items = [
  { productName: 'BINDEX Organizer', variantName: 'Gece Siyahı · Sarı çekecek', customName: 'AYŞE & ALİ', qty: 1, lineTotalKurus: 349900, unitPriceKurus: 349900, stockMode: 'preorder', preorderEtaText: '3–4 hafta' },
] as unknown as OrderItemRow[];

describe('mail templates', () => {
  it.each(EMAIL_TYPES)('%s renders a subject, HTML and text', (type) => {
    const m = renderEmail(type, { order, items, siteUrl: 'https://bindex.test', adminUrl: 'https://admin.bindex.test' });
    expect(m.subject).toContain('BDX-2026-000042');
    for (const part of [m.subject, m.html, m.text]) {
      expect(part).not.toMatch(/undefined|null|NaN|\[object/);
    }
    expect(m.html).not.toContain('<b>Ayşe</b>'); // customer input is escaped
    expect(m.html).toContain('<html');
  });

  it('shows the name to print on the cover, escaped', () => {
    const m = renderEmail('order_confirmation', { order, items, siteUrl: 'https://bindex.test', adminUrl: 'https://admin.bindex.test' });
    expect(m.html).toContain('İsim: AYŞE &amp; ALİ');
    expect(m.text).toContain('İsim: AYŞE & ALİ');
  });

  it('shows money in Turkish format and the preorder ETA', () => {
    const m = renderEmail('order_confirmation', { order, items, siteUrl: 'https://bindex.test', adminUrl: 'https://admin.bindex.test' });
    expect(m.text).toContain('₺3.499,00');
    expect(m.text).toContain('Tahmini kargo: 3–4 hafta');
  });

  it('includes the carrier tracking link when shipped', () => {
    const m = renderEmail('order_shipped', { order, items, siteUrl: 'https://bindex.test', adminUrl: 'https://admin.bindex.test' });
    expect(m.html).toContain('https://kargo.example/track?no=YK123456');
    expect(m.text).toContain('YK123456');
  });
});

describe('console transport', () => {
  it('never prints the full recipient address and hides the body outside development', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const env = { MAIL_TRANSPORT: 'console', ENVIRONMENT: 'test', MAIL_FROM: 'BINDEX <siparis@bindex.test>' } as unknown as Env;
    await sendMail(env, { to: 'ayse@example.com', subject: 'Konu', html: '<p>x</p>', text: 'gizli içerik', idempotencyKey: 'k1' });
    const printed = log.mock.calls.flat().join('\n');
    expect(printed).not.toContain('ayse@example.com');
    expect(printed).not.toContain('gizli içerik');
    log.mockRestore();
  });
});
