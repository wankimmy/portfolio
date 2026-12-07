/**
 * Keyboard and screen-reader behaviour of the two overlays: the chat dialog and the mobile menu.
 * Runs against the built pages (`vite preview` or the nginx image).
 */
import { disableWebGL, test } from './helpers.ts'
import { expect } from '@playwright/test'

/** A streaming NDJSON reply that stays open, so the test can press keys mid-stream. */
async function mockStream(page: import('@playwright/test').Page, tokens: string[]): Promise<() => void> {
  let release = (): void => undefined
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/api/ollama/chat', async (route) => {
    const body = tokens.map((t) => `${JSON.stringify({ message: { content: t }, done: false })}\n`).join('')
    await held
    await route.fulfill({ status: 200, headers: { 'content-type': 'application/x-ndjson' }, body: `${body}${JSON.stringify({ done: true })}\n` })
  })
  return release
}

test.describe('chat dialog', () => {
  test('is modal: Tab cycles inside, Escape closes mid-stream and returns focus to the launcher', async ({ page }) => {
    await page.goto('/')
    const launcher = page.getByRole('button', { name: /Chat with Safwan/ })
    await launcher.click()
    const dialog = page.getByRole('dialog', { name: 'AI assistant chat' })
    await expect(dialog).toBeVisible()
    await expect(dialog).toHaveAttribute('aria-modal', 'true')
    await expect(page.locator('#chat-input')).toBeFocused()

    // a stream that does not finish: the textarea must stay focusable (readOnly, not disabled)
    const release = await mockStream(page, ['Hello ', 'there, ', 'this is still streaming '])
    await page.locator('#chat-input').fill('Tell me about the stack')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('status')).toContainText(/Assistant is typing|Assistant is replying/)
    await expect(page.locator('#chat-input')).toHaveAttribute('readonly', '')
    await expect(page.locator('#chat-input')).not.toBeDisabled()
    await expect(page.locator('#chat-input')).toBeFocused()
    // aria-busy marks the list while the reply streams; the live region is the status line, not the list
    await expect(dialog.locator('[aria-busy="true"]')).toHaveCount(1)
    await expect(dialog.locator('[aria-live]')).toHaveCount(1)
    await expect(dialog.locator('[aria-live="polite"]')).toHaveAttribute('role', 'status')

    // Tab and Shift+Tab stay inside the dialog, mid-stream
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press('Tab')
      expect(await page.evaluate(() => Boolean(document.activeElement?.closest('#chat-panel')))).toBe(true)
    }
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press('Shift+Tab')
      expect(await page.evaluate(() => Boolean(document.activeElement?.closest('#chat-panel')))).toBe(true)
    }

    // Escape closes the open panel even while the reply is still streaming
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(launcher).toBeFocused()
    release()
  })

  test('Escape closes the dialog when focus is on the page behind it', async ({ page }) => {
    await page.goto('/')
    const launcher = page.getByRole('button', { name: /Chat with Safwan/ })
    await launcher.click()
    const dialog = page.getByRole('dialog', { name: 'AI assistant chat' })
    await expect(dialog).toBeVisible()
    await page.evaluate(() => {
      ;(document.activeElement as HTMLElement | null)?.blur()
    })
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(launcher).toBeFocused()
  })
})

// Owner, 2026-12-07: the phone menu is gone. This replaces 'the brand link closes the menu, releases the page and
// lands at the top'.
test.describe('phone header', () => {
  test('the seal lands at the top from deep in the page; nothing on the page is inert and there is no menu', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')
    await page.evaluate(() => window.scrollTo(0, 2000))
    await expect(page.getByRole('button', { name: 'Menu' })).toHaveCount(0)
    await expect(page.locator('#mobile-menu')).toHaveCount(0)

    await page.getByRole('link', { name: 'SH, Safwan Hakim, back to top', exact: true }).click()
    expect(await page.locator('html').evaluate((el) => el.classList.contains('menu-open'))).toBe(false)
    expect(await page.locator('main').evaluate((el: HTMLElement) => el.inert)).toBe(false)
    await expect.poll(async () => page.evaluate(() => Math.round(window.scrollY))).toBeLessThan(200)
  })
})

test.describe('no dead controls', () => {
  test('"Replay the magic" is not offered when the 3D layer cannot run (no WebGL): invisible, disabled, out of the tab order', async ({ page }) => {
    // with the 3D layer up it appears and works: e2e/magic.spec.ts
    await disableWebGL(page)
    await page.goto('/')
    await page.waitForTimeout(3000)
    await expect(page.getByRole('button', { name: 'Replay the magic' })).toHaveCount(0)
    // its space is kept (no late layout shift), but nothing can reach it
    const hidden = page.locator('#contact button', { hasText: 'Replay the magic' })
    await expect(hidden).toBeHidden()
    await expect(hidden).toBeDisabled()
  })
})
