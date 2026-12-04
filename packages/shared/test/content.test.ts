import { describe, expect, it } from 'vitest';
import { CONTENT_DEFAULTS, CONTENT_FIELDS, contentHtml, contentUpdateSchema, faqHtml, fillTemplate, parseFaq, validateContent } from '../src/content';

describe('content registry', () => {
  it('has unique keys', () => {
    const keys = CONTENT_FIELDS.map((f) => f.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it.each(CONTENT_FIELDS.map((f) => [f.key, f] as const))('default of %s passes its own validation', (_key, field) => {
    expect(validateContent(field, field.default)).toBeNull();
  });

  it('the default FAQ parses', () => {
    expect(parseFaq(CONTENT_DEFAULTS['faq.items']!).length).toBeGreaterThan(0);
  });
});

describe('formatting', () => {
  it('escapes HTML, keeps **bold** and line breaks', () => {
    expect(contentHtml('a <b> & "c"\n**d**')).toBe('a &lt;b&gt; &amp; &quot;c&quot;<br><strong>d</strong>');
  });

  it('fills templates from values, then defaults, and leaves unknown keys', () => {
    expect(fillTemplate('mailto:{contact.email}', { 'contact.email': 'x@y.tr' })).toBe('mailto:x@y.tr');
    expect(fillTemplate('mailto:{contact.email}', {})).toBe(`mailto:${CONTENT_DEFAULTS['contact.email']}`);
    expect(fillTemplate('{price} / {nope}', {})).toBe('{price} / {nope}');
  });

  it('renders FAQ items escaped', () => {
    expect(faqHtml([{ q: '<q>', a: 'x\ny' }])).toBe('<details><summary>&lt;q&gt;</summary><p class="bx-faq__a">x<br>y</p></details>');
  });

  it('returns no FAQ items for broken JSON', () => {
    expect(parseFaq('{nope')).toEqual([]);
  });
});

describe('contentUpdateSchema', () => {
  it('accepts valid partial updates', () => {
    expect(contentUpdateSchema.safeParse({ 'hero.eyebrow': 'Yeni' }).success).toBe(true);
  });

  it.each([
    ['multi-line in a single-line field', { 'hero.eyebrow': 'a\nb' }],
    ['empty text', { 'hero.eyebrow': '   ' }],
    ['non-https url', { 'contact.instagram': 'http://x.com' }],
    ['javascript url', { 'contact.instagram': 'javascript:alert(1)' }],
    ['too long', { 'hero.eyebrow': 'x'.repeat(5000) }],
    ['unknown key', { 'x.y': 'z' }],
  ])('rejects %s', (_label, body) => {
    expect(contentUpdateSchema.safeParse(body).success).toBe(false);
  });
});
