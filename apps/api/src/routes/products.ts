import { Hono } from 'hono';
import type { ProductsResponse } from '@bindex/shared';
import type { AppEnv } from '../env';
import { getDb } from '../db/client';
import { getPublicProduct } from '../services/catalog';
import { getSettings } from '../services/settings';
import { notFound } from '../lib/errors';

export const productRoutes = new Hono<AppEnv>().get('/', async (c) => {
  const db = getDb(c.env.DB);
  const [product, settings] = await Promise.all([getPublicProduct(db), getSettings(db)]);
  if (!product) throw notFound('Ürün şu an satışta değil.');
  const body: ProductsResponse = {
    product,
    shipping: { shippingFeeKurus: settings.shippingFeeKurus, freeShippingThresholdKurus: settings.freeShippingThresholdKurus },
    vatRateBp: settings.vatRateBp,
  };
  // Short shared cache: prices/stock change rarely, and checkout re-validates anyway.
  c.header('Cache-Control', 'public, max-age=30, stale-while-revalidate=60');
  return c.json(body);
});
