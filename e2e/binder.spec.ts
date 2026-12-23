import { expect, test } from '@playwright/test';

// The other tests run without WebGL (see playwright.config.ts). This file needs it.
// Software rendering is slow, so reduced motion skips the animations: a few frames are enough.
test.use({ launchOptions: { args: [] }, contextOptions: { reducedMotion: 'reduce' } });

test('the 3D binder opens, turns its pages and closes', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.locator('#experience').scrollIntoViewIfNeeded();
  const toggle = page.locator('[data-open]');
  await expect(toggle).toBeEnabled({ timeout: 30_000 }); // the scene loads when the section comes near
  const flip = page.getByRole('button', { name: 'Sayfaları çevir' });
  const canvas = page.locator('.bx3-canvas');
  await expect(flip).toBeHidden();
  const closed = await canvas.screenshot();

  await toggle.click();
  await expect(toggle).toHaveText('Kapat');
  await expect.poll(async () => (await canvas.screenshot()).equals(closed)).toBe(false);
  await flip.click();
  await toggle.click();
  await expect(toggle).toHaveText('İçini aç');
  await expect(flip).toBeHidden();
  expect(errors).toEqual([]);
});

test('the name is written on the cover letter by letter', async ({ page }) => {
  await page.goto('/');
  await page.locator('#experience').scrollIntoViewIfNeeded();
  await expect(page.locator('[data-open]')).toBeEnabled({ timeout: 30_000 });
  const field = page.getByLabel('İSMİNİ YAZ'), canvas = page.locator('.bx3-canvas');
  await field.pressSequentially('i');
  await expect(field).toHaveValue('İ');
  await page.waitForTimeout(1000); // the cover has turned to the front
  const one = await canvas.screenshot();
  await field.pressSequentially('z<');
  await expect(field).toHaveValue('İZ');
  await field.pressSequentially(' uzun bir isim');
  await expect(field).toHaveValue('İZ UZUN BİR İSİM');
  await expect.poll(async () => (await canvas.screenshot()).equals(one)).toBe(false);
});
