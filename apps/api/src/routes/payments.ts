import { Hono, type Context } from 'hono';
import { formatKurus } from '@bindex/shared';
import type { AppEnv } from '../env';
import { getDb } from '../db/client';
import { notFound } from '../lib/errors';
import { randomToken, sha256Hex } from '../lib/crypto';
import { signMockPayload } from '../payments/mock';
import { providerById } from '../payments/registry';
import { processPaymentCallback } from '../services/payments';
import { getOrderById } from '../services/orders';
import { deliverOrderEmails } from '../mail/outbox';

const escapeHtml = (s: string): string =>
  s.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] ?? ch);

/** Minimal BINDEX-styled HTML page (no scripts). */
function page(c: Context<AppEnv>, title: string, body: string, opts: { status?: number } = {}) {
  c.header('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; font-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
  c.header('Cache-Control', 'no-store');
  c.header('X-Robots-Tag', 'noindex, nofollow');
  return c.html(
    `<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>
@font-face{font-family:'Bodoni Moda';font-weight:400 900;size-adjust:110%;src:url(/assets/fonts/bodoni-moda-latin-ext-opsz-normal.woff2) format('woff2')}
@font-face{font-family:'Bodoni Moda';font-weight:400 900;size-adjust:110%;src:url(/assets/fonts/bodoni-moda-latin-opsz-normal.woff2) format('woff2');unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}
*{font-variation-settings:'opsz' 6}
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:20px;box-sizing:border-box;background:#F7F3EC;color:#1D1D1F;font-family:'Bodoni Moda',Didot,Georgia,serif;font-weight:500;-webkit-font-smoothing:antialiased}
.card{width:100%;max-width:440px;background:#FFF;border-radius:24px;padding:32px;box-shadow:0 30px 80px -40px rgba(60,45,25,.35)}
.tag{display:inline-block;padding:4px 10px;border-radius:980px;background:#FFF4E5;color:#7A4A00;font-size:12px;font-weight:600;letter-spacing:.06em;text-transform:uppercase}
h1{margin:16px 0 6px;font-size:24px;letter-spacing:-.02em}
p{margin:0 0 4px;color:#6E6E73;font-size:15px}
.amount{margin:22px 0;font-size:34px;font-weight:600;letter-spacing:-.03em;color:#1D1D1F}
.actions{display:flex;flex-direction:column;gap:10px;margin-top:8px}
button{min-height:50px;border:0;border-radius:980px;font:600 16px Inter,system-ui,sans-serif;cursor:pointer}
.ok{background:#8A6B3E;color:#FFF}.fail{background:#FFF;color:#1D1D1F;box-shadow:inset 0 0 0 1px #D9D2C6}
button:focus-visible{outline:2px solid #8A6B3E;outline-offset:3px}
</style></head><body><main class="card">${body}</main></body></html>`,
    (opts.status ?? 200) as 200,
  );
}

async function loadMockSession(c: Context<AppEnv>, token: string) {
  if (c.env.PAYMENT_PROVIDER !== 'mock' || c.env.ENVIRONMENT === 'production') throw notFound();
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) throw notFound();
  const row = await c.env.DB.prepare(`SELECT order_id, amount_kurus, expires_at, used_at FROM payment_sessions WHERE token_hash = ? AND provider = 'mock'`)
    .bind(await sha256Hex(token))
    .first<{ order_id: string; amount_kurus: number; expires_at: number; used_at: number | null }>();
  return row;
}

