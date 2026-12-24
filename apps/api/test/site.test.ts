import { describe, expect, it } from 'vitest';
import { CONTENT_DEFAULTS } from '@bindex/shared';
import { injectContent } from '../src/site';

const page = (body: string) =>
  new Response(`<!doctype html><html><head><title data-content="seo.home.title">x</title></head><body>${body}</body></html>`, {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': '999', ETag: '"abc"', 'Content-Security-Policy': "default-src 'self'" },
  });

describe('injectContent', () => {
  it('replaces marked elements with escaped, formatted text', async () => {
    const values = { ...CONTENT_DEFAULTS, 'seo.home.title': 'A & B', 'hero.lead': 'Satır 1\n**kalın** <script>' };
    const res = injectContent(page('<p data-content="hero.lead">eski</p>'), values);
    const html = await res.text();
    expect(html).toContain('<title data-content="seo.home.title">A &amp; B</title>');
    expect(html).toContain('Satır 1<br><strong>kalın</strong> &lt;script&gt;');
    expect(html).not.toContain('eski');
  });

  it('keeps a drawn text until the panel holds another one', async () => {
    const drawn = '<p data-content="hero.lead" data-content-drawn><img src="/x.svg" alt=""></p>';
    expect(await injectContent(page(drawn), { ...CONTENT_DEFAULTS }).text()).toContain('/x.svg');
    const html = await injectContent(page(drawn), { ...CONTENT_DEFAULTS, 'hero.lead': 'Yeni slogan' }).text();
    expect(html).toContain('Yeni slogan');
    expect(html).not.toContain('/x.svg');
  });

  it('fills attribute templates and keeps security headers', async () => {
    const values = { ...CONTENT_DEFAULTS, 'seo.home.description': 'Açıklama "tırnak"', 'chooser.lead1': '{price} ile' };
    const res = injectContent(
      page('<meta name="description" content="x" data-content-attr="content={seo.home.description}"><p data-content-attr="data-template={chooser.lead1}"></p>'),
      values,
    );
    const html = await res.text();
    expect(html).toContain('content="Açıklama &quot;tırnak&quot;"');
    expect(html).toContain('data-template="{price} ile"');
    expect(res.headers.get('Content-Security-Policy')).toBe("default-src 'self'");
    expect(res.headers.get('Content-Length')).toBeNull();
    expect(res.headers.get('ETag')).toBeNull();
  });

  it('renders the FAQ list', async () => {
    const values = { ...CONTENT_DEFAULTS, 'faq.items': JSON.stringify([{ q: 'Soru <1>?', a: 'Cevap' }]) };
    const html = await injectContent(page('<div data-content-faq="faq.items">eski</div>'), values).text();
    expect(html).toContain('Soru &lt;1&gt;?');
    expect(html).toContain('<p class="bx-faq__a">Cevap</p>');
    expect(html).not.toContain('eski');
  });

  it('leaves unknown keys untouched', async () => {
    const html = await injectContent(page('<p data-content="nope.key">kalsın</p>'), { ...CONTENT_DEFAULTS }).text();
    expect(html).toContain('kalsın');
  });
});
