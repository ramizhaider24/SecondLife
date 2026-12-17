import { defineConfig, devices } from '@playwright/test'

// Runs against the real Compose stack (`./sl up`), not mocks.
export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never', outputFolder: '../reports/playwright' }]],
  outputDir: '../reports/playwright-artifacts',
  use: { baseURL: process.env.BASE_URL ?? 'http://127.0.0.1:8088', trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], channel: process.env.PW_CHANNEL || undefined } }],
})
