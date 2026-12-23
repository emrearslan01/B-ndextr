import { describe, expect, it } from 'vitest';
import { customNameOf, customNameSchema, typedCustomName, withCustomName } from '../src/custom-name';
import { cartItemsSchema } from '../src/schemas';

describe('custom name', () => {
  it('writes capitals by the rules of the page language', () => {
    expect(typedCustomName('ışıl i')).toBe('IŞIL İ');
    expect(typedCustomName('mike', true)).toBe('MIKE');
  });

  it('drops what cannot be printed and keeps long names', () => {
    expect(typedCustomName('  a<b>😀  c_')).toBe('AB C');
    expect(typedCustomName('Mustafa Kemal Yağızoğlu')).toBe('MUSTAFA KEMAL YAĞIZOĞLU');
    expect(typedCustomName('a'.repeat(500))).toHaveLength(60);
    expect(customNameOf('  ayşe ')).toBe('AYŞE');
    expect(customNameOf(' - ')).toBeUndefined();
    expect(customNameOf('')).toBeUndefined();
  });

  it('is checked again on the server', () => {
    expect(customNameSchema.safeParse('O\'NEIL & CO').success).toBe(true);
    for (const bad of ['ayşe', '<B>', '...', '', 'A'.repeat(61)]) expect(customNameSchema.safeParse(bad).success).toBe(false);
  });

  it('allows the same product with different names, but not twice with the same one', () => {
    const sku = 'BDX-BLK-GLD';
    expect(cartItemsSchema.safeParse([{ sku, qty: 1 }, { sku, qty: 1, customName: 'AYŞE' }, { sku, qty: 1, customName: 'ALİ' }]).success).toBe(true);
    expect(cartItemsSchema.safeParse([{ sku, qty: 1, customName: 'ALİ' }, { sku, qty: 1, customName: 'ALİ' }]).success).toBe(false);
  });

  it('is shown after the variant', () => {
    expect(withCustomName('Siyah', 'ALİ')).toBe('Siyah · İsim: ALİ');
    expect(withCustomName('Siyah', null)).toBe('Siyah');
  });
});
