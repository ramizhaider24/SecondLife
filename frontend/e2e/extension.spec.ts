/**
 * Loads the unpacked extension into Chromium and drives its popup against local test pages.
 *
 * Limits: automation cannot click the browser toolbar, so the popup is opened as a page and the
 * "active tab" lookup is pointed at the test page. A test copy of the manifest grants access to the
 * test pages in place of the activeTab grant a real click would give.
 */
import { chromium, expect, test, type BrowserContext, type Page } from '@playwright/test'
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const SOURCE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../extension')
const SITE = 'http://127.0.0.1:4599'
const run = Date.now() % 100000

const PAGES: Record<string, string> = {
  '/a': `<title>a</title><h1>RTX 3080 10GB like new</h1><p>Asking $4${run % 90 + 10}.00 firm</p>`,
  '/b': `<title>b</title><meta property="og:title" content="RTX 3080 10GB with box"><meta property="product:price:amount" content="455"><p>.</p>`,
  '/noprice': '<title>c</title><h1>Mystery box of cables</h1><p>Message me</p>',
  '/malformed': '<script type="application/ld+json">{not json</script><p>nothing else</p>',
}

let server: Server

test.beforeAll(async () => {
  server = createServer((request, response) => {
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
    response.end(`<!doctype html><meta charset="utf-8">${PAGES[request.url ?? ''] ?? ''}`)
  })
  await new Promise<void>((resolve) => server.listen(4599, '127.0.0.1', resolve))
})
test.afterAll(() => server.close())

async function launch(grantTestSite: boolean) {
  const directory = mkdtempSync(path.join(tmpdir(), 'sl-ext-'))
  cpSync(SOURCE, directory, { recursive: true })
  if (grantTestSite) {
    const manifest = JSON.parse(readFileSync(path.join(directory, 'manifest.json'), 'utf8'))
    manifest.host_permissions.push(`${SITE}/*`)
    writeFileSync(path.join(directory, 'manifest.json'), JSON.stringify(manifest))
  }
  const context = await chromium.launchPersistentContext(mkdtempSync(path.join(tmpdir(), 'sl-profile-')), {
    channel: 'chromium',
    args: [`--disable-extensions-except=${directory}`, `--load-extension=${directory}`],
  })
  // The extension has no service worker, so its id is read from the extensions page.
  const settings = await context.newPage()
  await settings.goto('chrome://extensions')
  const id = await settings.locator('extensions-item').first().getAttribute('id')
  await settings.close()
  return { context, id: id! }
}

async function popup(context: BrowserContext, id: string, listing: Page) {
  const page = await context.newPage()
  await page.addInitScript((url) => {
    const query = chrome.tabs.query.bind(chrome.tabs)
    chrome.tabs.query = (async () => {
      const found = (await query({})).filter((tab) => tab.url === url)
      return found.length ? found : query({ active: true, currentWindow: true })
    }) as typeof chrome.tabs.query
  }, listing.url())
  await page.goto(`chrome-extension://${id}/popup.html`)
  return page
}

async function visit(context: BrowserContext, route: string) {
  const page = await context.newPage()
  await page.goto(SITE + route)
  return page
}

test('reads a listing, collects comparables, and saves them in the app', async () => {
  const { context, id } = await launch(true)
  try {
    const first = await popup(context, id, await visit(context, '/a'))
    await expect(first.getByLabel('Title')).toHaveValue('RTX 3080 10GB like new')
    await expect(first.getByLabel('Price', { exact: true })).toHaveValue(`4${run % 90 + 10}.00`)
    await first.getByRole('button', { name: 'Add price to comparison list' }).click()
    await expect(first.getByRole('status')).toHaveText('Added to the list.')
    await first.getByRole('button', { name: 'Add price to comparison list' }).click()
    await expect(first.getByRole('status')).toContainText('already on the list')

    const second = await popup(context, id, await visit(context, '/b'))
    await second.getByRole('button', { name: 'Add price to comparison list' }).click()
    const opening = context.waitForEvent('page')
    await second.getByRole('button', { name: 'Compare 2 saved prices' }).click()
    const app = await opening
    await app.getByRole('button', { name: 'Read prices' }).click()
    await expect(app.getByRole('heading', { name: 'Check 2 rows' })).toBeVisible()
    await app.getByRole('button', { name: 'Save 2 prices' }).click()
    await expect(app.getByText(/Saved \d new price/)).toBeVisible()

    // Sending the same list again adds nothing.
    const reopening = context.waitForEvent('page')
    await second.getByRole('button', { name: 'Compare 2 saved prices' }).click()
    const again = await reopening
    await again.getByRole('button', { name: 'Read prices' }).click()
    await again.getByRole('button', { name: 'Save 2 prices' }).click()
    await expect(again.getByText('Saved 0 new prices. 2 were already saved.')).toBeVisible()

    const opened = context.waitForEvent('page')
    await first.getByRole('button', { name: 'Open in SecondLife' }).click()
    await expect((await opened).getByLabel('Listing title')).toHaveValue('RTX 3080 10GB like new')
  } finally {
    await context.close()
  }
})

test('explains missing or malformed information and survives broken page data', async () => {
  const { context, id } = await launch(true)
  try {
    const none = await popup(context, id, await visit(context, '/noprice'))
    await expect(none.getByLabel('Price', { exact: true })).toHaveValue('')
    await none.getByRole('button', { name: 'Add price to comparison list' }).click()
    await expect(none.getByRole('status')).toHaveText('Enter the price as a number first.')

    const broken = await popup(context, id, await visit(context, '/malformed'))
    await expect(broken.getByRole('status')).toContainText('Check the details')
    await broken.getByRole('button', { name: 'Add price to comparison list' }).click()
    await expect(broken.getByRole('status')).toHaveText('Add a title first.')
  } finally {
    await context.close()
  }
})

test('cannot read a page it was not given access to', async () => {
  const { context, id } = await launch(false)
  try {
    const page = await popup(context, id, await visit(context, '/a'))
    await expect(page.getByRole('status')).toContainText('This page cannot be read')
  } finally {
    await context.close()
  }
})
