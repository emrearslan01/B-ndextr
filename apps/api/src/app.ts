import { Hono } from 'hono';
import { checkConfig, type AppEnv, type Env } from './env';
import { log } from './lib/log';
import { randomToken } from './lib/crypto';
import { onError } from './lib/on-error';
import { securityHeaders } from './middleware/security-headers';
import { IMPLEMENTED_PROVIDERS } from './payments/registry';
import { productRoutes } from './routes/products';
import { checkoutRoutes, orderRoutes } from './routes/orders';
import { paymentRoutes } from './routes/payments';
import { adminRoutes } from './routes/admin';
import { contactRoutes } from './routes/contact';
import { voteRoutes } from './routes/votes';
import { serveSite } from './site';

let configProblems: string[] | null = null;
let configFor: Env | null = null;

/** Validates configuration once per isolate (env object identity changes on redeploy). */
export function configErrors(env: Env): string[] {
  if (configFor !== env || configProblems === null) {
    configProblems = checkConfig(env, IMPLEMENTED_PROVIDERS);
    configFor = env;
    if (configProblems.length) log.error('config.invalid', { problems: configProblems });
  }
  return configProblems;
}

export function createApp() {
  const app = new Hono<AppEnv>();

  app.use('*', async (c, next) => {
    c.set('requestId', c.req.header('CF-Ray') ?? randomToken(8));
    await next();
  });
  // The config guard protects the API (payments, admin, mail). The static site
  // itself is harmless and stays up so customers never see a blank page.
  app.use('/api/*', async (c, next) => {
    if (configErrors(c.env).length > 0) {
      // Refuse to serve anything with an unsafe or incomplete configuration.
      return c.json({ error: { code: 'misconfigured', message: 'Hizmet geçici olarak kullanılamıyor.' } }, 503);
    }
    await next();
  });
  app.use('/api/*', securityHeaders);

  const api = new Hono<AppEnv>();
  api.get('/health', (c) => c.json({ ok: true }));
  api.get('/config', (c) => c.json({ turnstileSiteKey: c.env.TURNSTILE_SITE_KEY }));
  api.route('/products', productRoutes);
  api.route('/checkout', checkoutRoutes);
  api.route('/orders', orderRoutes);
  api.route('/payments', paymentRoutes);
  api.route('/admin', adminRoutes);
  api.route('/contact', contactRoutes);
  api.route('/votes', voteRoutes);

  app.route('/api', api);

  app.all('/api/*', (c) => c.json({ error: { code: 'not_found', message: 'Bulunamadı.' } }, 404));
  // Everything else is the static site; HTML pages get the saved site texts.
  // Static files carry their headers from dist/_headers.
  app.all('*', serveSite);

  app.notFound((c) => c.json({ error: { code: 'not_found', message: 'Bulunamadı.' } }, 404));

  app.onError(onError);

  return app;
}
