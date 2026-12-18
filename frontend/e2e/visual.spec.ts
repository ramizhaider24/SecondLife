import { expect, test, type Page } from '@playwright/test'

// Screenshots of every major page for human review:  VISUAL_PASS=name npx playwright test e2e/visual.spec.ts
// Empty states are captured by answering the list endpoints with empty lists in the browser only; stored data is never touched.
// Populated states use DEMO records, which the interface labels as demo data.
const OUT = `../reports/visual/${process.env.VISUAL_PASS ?? 'latest'}`
const SIZES = { desktop1440: { width: 1440, height: 900 }, laptop1280: { width: 1280, height: 800 }, tablet820: { width: 820, height: 1100 }, mobile390: { width: 390, height: 844 } }
const VARIANTS = (['light', 'dark'] as const).flatMap((t) => (Object.keys(SIZES) as (keyof typeof SIZES)[]).map((s) => [t, s] as const))

let reportId = ''
const EMPTY_PAGES: [string, string][] = [['landing', '/'], ['watchlist', '/watchlist'], ['portfolio', '/portfolio'], ['selling', '/selling'], ['upgrade', '/upgrade'], ['rankings', '/rankings']]
const POPULATED: [string, () => string][] = [
  ['landing', () => '/'], ['analyze', () => '/analyze'], ['report', () => `/reports/${reportId}`], ['inspect', () => `/reports/${reportId}/inspect`],
  ['collect', () => '/collect'], ['compare', () => '/compare?ids=gpu-nvidia-geforce-rtx-3080-10gb,gpu-nvidia-geforce-rtx-3070-8gb,gpu-amd-radeon-rx-6800-xt-16gb'],
  ['rankings', () => '/rankings'], ['upgrade', () => '/upgrade'], ['builder', () => '/builder'], ['ownership', () => '/ownership'], ['history', () => '/history?product=gpu-nvidia-geforce-rtx-3080-10gb'],
  ['shortlist', () => '/shortlist'], ['watchlist', () => '/watchlist'], ['portfolio', () => '/portfolio'], ['selling', () => '/selling'], ['operations', () => '/operations'], ['settings', () => '/settings'],
]

test.describe.configure({ mode: 'serial' })

async function shoot(page: Page, theme: string, size: keyof typeof SIZES, group: string, name: string, path: string) {
  await page.goto(path)
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(450)
  await page.screenshot({ path: `${OUT}/${group}/${theme}-${size}-${name}.png`, fullPage: true })
}

test('empty states', async ({ page }) => {
  test.setTimeout(300_000)
  for (const pattern of ['**/api/v1/watchlist', '**/api/v1/portfolio', '**/api/v1/notifications', '**/api/v1/reports?*']) {
    await page.route(pattern, (route) => route.fulfill({ json: pattern.includes('reports') ? { items: [] } : [] }))
  }
  await page.route('**/api/v1/rankings?*', (route) => route.fulfill({ json: { notice: 'Rankings use a theoretical specification index, not measured benchmarks.', items: [] } }))
  for (const [theme, size] of VARIANTS) {
    await page.setViewportSize(SIZES[size])
    await page.addInitScript((t) => { localStorage.setItem('dataset', 'DEMO'); localStorage.setItem('theme', t) }, theme)
    for (const [name, path] of EMPTY_PAGES) await shoot(page, theme, size, 'empty', name, path)
  }
})

test('seed demo data', async ({ request }) => {
  expect((await request.post('/api/v1/demo/seed')).ok()).toBeTruthy()
  const sent = await request.post('/api/v1/analyses', {
    headers: { 'Idempotency-Key': `visual-${Date.now()}` },
    data: { productId: 'gpu-nvidia-geforce-rtx-3080-10gb', title: 'ASUS TUF RTX 3080 10GB, like new, 6 months warranty, original box', askingPrice: 420, currency: 'CAD', dataset: 'DEMO' },
  })
  const job = (await sent.json()).jobId
  for (let i = 0; i < 100; i++) {
    const s = await (await request.get(`/api/v1/jobs/${job}`)).json()
    if (s.status === 'SUCCEEDED') { reportId = s.resultRef; break }
    await new Promise((r) => setTimeout(r, 300))
  }
  const have = await (await request.get('/api/v1/portfolio')).json()
  if (have.length > 0) return // demo records already present from an earlier pass
  await request.post('/api/v1/watchlist', { data: { productId: 'gpu-nvidia-geforce-rtx-3070-8gb', targetPriceCad: 300, dataset: 'DEMO' } })
  for (const [productId, paid] of [['gpu-nvidia-geforce-rtx-3080-10gb', 480], ['gpu-nvidia-geforce-rtx-3070-8gb', 390]] as const) {
    await request.post('/api/v1/portfolio', { data: { productId, purchasePriceCad: paid, purchaseDate: '2025-06-01', dataset: 'DEMO', condition: { grade: 'GOOD', findings: {}, accessories: [], warrantyMonths: null, batteryHealthPct: null } } })
  }
})

for (const [theme, size] of VARIANTS) {
  test(`populated ${theme} ${size}`, async ({ page }) => {
    test.setTimeout(300_000)
    await page.setViewportSize(SIZES[size])
    await page.addInitScript((t) => { localStorage.setItem('dataset', 'DEMO'); localStorage.setItem('theme', t) }, theme)
    for (const [name, path] of POPULATED) await shoot(page, theme, size, 'populated', name, path())
  })
}
