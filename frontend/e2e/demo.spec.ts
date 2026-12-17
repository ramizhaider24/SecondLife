import { test } from '@playwright/test'

test.use({ video: { mode: 'on', size: { width: 1280, height: 720 } }, viewport: { width: 1280, height: 720 } })

// Records the walkthrough used by the showcase. Every frame is the real application on demo data.
test('demo walkthrough', async ({ page }, info) => {
  await page.addInitScript(() => localStorage.setItem('dataset', 'DEMO'))
  const pause = () => page.waitForTimeout(1500)
  await page.goto('/')
  await pause()
  await page.getByRole('link', { name: 'Analyze a listing' }).click()
  await page.getByLabel('Listing title').pressSequentially('ASUS TUF RTX 3080 10GB', { delay: 40 })
  await page.getByLabel('Listing description').pressSequentially('Like new, 6 months warranty. Asking $420.', { delay: 20 })
  await page.getByRole('button', { name: 'Continue' }).click()
  await pause()
  await page.getByRole('button', { name: 'Confirm product' }).click()
  await pause()
  await page.getByRole('button', { name: /Get analysis/ }).click()
  await page.getByText('Score breakdown').waitFor({ timeout: 60_000 })
  await pause()
  for (let i = 0; i < 4; i++) {
    await page.mouse.wheel(0, 500)
    await pause()
  }
  await page.getByRole('link', { name: 'Start inspection' }).click()
  await page.locator('label', { hasText: 'Fails' }).first().click()
  await pause()
  const video = page.video()
  await page.close()
  await video?.saveAs(`../docs/demo.webm`)
  await info.attach('walkthrough', { path: '../docs/demo.webm', contentType: 'video/webm' })
})