export const paymentRoutes = new Hono<AppEnv>()
  /** Mock hosted payment page (local development and tests only). */
  .get('/mock/:token', async (c) => {
    const token = c.req.param('token');
    const session = await loadMockSession(c, token);
    if (!session || session.used_at !== null || session.expires_at < Date.now()) {
      return page(c, 'Ödeme oturumu geçersiz', `<span class="tag">Test ödeme</span><h1>Bu ödeme bağlantısı geçersiz.</h1><p>Süresi dolmuş ya da daha önce kullanılmış olabilir.</p>`, { status: 410 });
    }
    const order = await getOrderById(getDb(c.env.DB), session.order_id);
    if (!order) throw notFound();
    const action = `/api/payments/mock/${escapeHtml(token)}/complete`;
    return page(
      c,
      'Test ödeme — BINDEX',
      `<span class="tag">Test ödeme · gerçek para çekilmez</span>
<h1>BINDEX siparişi</h1>
<p>Sipariş no: ${escapeHtml(order.publicNo)}</p>
<p class="amount">${escapeHtml(formatKurus(session.amount_kurus))}</p>
<div class="actions">
  <form method="post" action="${action}"><input type="hidden" name="outcome" value="paid"><button class="ok" type="submit" style="width:100%">Başarılı öde</button></form>
  <form method="post" action="${action}"><input type="hidden" name="outcome" value="failed"><button class="fail" type="submit" style="width:100%">Başarısız</button></form>
</div>`,
    );
  })

  /**
   * The "provider" decides and sends the signed result back through the buyer's
   * browser (auto-submitting form), the way hosted payment pages do.
   */
  .post('/mock/:token/complete', async (c) => {
    const token = c.req.param('token');
    const session = await loadMockSession(c, token);
    const form = await c.req.formData();
    const outcome = form.get('outcome') === 'paid' ? 'paid' : 'failed';
    if (!session) throw notFound();
    // Single use: claim the session atomically.
    const claimed = await c.env.DB.prepare(`UPDATE payment_sessions SET used_at = ? WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?`)
      .bind(Date.now(), await sha256Hex(token), Date.now())
      .run();
    if (claimed.meta.changes !== 1) {
      return page(c, 'Ödeme oturumu geçersiz', `<span class="tag">Test ödeme</span><h1>Bu ödeme bağlantısı geçersiz.</h1><p>Süresi dolmuş ya da daha önce kullanılmış olabilir.</p>`, { status: 410 });
    }
    const order = await getOrderById(getDb(c.env.DB), session.order_id);
    if (!order?.paymentRef) throw notFound();

    const signed = await signMockPayload(c.env.PAYMENT_CALLBACK_SECRET ?? '', {
      orderId: order.id,
      providerRef: order.paymentRef,
      status: outcome,
      amountKurus: session.amount_kurus,
      issuedAt: Date.now(),
    });
    const nonce = randomToken(16);
    return c.html(
      `<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>Yönlendiriliyor…</title></head><body>
<form id="cb" method="post" action="/api/payments/callback/mock">
<input type="hidden" name="payload" value="${escapeHtml(signed.payload)}">
<input type="hidden" name="signature" value="${escapeHtml(signed.signature)}">
<noscript><button type="submit">Devam et</button></noscript>
</form>
<script nonce="${nonce}">document.getElementById('cb').submit()</script>
</body></html>`,
      200,
      {
        'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${nonce}'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'`,
        'Cache-Control': 'no-store',
      },
    );
  })

  /**
   * Provider callback. Browser-posted (mock, iyzico) → 303 to the result page.
   * The result page reads the access token from sessionStorage, never from the URL.
   */
  .post('/callback/:provider', async (c) => {
    const provider = providerById(c.req.param('provider'));
    if (!provider) throw notFound();
    const outcome = await processPaymentCallback(c.env, provider, c.req.raw);
    // Mail never blocks or breaks the payment flow; failures stay in email_log for the cron.
    if (outcome.orderId && outcome.result !== 'rejected') c.executionCtx.waitUntil(deliverOrderEmails(c.env, outcome.orderId));
    if (outcome.result === 'rejected' && !outcome.publicNo) {
      return c.json({ error: { code: 'invalid_callback', message: 'Geçersiz ödeme bildirimi.' } }, 400);
    }
    const params = new URLSearchParams({ no: outcome.publicNo ?? '' });
    return c.redirect(`/odeme/sonuc?${params.toString()}`, 303);
  });

