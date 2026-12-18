import { expect, test } from '@playwright/test'

// Keyboard-only checks that automated axe scans cannot make.
test('combobox works from the keyboard', async ({ page }) => {
  await page.goto('/compare')
  const box = page.getByRole('combobox').first()
  await box.focus()
  await expect(box).toHaveAttribute('aria-expanded', 'true')
  await page.keyboard.type('geforce rtx3080')
  const options = page.getByRole('option')
  await expect(options.first()).toBeVisible()
  await expect(options.first()).toContainText(/GeForce RTX 3080/)
  await page.keyboard.press('ArrowDown')
  await expect(box).toHaveAttribute('aria-activedescendant', /.+/)
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/ids=/)
  await expect(box).toHaveAttribute('aria-expanded', 'false')
  // a typo still finds the product
  await box.focus()
  await page.keyboard.type('rtx 3o80')
  await expect(page.getByRole('option').first()).toBeVisible({ timeout: 8000 })
  await page.keyboard.press('Escape')
  await expect(box).toHaveAttribute('aria-expanded', 'false')
  // nothing matches
  await box.focus()
  await page.keyboard.type('zzzzqqq')
  await expect(page.getByText(/No product matches/)).toBeVisible()
})

test('mobile menu is a dialog that traps and restores focus', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  const trigger = page.getByRole('button', { name: 'Menu' })
  await trigger.focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('link', { name: 'Compare', exact: true })).toBeVisible()
  for (let i = 0; i < 20; i++) await page.keyboard.press('Tab')
  expect(await page.evaluate(() => !!document.activeElement?.closest('[role=dialog]'))).toBe(true)
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(trigger).toBeFocused()
})

test('delete dialog needs typed confirmation and restores focus', async ({ page }) => {
  await page.goto('/settings')
  const open = page.getByRole('button', { name: 'Delete all local data' })
  await open.focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'Delete all local data?' })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Delete', exact: true })).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(open).toBeFocused()
})

test('every interactive element on the landing page shows a focus indicator and is at least 24px', async ({ page }) => {
  await page.goto('/')
  const problems: string[] = []
  for (let i = 0; i < 14; i++) {
    await page.keyboard.press('Tab')
    const info = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement
      const cs = getComputedStyle(el)
      const r = el.getBoundingClientRect()
      const host = el.closest('form') ? getComputedStyle(el.closest('form') as HTMLElement) : cs
      const ring = host.boxShadow !== 'none' && el.tagName === 'TEXTAREA' || cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0 || cs.boxShadow !== 'none'
      return { name: (el.getAttribute('aria-label') ?? el.textContent ?? el.tagName).trim().slice(0, 30), ring, w: r.width, h: r.height, tag: el.tagName }
    })
    if (!info.ring) problems.push(`no focus ring: ${info.name}`)
    if (info.tag !== 'BODY' && (info.w < 24 || info.h < 24)) problems.push(`small target: ${info.name} ${info.w}x${info.h}`)
  }
  expect(problems).toEqual([])
})
