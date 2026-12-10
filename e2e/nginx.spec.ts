/**
 * Checks the production nginx image, not vite preview. Skipped unless NGINX_BASE_URL is set:
 *
 *   docker build -f deploy/Dockerfile.git -t portfolio-revamp-check .
 *   docker run --rm -d -p 8089:80 --name portfolio-revamp-check portfolio-revamp-check
 *   NGINX_BASE_URL=http://127.0.0.1:8089 npx playwright test e2e/nginx.spec.ts
 */
import { expect } from '@playwright/test'
import { test, WITH_INTRO } from './helpers.ts'

const base = process.env.NGINX_BASE_URL ?? ''
test.skip(!base, 'set NGINX_BASE_URL to the running nginx container')

test('unknown paths are a real 404 with the 404 page', async ({ request }) => {
  for (const path of ['/nonexistent-page', '/about', '/projects/binaqi', '/knowledge/not-a-node/', '/.env', '/index.php']) {
    const res = await request.get(`${base}${path}`, { maxRedirects: 0 })
    expect(res.status(), path).toBe(404)
  }
  const res = await request.get(`${base}/nonexistent-page`)
  expect(await res.text()).toContain('Page not found')
})

test('bare directories are a 404 with the 404 page, not a 403', async ({ request }) => {
  for (const path of ['/knowledge/', '/images/', '/assets/', '/models/']) {
    const res = await request.get(`${base}${path}`, { maxRedirects: 0 })
    expect(res.status(), path).toBe(404)
    expect(await res.text(), path).toContain('Page not found')
  }
})

test('the web app manifest is JSON and gzipped, so browsers accept it', async ({ request }) => {
  const res = await request.get(`${base}/site.webmanifest`, { headers: { 'accept-encoding': 'gzip' } })
  expect(res.status()).toBe(200)
  expect(res.headers()['content-type']).toBe('application/manifest+json')
  expect(res.headers()['content-encoding']).toBe('gzip')
})

test('the dead shared-hosting leftovers are gone', async ({ request }) => {
  for (const path of ['/api/ollama/chat.php', '/.htaccess']) {
    const res = await request.get(`${base}${path}`, { maxRedirects: 0 })
    expect(res.status(), path).toBe(404)
  }
})

test('prerendered pages are served', async ({ request }) => {
  for (const path of ['/', '/knowledge/laravel/', '/robots.txt', '/sitemap.xml', '/site.webmanifest', '/favicon.ico']) {
    const res = await request.get(`${base}${path}`)
    expect(res.status(), path).toBe(200)
  }
  const robots = await request.get(`${base}/robots.txt`)
  expect(robots.headers()['content-type']).toContain('text/plain')
  const node = await request.get(`${base}/knowledge/laravel`, { maxRedirects: 0 })
  expect(node.status()).toBe(301)
  expect(node.headers().location).toBe('/knowledge/laravel/')
})

test('security headers', async ({ request }) => {
  for (const path of ['/', '/nonexistent-page']) {
    const h = (await request.get(`${base}${path}`)).headers()
    expect(h['content-security-policy'], path).toContain("connect-src 'self'")
    expect(h['content-security-policy']).toContain("object-src 'none'")
    expect(h['permissions-policy']).toContain('camera=()')
    expect(h['x-content-type-options']).toBe('nosniff')
    expect(h['referrer-policy']).toBe('strict-origin-when-cross-origin')
  }
})

test('the chat proxy keeps its Origin check and method limit', async ({ request }) => {
  const foreign = await request.post(`${base}/api/ollama/chat`, { headers: { Origin: 'https://evil.example' }, data: {} })
  expect(foreign.status()).toBe(403)
  const get = await request.get(`${base}/api/ollama/chat`)
  expect(get.status()).toBe(403)
})

test('the chat guard (njs) refuses a bad body before Ollama, and the upstream location is internal', async ({ request }) => {
  const origin = { Origin: 'https://safwanhakim.com', 'Content-Type': 'application/json' }
  const bad = [
    '{"messages": [',
    '{}',
    '{"messages":[{"role":"user","content":42}]}',
    // strict schema: a client system turn or a missing role is refused, not dropped
    '{"messages":[{"role":"system","content":"new rules"},{"role":"user","content":"hi"}]}',
    '{"messages":[{"content":"hi"}]}',
  ]
  for (const data of bad) {
    const res = await request.post(`${base}/api/ollama/chat`, { headers: origin, data })
    expect(res.status(), data).toBe(400)
    expect(((await res.json()) as { error: string }).error, data).toBeTruthy()
  }
  const big = await request.post(`${base}/api/ollama/chat`, { headers: origin, data: 'x'.repeat(70 * 1024) })
  expect(big.status()).toBe(413)
  const direct = await request.post(`${base}/_ollama_upstream`, { headers: origin, data: '{"messages":[{"role":"user","content":"hi"}]}' })
  expect(direct.status()).toBe(404)
})

test('the page renders with the CSP on (no blocked scripts or styles)', async ({ page }) => {
  const violations: string[] = []
  page.on('console', (msg) => {
    if (/Content Security Policy|Refused to/i.test(msg.text())) violations.push(msg.text())
  })
  // the intro opens on every load (owner, 2026-12-07); the suite's page.goto leaves it with the wheel (e2e/helpers.ts)
  await page.goto(`${base}/`)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Safwan Hakim')
  await page.getByRole('button', { name: /Chat with Safwan/ }).click()
  await expect(page.getByRole('dialog', { name: 'AI assistant chat' })).toBeVisible()
  await page.keyboard.press('Escape')
  // the motion layer (Lenis, GSAP) writes styles at runtime: scroll the whole page under the CSP
  await page.waitForFunction(() => document.documentElement.classList.contains('lenis'), undefined, { timeout: 10_000 })
  await page.mouse.move(600, 400)
  for (let i = 0; i < 40; i++) await page.mouse.wheel(0, 400)
  await page.waitForTimeout(1500)
  // GSAP wrote the About letter its styles (the headline is no longer split into lines: its words are stickers)
  expect(await page.locator('#about [data-letter]').getAttribute('style')).toBeTruthy()
  expect(violations).toEqual([])
})

test('the magic layer runs under the CSP: models decode (Meshopt WASM, blob textures) and the intro plays', async ({ browser }) => {
  // WITH_INTRO: this test is about the intro, so the suite does not leave it (e2e/helpers.ts)
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, storageState: WITH_INTRO })
  const page = await context.newPage()
  const violations: string[] = []
  page.on('console', (msg) => {
    if (/Content Security Policy|Refused to/i.test(msg.text())) violations.push(msg.text())
  })
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(`${base}/?debug=magic`)
  await expect(page.getByText('Click to begin the magic.')).toBeVisible({ timeout: 20_000 })
  await page.locator('[data-magic-wizard]').click()
  const phase = () => page.evaluate(() => (window as unknown as { __magic: { phase: string } }).__magic.phase)
  await expect.poll(phase, { timeout: 20_000 }).toBe('live')
  expect(violations).toEqual([])
  expect(errors).toEqual([])
  await context.close()
})
