import { describe, expect, it } from 'vitest';
import { formatTrPhone, isValidTckn, isValidVkn, maskEmail, normalizeTrPhone } from '../src/validators';

describe('isValidTckn', () => {
  it.each(['10000000146', '11111111110', '12345678950'])('accepts %s', (v) => expect(isValidTckn(v)).toBe(true));
  it.each([
    '00000000000', // leading zero
    '10000000147', // wrong 11th digit
    '10000000136', // wrong 10th digit
    '1000000014', // too short
    '1000000014a',
    '',
  ])('rejects %s', (v) => expect(isValidTckn(v)).toBe(false));
});

describe('isValidVkn', () => {
  it.each(['1234567890', '4610001638'])('accepts %s', (v) => expect(isValidVkn(v)).toBe(true));
  it.each(['1234567891', '123456789', '12345678901', 'abcdefghij', ''])('rejects %s', (v) => expect(isValidVkn(v)).toBe(false));
});

describe('normalizeTrPhone', () => {
  it.each([
    ['0532 123 45 67', '+905321234567'],
    ['+90 (532) 123-4567', '+905321234567'],
    ['5321234567', '+905321234567'],
    ['905321234567', '+905321234567'],
  ])('%s → %s', (input, out) => expect(normalizeTrPhone(input)).toBe(out));

  it.each(['0212 123 45 67', '12345', '+1 555 123 4567', '0532 123 45 6x', ''])('rejects %s', (v) =>
    expect(normalizeTrPhone(v)).toBeNull(),
  );

  it('formats back for display', () => expect(formatTrPhone('+905321234567')).toBe('0532 123 45 67'));
});

describe('maskEmail', () => {
  it('keeps only the first letters', () => expect(maskEmail('ayse.yilmaz@gmail.com')).toBe('a***@g***.com'));
});
