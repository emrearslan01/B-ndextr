import { describe, expect, it } from 'vitest';
import { checkoutSchema, fieldErrors, settingsSchema, type CheckoutInput } from '../src/schemas';

const base: CheckoutInput = {
  items: [{ sku: 'BDX-BLK-GLD', qty: 1 }],
  contact: { firstName: 'Ayşe', lastName: 'Yılmaz', email: ' Ayse@Example.com ', phone: '0532 123 45 67' },
  shippingAddress: { city: 'İstanbul', district: 'Kadıköy', addressLine: 'Moda Cad. No: 1 Daire: 2', postalCode: '' },
  billing: { type: 'individual', fullName: 'Ayşe Yılmaz' },
  billingSameAsShipping: true,
  consents: { distanceSales: true, kvkk: true, marketing: false },
  turnstileToken: 'token',
};

describe('checkoutSchema', () => {
  it('normalises e-mail, phone and copies the shipping address to billing', () => {
    const r = checkoutSchema.parse(base);
    expect(r.contact.email).toBe('ayse@example.com');
    expect(r.contact.phone).toBe('+905321234567');
    expect(r.billingAddress).toEqual(r.shippingAddress);
    expect(r.shippingAddress.postalCode).toBeUndefined();
  });

  it('requires both consents (not pre-checked)', () => {
    const r = checkoutSchema.safeParse({ ...base, consents: { distanceSales: false, kvkk: false, marketing: false } });
    expect(r.success).toBe(false);
    const f = fieldErrors(r.error!);
    expect(f['consents.distanceSales']).toMatch(/Mesafeli Satış/);
    expect(f['consents.kvkk']).toMatch(/KVKK/);
  });

  it('rejects districts that do not belong to the province', () => {
    const r = checkoutSchema.safeParse({ ...base, shippingAddress: { ...base.shippingAddress, district: 'Çankaya' } });
    expect(fieldErrors(r.error!)['shippingAddress.district']).toBe('Listeden bir ilçe seçin.');
  });

  it('validates an optional TCKN and a corporate VKN', () => {
    const bad = checkoutSchema.safeParse({ ...base, billing: { type: 'individual', fullName: 'Ayşe Yılmaz', tckn: '12345678901' } });
    expect(fieldErrors(bad.error!)['billing.tckn']).toMatch(/kimlik/);
    const corp = checkoutSchema.safeParse({
      ...base,
      billing: { type: 'corporate', companyName: 'Örnek Ltd.', taxOffice: 'Kadıköy', taxNumber: '1234567891' },
    });
    expect(fieldErrors(corp.error!)['billing.taxNumber']).toMatch(/vergi numarası/i);
  });

  it('requires a separate billing address when the box is unticked', () => {
    const r = checkoutSchema.safeParse({ ...base, billingSameAsShipping: false });
    expect(r.success).toBe(false);
    expect(Object.keys(fieldErrors(r.error!))).toContain('billingAddress.city');
  });

  it('rejects duplicate SKUs and too large quantities', () => {
    expect(checkoutSchema.safeParse({ ...base, items: [{ sku: 'BDX-BLK-GLD', qty: 1 }, { sku: 'BDX-BLK-GLD', qty: 2 }] }).success).toBe(false);
    expect(checkoutSchema.safeParse({ ...base, items: [{ sku: 'BDX-BLK-GLD', qty: 11 }] }).success).toBe(false);
  });

  it('ignores client-sent prices', () => {
    const r = checkoutSchema.parse({ ...base, items: [{ sku: 'BDX-BLK-GLD', qty: 1, priceKurus: 1 } as never] });
    expect(r.items[0]).toEqual({ sku: 'BDX-BLK-GLD', qty: 1 });
  });
});

describe('settingsSchema', () => {
  it('requires {trackingNumber} in carrier URLs', () => {
    const r = settingsSchema.safeParse({
      vatRateBp: 2000,
      shippingFeeKurus: 0,
      freeShippingThresholdKurus: null,
      carriers: [{ id: 'yurtici', name: 'Yurtiçi', trackingUrlTemplate: 'https://example.com/track' }],
    });
    expect(fieldErrors(r.error!)['carriers.0.trackingUrlTemplate']).toMatch(/trackingNumber/);
  });
});
