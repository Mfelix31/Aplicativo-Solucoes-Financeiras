// Testes de tela (tests-tela/): abrem as páginas num navegador de verdade e conferem o que o usuário vê.
// Rodar: npm run test:tela  (na primeira vez: npx playwright install chromium)
// Num computador que já tem o Chrome instalado: CHROME=/caminho/do/chrome npm run test:tela
const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: 'tests-tela',
  timeout: 30000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:8123',
    locale: 'pt-BR',
    timezoneId: 'America/Cuiaba',
    launchOptions: process.env.CHROME ? { executablePath: process.env.CHROME, args: ['--no-sandbox'] } : {}
  },
  webServer: { command: 'node scripts/servidor.js 8123', url: 'http://localhost:8123/index.html', reuseExistingServer: !process.env.CI }
});
