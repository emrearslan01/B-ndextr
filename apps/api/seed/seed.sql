-- BINDEX seed data. Idempotent: re-running never overwrites values changed in
-- the admin panel (ON CONFLICT DO NOTHING).
--   local:  pnpm db:seed:local
--   remote: pnpm db:seed:remote

INSERT INTO products (id, slug, name, description, image_url, active)
VALUES ('bindex-organizer', 'bindex-organizer', 'BINDEX Organizer',
        'Laptop, tablet, belgeler ve kablolar için Saffiano dokulu premium deri organizer.',
        '/assets/img/bindex-black-640.webp', 1)
ON CONFLICT (id) DO NOTHING;

-- 3 renk × 6 çekecek. color/pull ids match apps/web/src/scripts/config.ts.
-- The site offers the black cover with sarı, mor, yeşil, mavi, kırmızı pulls; the other
-- rows (bordo, yeşil, black pull) are not shown there.
INSERT INTO variants (sku, product_id, color, color_name, pull, pull_name, price_kurus, stock_qty, reserved_qty, stock_mode, preorder_eta_text, active, sort_order)
VALUES
  ('BDX-BLK-GLD', 'bindex-organizer', 'black', 'Gece Siyahı',  'gold',  'Sarı',  349900, 0, 0, 'preorder', 'Siparişten sonra 3–4 hafta içinde', 1, 1),
  ('BDX-BLK-BLK', 'bindex-organizer', 'black', 'Gece Siyahı',  'black', 'Siyah', 349900, 0, 0, 'preorder', 'Siparişten sonra 3–4 hafta içinde', 1, 2),
  ('BDX-BRD-GLD', 'bindex-organizer', 'red',   'Bordo',        'gold',  'Sarı',  349900, 0, 0, 'preorder', 'Siparişten sonra 3–4 hafta içinde', 1, 3),
  ('BDX-BRD-BLK', 'bindex-organizer', 'red',   'Bordo',        'black', 'Siyah', 349900, 0, 0, 'preorder', 'Siparişten sonra 3–4 hafta içinde', 1, 4),
  ('BDX-GRN-GLD', 'bindex-organizer', 'green', 'Orman Yeşili', 'gold',  'Sarı',  349900, 0, 0, 'preorder', 'Siparişten sonra 3–4 hafta içinde', 1, 5),
  ('BDX-GRN-BLK', 'bindex-organizer', 'green', 'Orman Yeşili', 'black', 'Siyah', 349900, 0, 0, 'preorder', 'Siparişten sonra 3–4 hafta içinde', 1, 6),
  ('BDX-BLK-PRP', 'bindex-organizer', 'black', 'Gece Siyahı', 'purple', 'Mor', 349900, 0, 0, 'preorder', 'Siparişten sonra 3–4 hafta içinde', 1, 7),
  ('BDX-BLK-GRN', 'bindex-organizer', 'black', 'Gece Siyahı', 'green', 'Yeşil', 349900, 0, 0, 'preorder', 'Siparişten sonra 3–4 hafta içinde', 1, 8),
  ('BDX-BLK-BLU', 'bindex-organizer', 'black', 'Gece Siyahı', 'blue', 'Mavi', 349900, 0, 0, 'preorder', 'Siparişten sonra 3–4 hafta içinde', 1, 9),
  ('BDX-BLK-RED', 'bindex-organizer', 'black', 'Gece Siyahı', 'red', 'Kırmızı', 349900, 0, 0, 'preorder', 'Siparişten sonra 3–4 hafta içinde', 1, 10),
  ('BDX-BRD-PRP', 'bindex-organizer', 'red', 'Bordo', 'purple', 'Mor', 349900, 0, 0, 'preorder', 'Siparişten sonra 3–4 hafta içinde', 1, 11),
  ('BDX-BRD-GRN', 'bindex-organizer', 'red', 'Bordo', 'green', 'Yeşil', 349900, 0, 0, 'preorder', 'Siparişten sonra 3–4 hafta içinde', 1, 12),
  ('BDX-BRD-BLU', 'bindex-organizer', 'red', 'Bordo', 'blue', 'Mavi', 349900, 0, 0, 'preorder', 'Siparişten sonra 3–4 hafta içinde', 1, 13),
  ('BDX-BRD-RED', 'bindex-organizer', 'red', 'Bordo', 'red', 'Kırmızı', 349900, 0, 0, 'preorder', 'Siparişten sonra 3–4 hafta içinde', 1, 14),
  ('BDX-GRN-PRP', 'bindex-organizer', 'green', 'Orman Yeşili', 'purple', 'Mor', 349900, 0, 0, 'preorder', 'Siparişten sonra 3–4 hafta içinde', 1, 15),
  ('BDX-GRN-GRN', 'bindex-organizer', 'green', 'Orman Yeşili', 'green', 'Yeşil', 349900, 0, 0, 'preorder', 'Siparişten sonra 3–4 hafta içinde', 1, 16),
  ('BDX-GRN-BLU', 'bindex-organizer', 'green', 'Orman Yeşili', 'blue', 'Mavi', 349900, 0, 0, 'preorder', 'Siparişten sonra 3–4 hafta içinde', 1, 17),
  ('BDX-GRN-RED', 'bindex-organizer', 'green', 'Orman Yeşili', 'red', 'Kırmızı', 349900, 0, 0, 'preorder', 'Siparişten sonra 3–4 hafta içinde', 1, 18)
ON CONFLICT (sku) DO NOTHING;

-- Settings are JSON values. Amounts in kuruş, VAT in basis points (2000 = %20).
INSERT INTO settings (key, value, updated_by) VALUES
  ('vatRateBp', '2000', 'seed'),
  ('shippingFeeKurus', '0', 'seed'),
  ('freeShippingThresholdKurus', 'null', 'seed'),
  ('carriers', '[{"id":"yurtici","name":"Yurtiçi Kargo","trackingUrlTemplate":"https://www.yurticikargo.com/tr/online-servisler/gonderi-sorgula?code={trackingNumber}"},{"id":"aras","name":"Aras Kargo","trackingUrlTemplate":"https://kargotakip.araskargo.com.tr/mainpage.aspx?code={trackingNumber}"}]', 'seed')
ON CONFLICT (key) DO NOTHING;

INSERT INTO counters (name, value) VALUES ('order', 0) ON CONFLICT (name) DO NOTHING;
