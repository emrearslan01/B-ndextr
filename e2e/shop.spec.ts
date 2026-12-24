import { expect, test, type Page } from '@playwright/test';

/**
 * Turnstile is replaced by a stub in the browser (no third-party network in
 * tests). The Worker still calls siteverify with Cloudflare's always-pass test
 * secret from .dev.vars.
 */
async function stubTurnstile(page: Page): Promise<void> {
  await page.route('https://challenges.cloudflare.com/turnstile/v0/api.js*', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `window.turnstile={render:function(el,o){setTimeout(function(){o.callback('XXXX.DUMMY.TOKEN')},50);return 'w'},reset:function(){},remove:function(){}};`,
    }),
  );
}

test('buy → pay (mock) → admin API ships → shipping mail queued → tracking', async ({ page }, info) => {
  const shot = (name: string) => page.screenshot({ path: `test-results/screens/${info.project.name}-${name}.png`, fullPage: true });
  await stubTurnstile(page);

  // 1. The landing page is for trying out; buying happens on the shop page.
  await page.goto('/');
  await expect(page.locator('#experience')).toBeAttached();
  await expect(page.locator('[data-offer-add]')).toHaveCount(0);
  await page.goto('/magaza/binder');
  await page.getByRole('radio', { name: 'Mor çekecek' }).check();
  await page.getByLabel('İsim / numara').fill('ışıl');
  const add = page.locator('[data-offer-add]');
  await expect(add).toBeEnabled();
  await add.click();

  const drawer = page.locator('#bx-cart');
  await expect(drawer).toBeVisible();
  await expect(drawer).toContainText('İsim: IŞIL');
  await expect(drawer).toContainText('Siyah · Mor çekecek');
  await drawer.getByRole('button', { name: /adedi artır/ }).click();
  await expect(drawer.locator('.bx-qty__value')).toHaveText('2');
  await drawer.getByRole('link', { name: 'Ödemeye geç' }).click();

  // 2. Checkout.
  await expect(page).toHaveURL(/\/odeme$/);
  await expect(page.locator('[data-summary] .bx-line')).toContainText('İsim: IŞIL · 2 adet');
  await page.getByRole('button', { name: 'Ödemeye geç' }).click();
  await expect(page.locator('#err-contact-email')).not.toBeEmpty(); // client-side errors first

  await page.locator('#contact-firstName').fill('Ayşe');
  await page.locator('#contact-lastName').fill('Yılmaz');
  await page.locator('#contact-email').fill('e2e@example.com');
  await page.locator('#contact-phone').fill('0532 123 45 67');
  await page.locator('#shippingAddress-city').selectOption('İzmir');
  await page.locator('#shippingAddress-district').selectOption('Karşıyaka');
  await page.locator('#shippingAddress-addressLine').fill('Bostanlı Mah. 1234 Sok. No: 5 D: 3');
  // Click the visible label: a forced click on the hidden radio can miss while the page is still scrolling.
  await page.locator('.bx-segment label', { hasText: 'Kurumsal' }).click();
  await expect(page.getByRole('radio', { name: 'Kurumsal' })).toBeChecked();
  await page.locator('#billing-companyName').fill('Örnek Teknoloji A.Ş.');
  await page.locator('#billing-taxOffice').fill('Karşıyaka');
  await page.locator('#billing-taxNumber').fill('4610001638');
  await page.locator('#consents-distanceSales').check();
  await page.locator('#consents-kvkk').check();
  await shot('checkout');
  await page.getByRole('button', { name: 'Ödemeye geç' }).click();

  // 3. Mock hosted payment page → success.
  await expect(page).toHaveURL(/\/api\/payments\/mock\//);
  await page.getByRole('button', { name: 'Başarılı öde' }).click();

  // 4. Result page.
  await expect(page).toHaveURL(/\/odeme\/sonuc\?no=BDX-\d{4}-\d{6}/);
  await expect(page.getByRole('heading', { name: 'Siparişin alındı.' })).toBeVisible();
  const publicNo = new URL(page.url()).searchParams.get('no')!;
  await expect(page.locator('[data-result-order]')).toContainText('Ödendi');
  expect(await page.evaluate(() => localStorage.getItem('bindex.cart.v1'))).toBe('[]');
  await shot('result');

  // 5. Admin API (DEV_ADMIN_BYPASS=true locally), the same calls the separate
  //    admin panel (bindex-admin repo) makes: find, prepare, ship.
  const admin = page.request;
  const list = await (await admin.get(`/api/admin/orders?q=${publicNo}`)).json();
  expect(list.items).toHaveLength(1);
  const id: string = list.items[0].id;
  const detail = await (await admin.get(`/api/admin/orders/${id}`)).json();
  expect(detail.items[0].customName).toBe('IŞIL');
  expect(detail.order.billingCompany).toBe('Örnek Teknoloji A.Ş.');
  expect((await admin.post(`/api/admin/orders/${id}/status`, { data: { to: 'preparing' } })).ok()).toBeTruthy();
  const shipped = await admin.post(`/api/admin/orders/${id}/shipment`, { data: { carrierId: detail.carriers[0].id, trackingNumber: 'E2E123456' } });
  expect(shipped.ok()).toBeTruthy();
  const after = await shipped.json();
  expect(after.order.status).toBe('shipped');
  expect(after.events.some((e: { fromStatus: string; toStatus: string }) => e.fromStatus === 'preparing' && e.toStatus === 'shipped')).toBeTruthy();

  // 6. Mail log has the confirmation and the shipping mail for this order.
  await expect(async () => {
    const mails = await (await admin.get('/api/admin/emails')).json();
    const mine = mails.items.filter((m: { publicNo: string }) => m.publicNo === publicNo).map((m: { type: string }) => m.type);
    expect(mine).toEqual(expect.arrayContaining(['order_confirmation', 'order_shipped']));
  }).toPass({ timeout: 10_000 });

  // 7. The customer sees the shipment in order tracking.
  await page.goto('/siparis-takip');
  await page.locator('#publicNo').fill(publicNo);
  await page.locator('#email').fill('e2e@example.com');
  await page.getByRole('button', { name: 'Sorgula' }).click();
  await expect(page.locator('[data-track-result]')).toContainText('E2E123456');
  await shot('tracking');
});

test('failed payment keeps the cart and offers a retry', async ({ page }) => {
  await stubTurnstile(page);
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('bindex.cart.v1', JSON.stringify([{ sku: 'BDX-BLK-GLD', qty: 1 }])));
  await page.goto('/odeme');
  await page.locator('#contact-firstName').fill('Mehmet');
  await page.locator('#contact-lastName').fill('Demir');
  await page.locator('#contact-email').fill('e2e-fail@example.com');
  await page.locator('#contact-phone').fill('05551112233');
  await page.locator('#shippingAddress-city').selectOption('Ankara');
  await page.locator('#shippingAddress-district').selectOption('Çankaya');
  await page.locator('#shippingAddress-addressLine').fill('Kızılay Mah. Atatürk Bulv. No: 10');
  await page.locator('#consents-distanceSales').check();
  await page.locator('#consents-kvkk').check();
  await page.getByRole('button', { name: 'Ödemeye geç' }).click();
  await page.getByRole('button', { name: 'Başarısız' }).click();
  await expect(page.getByRole('heading', { name: 'Ödemen alınamadı.' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Tekrar dene' })).toHaveAttribute('href', '/odeme');
  expect(await page.evaluate(() => localStorage.getItem('bindex.cart.v1'))).toContain('BDX-BLK-GLD');
});

test('coming soon: the products to come stand in three phases', async ({ page }) => {
  await page.goto('/en');
  await expect(page.locator('.sn-text')).toContainText('We are currently working on our next phases.');
  await expect(page.locator('.sn button, .sn form')).toHaveCount(0);
  await expect(page.locator('.sn-line li')).toHaveCount(5);
  await expect(page.locator('.sn-line strong')).toHaveText(['PHASE 1', 'PHASE 2', 'PHASE 3']);
});

test('the shop link leads to the products, the binder card to its page', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Mağaza' }).first().click();
  await expect(page).toHaveURL(/\/magaza$/);
  await expect(page.locator('.sl-card')).toHaveCount(4);
  await expect(page.locator('.sl-card--soon')).toHaveText(['Çok yakında', 'Çok yakında', 'Çok yakında']);
  await expect(page.locator('.sl')).not.toContainText('₺');
  await page.locator('.sl-card').first().click({ position: { x: 40, y: 40 } }); // the photo, not only the button
  await expect(page).toHaveURL(/\/magaza\/binder$/);
  await page.locator('.sp-crumbs a').click();
  await expect(page).toHaveURL(/\/magaza$/);
  await page.getByRole('link', { name: 'English' }).click();
  await expect(page).toHaveURL(/\/en\/shop$/);
  await page.locator('.sl-card').getByRole('link', { name: 'BINDEX Standard', exact: true }).click();
  await expect(page).toHaveURL(/\/en\/shop\/binder$/);
});

test('shop page: the product goes into the cart and stays there, in both languages', async ({ page }) => {
  await page.goto('/magaza/binder');
  await expect(page.locator('.sp-price')).toHaveText(/₺[\d.]+,\d\d/);
  await expect(page.locator('.sp-specs li')).toHaveCount(8);
  await expect(page.locator('.zip')).toHaveCount(0); // the 3D try-out stays on the landing page
  const add = page.locator('[data-offer-add]');
  await expect(add).toBeEnabled();
  await page.getByRole('radio', { name: 'Kırmızı çekecek' }).check();
  await expect(page.locator('[data-pull-name]')).toHaveText('Kırmızı');
  await page.getByLabel('İsim / numara').fill('ışıl 7');
  await page.getByRole('button', { name: 'Adedi artır', exact: true }).click();
  await add.click();
  const drawer = page.locator('#bx-cart');
  await expect(drawer).toContainText('Siyah · Kırmızı çekecek');
  await expect(drawer).toContainText('İsim: IŞIL 7');
  await expect(drawer.locator('.bx-qty__value')).toHaveText('2');

  await page.reload();
  await expect(page.locator('[data-cart-count]').first()).toHaveText('2');
  await page.getByRole('link', { name: 'English' }).click();
  await expect(page).toHaveURL(/\/en\/shop\/binder$/);
  await page.getByRole('button', { name: /^Cart/ }).click();
  await expect(drawer).toContainText('Black · Red zipper pull');
});

test('shop page: every small photo brings its large one', async ({ page }) => {
  await page.goto('/magaza/binder');
  const thumbs = page.locator('[data-gallery-thumb]');
  const large = page.locator('[data-gallery-stage] img');
  await expect(large.first()).toBeInViewport({ ratio: 0.5 });
  for (const i of [1, 4, 0]) {
    await thumbs.nth(i).click();
    await expect(large.nth(i)).toBeInViewport({ ratio: 0.5 });
    await expect(thumbs.nth(i)).toHaveAttribute('aria-current', 'true');
  }
});

test('shop page: without prices nothing can be bought, and trying again works', async ({ page }) => {
  let down = true;
  await page.route('**/api/products', (route) => (down ? route.abort() : route.continue()));
  await page.goto('/magaza/binder');
  await expect(page.locator('[data-offer-status]')).toContainText('Fiyat yüklenemedi');
  down = false;
  await page.getByRole('button', { name: 'Tekrar dene' }).click();
  await expect(page.getByRole('button', { name: 'Sepete ekle' })).toBeEnabled();
  expect(await page.evaluate(() => localStorage.getItem('bindex.cart.v1'))).toBeNull();
});

test('without WebGL the product photo replaces the 3D binder', async ({ page }) => {
  await page.goto('/');
  await page.locator('#experience').scrollIntoViewIfNeeded();
  await expect(page.locator('.bx3-fallback img')).toBeVisible();
  await expect(page.locator('[data-open]')).toBeHidden();
});

test('the zipper slider runs to the chosen colour and can be dragged', async ({ page }) => {
  await page.goto('/');
  const slider = page.locator('.zip__slider');
  const colour = (name: string) => page.getByRole('button', { name: `${name} çekecek` });
  await expect(colour('Sarı')).toHaveAttribute('aria-pressed', 'true');
  const start = (await slider.boundingBox())!.x;
  await colour('Kırmızı').click();
  await expect(colour('Kırmızı')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => (await slider.boundingBox())!.x - start).toBeGreaterThan(150);

  // drag it back up to the first colour
  const box = (await slider.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x - 260, box.y + box.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect(colour('Sarı')).toHaveAttribute('aria-pressed', 'true');
});

// Without WebGL: software rendering would redraw the binder on every key (e2e/binder.spec.ts covers the cover itself).
test('the name field writes capitals, drops what cannot be printed and stops at 12', async ({ page }) => {
  await page.goto('/');
  const field = page.getByLabel('İSİM / NUMARA YAZ');
  await field.pressSequentially('iz<');
  await expect(field).toHaveValue('İZ');
  await field.pressSequentially(' uzun 34 bir');
  await expect(field).toHaveValue('İZ UZUN 34 B');
  await expect(page.locator('[data-name-count]')).toHaveText('12 / 12');
});

test('the capsules of the opening come and go in a loop, and stand still with reduced motion', async ({ page }) => {
  await page.goto('/');
  const cells = page.locator('.hm-cell');
  await expect(cells).toHaveCount(6);
  expect(await cells.first().evaluate((el) => el.getAnimations()[0]?.effect?.getTiming().iterations)).toBe(Infinity);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await cells.last().evaluate((el) => [el.getAnimations().length, getComputedStyle(el).opacity])).toEqual([0, '1']);
});

test('the zipper pull of the header can be dragged along the bar, stops at its end and slides home', async ({ page }) => {
  await page.goto('/magaza');
  const pull = page.locator('.nv-pull');
  const start = (await pull.boundingBox())!;
  const width = page.viewportSize()!.width;
  await page.mouse.move(start.x + 11, start.y + 40);
  await page.mouse.down();
  await page.mouse.move(start.x + 161, start.y + 60, { steps: 5 });
  expect((await pull.boundingBox())!.x).toBeCloseTo(start.x + 150, 0);
  await page.mouse.move(width + 200, start.y + 60, { steps: 5 });
  const end = (await pull.boundingBox())!;
  expect(end.x + end.width).toBeLessThanOrEqual(width);
  expect(end.x).toBeGreaterThan(width - 60);
  await page.mouse.up();
  await expect.poll(async () => Math.round((await pull.boundingBox())!.x)).toBe(Math.round(start.x));
  await expect(page).toHaveURL(/\/magaza$/);
});

test('a click on the zipper pull leads to the top of the home page, letting go after a drag does not', async ({ page }) => {
  await page.goto('/magaza');
  const pull = page.getByRole('link', { name: 'Ana sayfanın başına git' });
  const at = (await pull.boundingBox())!;
  await page.mouse.move(at.x + 17, at.y + 60);
  await page.mouse.down();
  await page.mouse.move(at.x + 97, at.y + 60, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(300);
  await expect(page).toHaveURL(/\/magaza$/);
  await pull.click();
  await expect(page).toHaveURL(/:\d+\/$/);

  // On the home page itself it scrolls up.
  await page.evaluate(() => scrollTo({ top: 600, behavior: 'instant' }));
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(300);
  await pull.click();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);

  await page.goto('/en/shop');
  await page.getByRole('link', { name: 'To the top of the home page' }).click();
  await expect(page).toHaveURL(/\/en$/);
});

test('the headline above the features changes every three seconds', async ({ page }) => {
  await page.goto('/');
  const box = page.locator('[data-headlines]');
  await expect(box.locator('p').first()).toContainText('%100 Yerli'); // a slow page may already show the next one
  await expect(box.locator('.is-on')).toContainText('tek binder', { timeout: 12_000 });
  await expect(box.getByText('%100 Yerli')).toBeHidden();
  await expect(page.locator('[data-features] li')).toHaveCount(8);
});

test('the black dot in the last section leads back to the top', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); // jumps instead of gliding
  await page.goto('/');
  const dot = page.getByRole('link', { name: 'Başa dön' });
  await expect(dot).toHaveCount(1);
  await dot.click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});

