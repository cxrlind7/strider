// La página de GitHub (cxrlind7.github.io/strider) vista en un iPhone (WebKit).
const { test, expect } = require('@playwright/test');

test('en iPhone: "Para iPhone" va primero y lleva a la guía de Safari', async ({ page }) => {
  await page.goto('/strider/');
  const ios = page.locator('#dl-iphone');
  await expect(ios).toHaveClass(/main/);
  await expect(ios).toHaveAttribute('href', '#iphone');
  await expect(page.locator('.btns .btn').first()).toHaveId('dl-iphone');
  await expect(page.locator('#detect')).toContainText('Strider se usa en Safari');
  await expect(page.locator('body')).not.toContainText('muy pronto');
  await expect(page.locator('#dl-android')).toHaveAttribute('href', /Strider\.apk$/);
});

test('sección de iPhone: botón a Strider, video y guía con las capturas reales (todas cargan)', async ({ page }) => {
  await page.goto('/strider/#iphone');
  await expect(page.locator('#iphone a[href="app/"]')).toBeVisible();
  const g = page.locator('#iphone .guide');
  await expect(g).toContainText('Agregar marcador a');
  await expect(g).toContainText('Conectar con Intervals');
  await expect(g).not.toContainText(/clave/i);
  const imgs = g.locator('.gimgs img');
  await expect(imgs).toHaveCount(15);
  for (const src of await imgs.evaluateAll(l => l.map(i => i.getAttribute('src'))))
    expect((await page.request.get('/strider/' + src)).status(), src).toBe(200);
  expect((await page.request.get('/strider/' + await page.locator('#iphone video').getAttribute('src'))).status()).toBe(200);
});

test('los documentos de diseño no se publican', async ({ request }) => {
  expect((await request.get('/strider/superpowers/specs/2026-12-27-strider-web-iphone-design.md')).status()).toBe(404);
});

test('la guía de iPhone no se sale de la pantalla (las capturas se deslizan dentro de su paso)', async ({ page }) => {
  await page.goto('/strider/#iphone');
  await expect(page.locator('#iphone .guide')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(await page.evaluate(() => innerWidth));
  const li = await page.locator('#iphone .guide > li').nth(1).boundingBox();
  expect(li.x + li.width).toBeLessThanOrEqual(await page.evaluate(() => innerWidth));
});
