import { SELF } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import type { ProductsResponse } from '@bindex/shared';

describe('GET /api/products', () => {
  it('returns the seeded product with 18 preorder variants', async () => {
    const res = await SELF.fetch('https://bindex.test/api/products');
    expect(res.status).toBe(200);
    const body = await res.json<ProductsResponse>();
    expect(body.product.slug).toBe('bindex-organizer');
    expect(body.product.minPriceKurus).toBe(349900);
    expect(body.product.variants.map((v) => v.sku)).toEqual([
      'BDX-BLK-GLD',
      'BDX-BLK-BLK',
      'BDX-BRD-GLD',
      'BDX-BRD-BLK',
      'BDX-GRN-GLD',
      'BDX-GRN-BLK',
      'BDX-BLK-PRP',
      'BDX-BLK-GRN',
      'BDX-BLK-BLU',
      'BDX-BLK-RED',
      'BDX-BRD-PRP',
      'BDX-BRD-GRN',
      'BDX-BRD-BLU',
      'BDX-BRD-RED',
      'BDX-GRN-PRP',
      'BDX-GRN-GRN',
      'BDX-GRN-BLU',
      'BDX-GRN-RED',
    ]);
    for (const v of body.product.variants) {
      expect(v).toMatchObject({ priceKurus: 349900, stockMode: 'preorder', purchasable: true, availableQty: null });
      expect(v.preorderEtaText).toBeTruthy();
    }
    expect(body.vatRateBp).toBe(2000);
  });

  it('sends security headers', async () => {
    const res = await SELF.fetch('https://bindex.test/api/products');
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(res.headers.get('Strict-Transport-Security')).toContain('max-age=');
    expect(res.headers.get('Content-Security-Policy')).toContain("default-src 'none'");
  });

  it('returns JSON 404 for unknown API routes', async () => {
    const res = await SELF.fetch('https://bindex.test/api/nope');
    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ error: { code: 'not_found' } });
  });
});
