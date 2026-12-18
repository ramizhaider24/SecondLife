import { expect, test } from '@playwright/test'

// Screenshots of every major page at three sizes, for human review: VISUAL_PASS=name npx playwright test e2e/visual.spec.ts
const OUT = `../reports/visual/${process.env.VISUAL_PASS ?? 'latest'}`
const SIZES = { desktop: { width: 1366, height: 900 }, tablet: { width: 820, height: 1100 }, mobile: { width: 390, height: 844 } }

let reportId = ''
test.beforeAll(async ({ request }) => {
  expect((await request.post('/api/v1/demo/seed')).ok()).toBeTruthy()
  const sent = await request.post('/api/v1/analyses', {
    headers: { 'Idempotency-Key': `visual-${Date.now()}` },
    data: { productId: 'gpu-nvidia-geforce-rtx-3080-10gb', title: 'ASUS TUF RTX 3080 10GB, like new, 6 months warranty, original box', askingPrice: 420, currency: 'CAD', dataset: 'DEMO' },
  })
  const job = (await sent.json()).jobId
  for (let i = 0; i < 100; i++) {
    const s = await (await request.get(`/api/v1/jobs/${job}`)).json()
    if (s.status === 'SUCCEEDED') { reportId = s.resultRef; return }
    await new Promise((r) => setTimeout(r, 300))
  }
})

const PAGES: [string, () => string][] = [
  ['landing', () => '/'], ['analyze', () => '/analyze'], ['report', () => `/reports/${reportId}`], ['inspect', () => `/reports/${reportId}/inspect`],
  ['collect', () => '/collect'], ['compare', () => '/compare?ids=gpu-nvidia-geforce-rtx-3080-10gb,gpu-nvidia-geforce-rtx-3070-8gb,gpu-amd-radeon-rx-6800-xt-16gb'],
  ['rankings', () => '/rankings'], ['upgrade', () => '/upgrade'], ['builder', () => '/builder'], ['history', () => '/history?product=gpu-nvidia-geforce-rtx-3080-10gb'],
  ['watchlist', () => '/watchlist'], ['portfolio', () => '/portfolio'], ['selling', () => '/selling'], ['operations', () => '/operations'], ['settings', () => '/settings'],
]

for (const [theme, size] of [['light', 'desktop'], ['light', 'tablet'], ['light', 'mobile'], ['dark', 'desktop']] as const) {
  test(`screenshots ${theme} ${size}`, async ({ page }) => {
    test.setTimeout(240_000)
    await page.setViewportSize(SIZES[size])
    await page.addInitScript((t) => { localStorage.setItem('dataset', 'DEMO'); localStorage.setItem('theme', t) }, theme)
    for (const [name, path] of PAGES) {
      await page.goto(path())
      await page.waitForLoadState('networkidle')
      await page.waitForTimeout(400)
      await page.screenshot({ path: `${OUT}/${theme}-${size}-${name}.png`, fullPage: true })
    }
  })
}
