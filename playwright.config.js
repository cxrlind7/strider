// Pruebas de la versión web en WebKit (el motor de Safari) con pantalla de iPhone.  Correr:  npm run e2e
const { defineConfig, devices } = require('@playwright/test');
module.exports = defineConfig({
  testDir: 'tests/e2e',
  timeout: 30000,
  reporter: 'line',
  use: { baseURL: 'http://127.0.0.1:4173/strider/app/' },   // pages.spec.js usa rutas absolutas (/strider/)
  webServer: { command: 'node tests/e2e/serve.js', url: 'http://127.0.0.1:4173/strider/app/index.html', reuseExistingServer: true },
  projects: [{ name: 'iPhone Safari (WebKit)', use: { ...devices['iPhone 15'] } }],
});
