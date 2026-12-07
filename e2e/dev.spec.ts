/**
 * The dev server has no prerendered HTML: `index.html` ships `<div id="root"><!--app--></div>`, so entry-client
 * must client-render instead of hydrating an empty tree. Skipped unless DEV_URL is set:
 *
 *   npm run dev
 *   DEV_URL=http://127.0.0.1:5173 npx playwright test e2e/dev.spec.ts
 */
import { expect } from '@playwright/test'
import { test } from './helpers.ts'

const devUrl = process.env.DEV_URL ?? ''
test.skip(!devUrl, 'set DEV_URL to the running vite dev server')

test.use({ baseURL: devUrl })

test('vite dev renders without a hydration error', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => {
    errors.push(e.message)
  })
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Safwan Hakim')
  // the client mounted into the empty root (a comment node is not an element)
  await expect(page.locator('#root > *').first()).toBeAttached()
  await page.waitForTimeout(1500)
  expect(errors).toEqual([])
})
