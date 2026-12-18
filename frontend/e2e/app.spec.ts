import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { extractListing } from '../../extension/extract.js'
import { importUrl } from '../../extension/lib.js'

const SHOTS = '../docs/screenshots'

test.beforeAll(async ({ request }) => {
  expect((await request.post('/api/v1/demo/seed')).ok()).toBeTruthy()
})
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('dataset', 'DEMO'))
})

async function accessible(page: Page) {
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  expect(result.violations.map((v) => `${v.id}: ${v.nodes[0]?.target}`)).toEqual([])
}

async function analyse(page: Page) {
  await page.getByLabel('Listing title').fill('ASUS TUF RTX 3080 10GB')
  await page.getByLabel('Listing description').fill('Like new, 6 months warranty, original box. Asking $420.')
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByLabel('Asking price')).toHaveValue('420')
  await page.getByRole('button', { name: 'Confirm product' }).click()
  await page.getByRole('button', { name: /Get analysis/ }).click()
  await expect(page.getByRole('heading', { name: /RTX 3080 10 GB/ })).toBeVisible({ timeout: 60_000 })
}

test('import, verify, assess, analyse, then inspect in person', async ({ page }) => {
  await page.goto('/')
  await page.screenshot({ path: `${SHOTS}/landing.png` })
  await accessible(page)
  await page.locator('#paste').fill('ASUS TUF RTX 3080 10GB, like new. Asking $420.')
  await page.getByRole('button', { name: 'Analyze listing' }).click()
  await expect(page.getByLabel('Listing description')).toHaveValue(/RTX 3080/)
  await accessible(page)
  await analyse(page)
  await expect(page.getByText('Demo data: not real prices')).toBeVisible()
  await page.screenshot({ path: `${SHOTS}/report.png`, fullPage: true })
  await accessible(page)

  const score = async () => Number(await page.locator('dt:text-is("Score") + dd').textContent())
  await page.getByRole('link', { name: 'Start inspection' }).click()
  const before = await score()
  await page.locator('label', { hasText: 'Fails' }).first().click()
  await expect.poll(score).toBeLessThan(before)
  await page.screenshot({ path: `${SHOTS}/inspection.png` })
  await accessible(page)
})

test('a listing captured by the extension arrives pre-filled', async ({ page }) => {
  await page.route('https://listing.test/**', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<meta property="og:description" content="Works great"><h1>RTX 3070 8GB</h1><p>$275</p><script>window.ran=1</script>',
    }),
  )
  await page.goto('https://listing.test/item')
  const listing = await page.evaluate(extractListing)
  expect(listing).toMatchObject({ title: 'RTX 3070 8GB', price: '275', text: 'Works great' })
  await page.goto(importUrl(listing))
  await expect(page.getByLabel('Listing title')).toHaveValue('RTX 3070 8GB')
  await expect(page.getByText('Imported from the browser extension')).toBeVisible()
})

const PAGES: [string, string, (page: Page) => Promise<void>][] = [
  ['compare', '/compare?ids=gpu-nvidia-geforce-rtx-3080-10gb,gpu-nvidia-geforce-rtx-3070-8gb', async (p) => expect(p.getByText('Theoretical index by workload')).toBeVisible()],
  ['rankings', '/rankings', async (p) => expect(p.getByRole('heading', { name: 'Best value' })).toBeVisible()],
  ['collect', '/collect', async (p) => expect(p.getByRole('button', { name: 'Read prices' })).toBeVisible()],
  ['upgrade', '/upgrade', async (p) => expect(p.getByRole('button', { name: 'Find upgrades' })).toBeVisible()],
  ['builder', '/builder', async (p) => {
    await p.getByRole('button', { name: 'Build', exact: true }).click()
    await expect(p.getByText(/Option 1/)).toBeVisible({ timeout: 60_000 })
  }],
  ['history', '/history?product=gpu-nvidia-geforce-rtx-3080-10gb', async (p) => expect(p.getByText('Resale forecast')).toBeVisible()],
  ['watchlist', '/watchlist', async (p) => expect(p.getByRole('heading', { name: 'Watchlist' })).toBeVisible()],
  ['portfolio', '/portfolio', async (p) => expect(p.getByRole('heading', { name: 'Your electronics' })).toBeVisible()],
  ['selling', '/selling', async (p) => expect(p.getByRole('heading', { name: 'Selling advisor' })).toBeVisible()],
  ['operations', '/operations', async (p) => expect(p.getByText('Service health')).toBeVisible()],
  ['settings', '/settings', async (p) => expect(p.getByText(/catalog products/)).toBeVisible()],
]

for (const [name, path, ready] of PAGES) {
  test(`${name} page works against the live stack and passes axe`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto(path)
    await ready(page)
    await page.screenshot({ path: `${SHOTS}/${name}.png` })
    await accessible(page)
    expect(errors).toEqual([])
  })
}

test('light theme and a phone-sized screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() => localStorage.setItem('theme', 'light'))
  await page.goto('/analyze')
  await analyse(page)
  await accessible(page)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(0)
  await page.screenshot({ path: `${SHOTS}/report-mobile.png` })
})

test('compare several pasted listings and rank them', async ({ page, request }) => {
  await request.post('/api/v1/demo/seed')
  await page.goto('/shortlist')
  await page.getByLabel('Listings').fill('ASUS TUF RTX 3080 10GB, like new, 6 months warranty, original box. Asking $420.\n\nMSI GeForce RTX 3070 8GB, good condition. $310\n\nsomething that is not hardware at all, free to a good home')
  await page.getByRole('button', { name: /Rank 3 listings/ }).click()
  const table = page.getByRole('table', { name: /ranked/ })
  await expect(table).toBeVisible({ timeout: 60_000 })
  await expect(table.getByRole('link', { name: /RTX 30[78]0/ })).toHaveCount(2)
  await expect(table.getByText(/Could not identify|No asking price/)).toBeVisible()
  await accessible(page)
})