test('phone: the shop word stays in the header, clear of the logo', async ({ page }) => {
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 700 });
    await page.goto('/');
    const word = (await page.locator('.bx-nav__shop span').boundingBox())!;
    const logo = (await page.locator('.bx-nav__logo').boundingBox())!;
    const lang = (await page.locator('.bx-nav__lang').boundingBox())!;
    expect(word.width).toBeGreaterThan(40);
    expect(word.x + word.width).toBeLessThan(logo.x);
    expect(logo.x + logo.width).toBeLessThan(lang.x);
  }
});

test('big monitor: the same composition as on a laptop, only larger', async ({ page }) => {
  const parts = ['.nv-pull', '.sp-stage', '.sp-buy h1', '.sp-cap', '.sp-offer'];
  const seen: number[][] = [];
  for (const [width, height] of [[1440, 760], [2880, 1520]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto('/magaza/binder');
    await expect(page.locator('[data-offer-add]')).toBeEnabled();
    const boxes = await Promise.all(parts.map((p) => page.locator(p).first().boundingBox()));
    seen.push(boxes.flatMap((b) => [b!.x, b!.y, b!.width, b!.height].map((n) => (n / width) * 1440)));
    // the pull does not cover the small photos
    const pull = boxes[0]!;
    expect(pull.x + pull.width).toBeLessThanOrEqual((await page.locator('.sp-thumbs').boundingBox())!.x);
  }
  seen[0]!.forEach((n, i) => expect(Math.abs(n - seen[1]![i]!)).toBeLessThan(3));
});

test('animations stand still while their section is out of sight', async ({ page }) => {
  // the gallery also stands still while the 3D view is prepared: leave that out here
  await page.route('**/vendor/three.min.js', (r) => r.abort());
  await page.goto('/');
  const gallery = (): Promise<string[]> =>
    page.locator('.hm-comb').evaluate((comb) => [...new Set(comb.getAnimations({ subtree: true }).map((a) => a.playState))]);
  await expect.poll(gallery).toEqual(['running']);
  await page.locator('.bx-footer').evaluate((f) => f.scrollIntoView({ behavior: 'instant' }));
  await expect.poll(gallery).toEqual(['paused']);
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await expect.poll(gallery).toEqual(['running']);
});

test('all product photos load, also the small one in the cart', async ({ page }) => {
  const missing: string[] = [];
  page.on('response', (r) => { if (r.status() >= 400 && r.url().includes('/assets/')) missing.push(r.url()); });
  await page.goto('/magaza/binder');
  for (const thumb of await page.locator('[data-gallery-thumb]').all()) await thumb.click();
  await page.locator('[data-offer-add]').click();
  await expect.poll(() => page.locator('.bx-line__img').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  expect(missing).toEqual([]);
});

test('votes: one per browser, remembered, and live on another open page', async ({ page, browser, baseURL }) => {
  const other = await browser.newPage({ baseURL });
  const box = (p: typeof page) => p.locator('[data-vote="1"]');
  const count = async (p: typeof page) => Number((await box(p).locator('[data-count]').innerText()).match(/^(\d+) oy/)?.[1] ?? 0);
  for (const p of [page, other]) {
    await p.goto('/');
    await box(p).scrollIntoViewIfNeeded();
    await expect(box(p).locator('[data-count]')).toHaveText(/oy/);
  }
  const before = await count(other);
  await box(page).getByRole('button', { name: 'Evet' }).click();
  await expect(box(page).getByRole('button', { name: 'Evet' })).toHaveAttribute('aria-pressed', 'true');
  await expect(box(page).getByRole('button', { name: 'Evet' })).toContainText('%');
  await expect.poll(() => count(other), { timeout: 15_000 }).toBeGreaterThan(before);
  await page.reload();
  await box(page).scrollIntoViewIfNeeded();
  await expect(box(page).getByRole('button', { name: 'Evet' })).toHaveAttribute('aria-pressed', 'true');
  await other.close();
});

test('legal pages: the footer leads to delivery and returns, and no section waits for its text', async ({ page }) => {
  await page.goto('/magaza');
  await page.locator('.bx-footer').getByRole('link', { name: 'Teslimat ve iade' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Teslimat, İade ve Değişim');
  await expect(page.getByText('Fermuar mekanizmasındaki üretim kaynaklı arızalar.')).toBeVisible();
  for (const slug of ['kvkk-aydinlatma-metni', 'mesafeli-satis-sozlesmesi', 'on-bilgilendirme-formu', 'gizlilik-ve-cerez-politikasi']) {
    await page.goto(`/yasal/${slug}`);
    await expect(page.locator('.bx-prose h2').first()).toBeVisible();
    await expect(page.locator('.bx-prose')).not.toContainText('['); // nothing left to fill in
    await expect(page.locator('.bx-prose')).not.toContainText('Can Tanyeri'); // only on the contact page
  }
});

test('the contact page names the seller, and the footer leads to the about page', async ({ page }) => {
  await page.goto('/iletisim');
  const seller = page.locator('section', { has: page.getByRole('heading', { name: 'Satıcı bilgileri' }) });
  for (const text of ['C&B Design', 'Can Tanyeri', 'Kadıköy / İstanbul', 'Göztepe', 'bindex.contact@gmail.com']) await expect(seller).toContainText(text);
  await expect(page.locator('main form')).toHaveCount(0);
  await page.locator('.bx-footer').getByRole('link', { name: 'Hakkımızda' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hakkımızda');
});
