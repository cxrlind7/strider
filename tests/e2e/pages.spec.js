// La página de GitHub (cxrlind7.github.io/strider) vista en un iPhone (WebKit).
const { test, expect } = require('@playwright/test');

test('en iPhone: "Para iPhone" va primero y abre Strider web', async ({ page }) => {
  await page.goto('/strider/');
  const ios = page.locator('#dl-iphone');
  await expect(ios).toHaveClass(/main/);
  await expect(ios).toHaveAttribute('href', 'app/');
  await expect(page.locator('.btns .btn').first()).toHaveId('dl-iphone');
  await expect(page.locator('#detect')).toContainText('iPhone');
  await expect(page.locator('#dl-android')).toHaveAttribute('href', /Strider\.apk$/);
});

test('la sección "Para iPhone" muestra la misma guía que la app, con el botón para copiar el marcador', async ({ page }) => {
  await page.goto('/strider/#iphone');
  const g = page.locator('#iphone .guide');
  await expect(g).toContainText('Agrega el marcador');
  await expect(g).toContainText('Conectar con Intervals');
  await expect(g.locator('[data-copy="bookmarklet"]')).toBeVisible();
});

test('los documentos de diseño no se publican', async ({ request }) => {
  expect((await request.get('/strider/superpowers/specs/2026-12-27-strider-web-iphone-design.md')).status()).toBe(404);
});
