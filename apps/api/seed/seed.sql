-- BINDEX seed data. Idempotent: re-running never overwrites values changed in
-- the admin panel (ON CONFLICT DO NOTHING).
--   local:  pnpm db:seed:local
--   remote: pnpm db:seed:remote

INSERT INTO products (id, slug, name, description, image_url, active)
VALUES ('bindex-organizer', 'bindex-organizer', 'BINDEX Organizer',
        'Laptop, tablet, belgeler ve kablolar için Saffiano dokulu premium deri organizer.',
        '/assets/img/bindex-colors-640.webp', 1)
ON CONFLICT (id) DO NOTHING;

-- 3 renk × 2 çekecek. color/pull ids match apps/web/src/scripts/config.ts.
INSERT INTO variants (sku, product_id, color, color_name, pull, pull_name, price_kurus, stock_qty, reserved_qty, stock_mode, preorder_eta_text, active, sort_order)
VALUES
  ('BDX-BLK-GLD', 'bindex-organizer', 'black', 'Gece Siyahı',  'gold',  'Sarı',  349900, 0, 0, 'preorder', 'Siparişten sonra 3–4 hafta içinde', 1, 1),
  ('BDX-BLK-BLK', 'bindex-organizer', 'black', 'Gece Siyahı',  'black', 'Siyah', 349900, 0, 0, 'preorder', 'Siparişten sonra 3–4 hafta içinde', 1, 2),
  ('BDX-BRD-GLD', 'bindex-organizer', 'red',   'Bordo',        'gold',  'Sarı',  349900, 0, 0, 'preorder', 'Siparişten sonra 3–4 hafta içinde', 1, 3),
  ('BDX-BRD-BLK', 'bindex-organizer', 'red',   'Bordo',        'black', 'Siyah', 349900, 0, 0, 'preorder', 'Siparişten sonra 3–4 hafta içinde', 1, 4),
  ('BDX-GRN-GLD', 'bindex-organizer', 'green', 'Orman Yeşili', 'gold',  'Sarı',  349900, 0, 0, 'preorder', 'Siparişten sonra 3–4 hafta içinde', 1, 5),
  ('BDX-GRN-BLK', 'bindex-organizer', 'green', 'Orman Yeşili', 'black', 'Siyah', 349900, 0, 0, 'preorder', 'Siparişten sonra 3–4 hafta içinde', 1, 6)
ON CONFLICT (sku) DO NOTHING;

-- Settings are JSON values. Amounts in kuruş, VAT in basis points (2000 = %20).
INSERT INTO settings (key, value, updated_by) VALUES
  ('vatRateBp', '2000', 'seed'),
  ('shippingFeeKurus', '0', 'seed'),
  ('freeShippingThresholdKurus', 'null', 'seed'),
  ('carriers', '[{"id":"yurtici","name":"Yurtiçi Kargo","trackingUrlTemplate":"https://www.yurticikargo.com/tr/online-servisler/gonderi-sorgula?code={trackingNumber}"},{"id":"aras","name":"Aras Kargo","trackingUrlTemplate":"https://kargotakip.araskargo.com.tr/mainpage.aspx?code={trackingNumber}"}]', 'seed')
ON CONFLICT (key) DO NOTHING;

INSERT INTO counters (name, value) VALUES ('order', 0) ON CONFLICT (name) DO NOTHING;
