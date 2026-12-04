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

test('buy → pay (mock) → see it in admin → ship → shipping mail queued', async ({ page }, info) => {
  const shot = (name: string) => page.screenshot({ path: `test-results/screens/${info.project.name}-${name}.png`, fullPage: true });
  await stubTurnstile(page);

  // 1. Landing: pick Bordo + Siyah çekecek in the configurator and add to cart.
  await page.goto('/');
  const configurator = page.locator('#experience');
  await configurator.scrollIntoViewIfNeeded();
  await configurator.getByRole('button', { name: 'Bordo', exact: true }).click();
  await configurator.getByRole('button', { name: 'Siyah çekecek' }).click();
  const add = page.locator('[data-offer-add]');
  await expect(add).toBeEnabled();
  await add.click();

  const drawer = page.locator('#bx-cart');
  await expect(drawer).toBeVisible();
  await expect(drawer).toContainText('Bordo · Siyah çekecek');
  await drawer.getByRole('button', { name: /adedi artır/ }).click();
  await expect(drawer.locator('.bx-qty__value')).toHaveText('2');
  await drawer.getByRole('link', { name: 'Ödemeye geç' }).click();

  // 2. Checkout.
  await expect(page).toHaveURL(/\/odeme$/);
  await expect(page.locator('[data-summary] .bx-line')).toContainText('2 adet');
  await page.getByRole('button', { name: 'Ödemeye geç' }).click();
  await expect(page.locator('#err-contact-email')).not.toBeEmpty(); // client-side errors first

  await page.locator('#contact-firstName').fill('Ayşe');
  await page.locator('#contact-lastName').fill('Yılmaz');
  await page.locator('#contact-email').fill('e2e@example.com');
  await page.locator('#contact-phone').fill('0532 123 45 67');
  await page.locator('#shippingAddress-city').selectOption('İzmir');
  await page.locator('#shippingAddress-district').selectOption('Karşıyaka');
  await page.locator('#shippingAddress-addressLine').fill('Bostanlı Mah. 1234 Sok. No: 5 D: 3');
  await page.getByRole('radio', { name: 'Kurumsal' }).check({ force: true });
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

  // 5. Admin (DEV_ADMIN_BYPASS=true locally): find, prepare, ship.
  await page.goto(`/admin?q=${publicNo}`);
  await page.getByRole('link', { name: publicNo }).click();
  await expect(page.locator('.ad-title')).toHaveText(`Sipariş ${publicNo}`);
  await expect(page.getByText('Örnek Teknoloji A.Ş.')).toBeVisible();
  await page.getByRole('button', { name: 'Hazırlanıyor olarak işaretle' }).click();
  await page.locator('#ship-tracking').fill('E2E123456');
  await page.getByRole('button', { name: 'Kargoya ver' }).click();
  await expect(page.locator('[data-admin-ok]')).toContainText('Kargoya verildi');
  await expect(page.getByText('Hazırlanıyor → Kargoya verildi')).toBeVisible();
  await shot('admin-order');

  // 6. Mail log has the confirmation and the shipping mail for this order.
  await page.goto('/admin/epostalar');
  const rows = page.locator('tbody tr', { hasText: publicNo });
  await expect(rows.filter({ hasText: /Siparişin alındı/ })).toHaveCount(1);
  await expect(rows.filter({ hasText: /Siparişin kargoda/ })).toHaveCount(1);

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
  await page.evaluate(() => localStorage.setItem('bindex.cart.v1', JSON.stringify([{ sku: 'BDX-GRN-GLD', qty: 1 }])));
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
  expect(await page.evaluate(() => localStorage.getItem('bindex.cart.v1'))).toContain('BDX-GRN-GLD');
});
