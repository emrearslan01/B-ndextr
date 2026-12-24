import type { Context } from 'hono';
import { CONTENT_DEFAULTS, contentHtml, faqHtml, fillTemplate, parseFaq } from '@bindex/shared';
import type { AppEnv } from './env';
import { contentValues } from './services/content';
import { log } from './lib/log';

/**
 * Serves the static site (Workers Static Assets) and puts the saved site texts
 * into HTML pages on the way out:
 *
 *   data-content="key"                    → inner HTML = formatted text
 *   … with data-content-drawn             → only a text that differs from the default (that one is drawn)
 *   data-content-faq="key"                → inner HTML = FAQ list
 *   data-content-attr="attr=template;…"   → attribute from a {key} template
 *
 * The static files already contain the defaults, so if anything here fails the
 * page is served as built.
 */
export async function serveSite(c: Context<AppEnv>): Promise<Response> {
  const res = await c.env.ASSETS.fetch(c.req.raw);
  if (!(res.headers.get('Content-Type') ?? '').includes('text/html')) return res;

  let values: Record<string, string>;
  try {
    values = await contentValues(c.env.DB);
  } catch (error) {
    log.error('content.load_failed', { error });
    return res;
  }

  return injectContent(res, values);
}

/** Pure part of serveSite: rewrites an HTML response with the given values. */
export function injectContent(res: Response, values: Readonly<Record<string, string>>): Response {
  const rewritten = new HTMLRewriter()
    .on('[data-content]', {
      element(el) {
        const key = el.getAttribute('data-content') ?? '';
        const value = values[key];
        if (el.hasAttribute('data-content-drawn') && value === CONTENT_DEFAULTS[key]) return;
        if (value !== undefined) el.setInnerContent(contentHtml(value), { html: true });
      },
    })
    .on('[data-content-faq]', {
      element(el) {
        const items = parseFaq(values[el.getAttribute('data-content-faq') ?? ''] ?? '');
        if (items.length) el.setInnerContent(faqHtml(items), { html: true }); // broken list: keep the built one
      },
    })
    .on('[data-content-attr]', {
      element(el) {
        for (const pair of (el.getAttribute('data-content-attr') ?? '').split(';')) {
          const i = pair.indexOf('=');
          if (i <= 0) continue;
          el.setAttribute(pair.slice(0, i).trim(), fillTemplate(pair.slice(i + 1), values)); // setAttribute escapes
        }
      },
    })
    .transform(res);
  // The body changed: a stale length/validator would be wrong.
  const out = new Response(rewritten.body, rewritten);
  out.headers.delete('Content-Length');
  out.headers.delete('ETag');
  return out;
}
