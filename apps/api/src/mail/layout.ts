import { COMPANY } from '@bindex/shared';

/**
 * Shared e-mail layout: plain, table-based HTML with inline styles (mail clients
 * ignore <style> blocks), 560px wide, readable on phones. BINDEX design language:
 * white paper, Inter/system font, gold accent #8A6B3E, generous spacing.
 */

export const esc = (s: string | number | null | undefined): string =>
  String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] ?? ch);

const FONT = "Inter,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const INK = '#1D1D1F';
const MUTED = '#6E6E73';
const ACCENT = '#8A6B3E';
const LINE = '#E8E2D8';

export const ui = {
  p: (html: string) => `<p style="margin:0 0 16px;font:400 16px/1.6 ${FONT};color:${INK}">${html}</p>`,
  muted: (html: string) => `<p style="margin:0 0 12px;font:400 14px/1.6 ${FONT};color:${MUTED}">${html}</p>`,
  h1: (text: string) => `<h1 style="margin:0 0 12px;font:600 26px/1.2 ${FONT};letter-spacing:-0.02em;color:${INK}">${esc(text)}</h1>`,
  h2: (text: string) => `<h2 style="margin:28px 0 10px;font:600 13px/1.4 ${FONT};letter-spacing:0.14em;text-transform:uppercase;color:${ACCENT}">${esc(text)}</h2>`,
  button: (href: string, label: string) =>
    `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 24px"><tr><td style="border-radius:980px;background:${ACCENT}"><a href="${esc(href)}" style="display:inline-block;padding:14px 28px;font:600 15px ${FONT};color:#FFFFFF;text-decoration:none;border-radius:980px">${esc(label)}</a></td></tr></table>`,
  /** Two-column rows: label → value. Values are escaped. */
  rows: (rows: Array<[string, string | number | null | undefined, boolean?]>) =>
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">${rows
      .map(
        ([label, value, strong]) =>
          `<tr><td style="padding:10px 0;border-bottom:1px solid ${LINE};font:400 15px ${FONT};color:${MUTED}">${esc(label)}</td><td align="right" style="padding:10px 0;border-bottom:1px solid ${LINE};font:${strong ? 600 : 400} 15px ${FONT};color:${INK}">${esc(value)}</td></tr>`,
      )
      .join('')}</table>`,
};

export function layout(opts: { preheader: string; body: string; siteUrl: string }): string {
  return `<!doctype html>
<html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(COMPANY.brand)}</title></head>
<body style="margin:0;padding:0;background:#F7F3EC">
<span style="display:none!important;visibility:hidden;opacity:0;height:0;width:0;overflow:hidden">${esc(opts.preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F3EC"><tr><td align="center" style="padding:32px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td align="center" style="padding:0 0 24px;font:700 17px ${FONT};letter-spacing:0.18em;color:${INK}">
<span style="display:inline-block;width:10px;height:10px;background:${ACCENT};border-radius:3px;margin-right:8px;vertical-align:middle"></span>BINDEX</td></tr>
<tr><td style="background:#FFFFFF;border-radius:24px;padding:36px 32px">${opts.body}</td></tr>
<tr><td align="center" style="padding:24px 16px 0;font:400 12px/1.6 ${FONT};color:${MUTED}">
${esc(COMPANY.legalName)} · ${esc(COMPANY.address)}<br>
Sorunuz mu var? Bu e-postayı yanıtlayın ya da <a href="${esc(opts.siteUrl)}/iletisim" style="color:${ACCENT}">iletişim sayfamızdan</a> bize ulaşın.
</td></tr>
</table></td></tr></table></body></html>`;
}

/** Plain-text footer, matching the HTML one. */
export const textFooter = (siteUrl: string): string =>
  `\n—\n${COMPANY.brand} · ${COMPANY.legalName}\n${COMPANY.address}\nİletişim: ${siteUrl}/iletisim`;
