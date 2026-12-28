// La página de GitHub (cxrlind7.github.io/strider) vista en un iPhone (WebKit).
// Mientras Intervals aprueba la conexión con botón, iPhone sale como "muy pronto" (IPHONE_LISTO = false en docs/index.html).
const { test, expect } = require('@playwright/test');

test('en iPhone: "Para iPhone" va primero y dice muy pronto', async ({ page }) => {
  await page.goto('/strider/');
  const ios = page.locator('#dl-iphone');
  await expect(ios).toHaveClass(/main/);
  await expect(ios).toContainText('muy pronto');
  await expect(ios).toHaveAttribute('href', '#iphone');
  await expect(page.locator('.btns .btn').first()).toHaveId('dl-iphone');
  await expect(page.locator('#detect')).toContainText('muy pronto');
  await expect(page.locator('#dl-android')).toHaveAttribute('href', /Strider\.apk$/);
});

test('la sección de iPhone avisa que viene pronto y todavía no muestra la guía', async ({ page }) => {
  await page.goto('/strider/#iphone');
  await expect(page.locator('#iphone')).toContainText('muy pronto');
  await expect(page.locator('#iphone .guide')).toHaveCount(0);
  await expect(page.locator('#iphone a[href="app/"]')).toHaveCount(0);
});

test('los documentos de diseño no se publican', async ({ request }) => {
  expect((await request.get('/strider/superpowers/specs/2026-12-27-strider-web-iphone-design.md')).status()).toBe(404);
});

test('vista previa (?ios=1): guía con las capturas reales del iPhone, que sí cargan', async ({ page }) => {
  await page.goto('/strider/?ios=1#iphone');
  const g = page.locator('#iphone .guide');
  await expect(g).toContainText('Agregar marcador a');
  await expect(g).toContainText('Conectar con Intervals');
  const imgs = g.locator('.gimgs img');
  await expect(imgs).toHaveCount(15);
  for (const src of await imgs.evaluateAll(l => l.map(i => i.getAttribute('src'))))
    expect((await page.request.get('/strider/' + src)).status(), src).toBe(200);
  await expect(page.locator('#dl-iphone')).toHaveAttribute('href', 'app/');
  expect((await page.request.get('/strider/' + await page.locator('#iphone video').getAttribute('src'))).status()).toBe(200);
});
