import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { experience } from '../src/content/experience.ts'
import { projects } from '../src/content/projects.ts'
import { sections } from '../src/content/sections.ts'
import { graph } from '../src/knowledge/graph.ts'

const WIDTHS = [320, 375, 390, 768, 1024, 1440, 1920]
const decode = (s: string): string => s.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&')

test.describe('server HTML (no JavaScript)', () => {
  test('already contains the name, every section heading and every job', async ({ request }) => {
    const res = await request.get('/')
    expect(res.status()).toBe(200)
    const html = decode(await res.text())
    expect(html).toMatch(/<h1[^>]*>[\s\S]*Safwan Hakim[\s\S]*<\/h1>/)
    for (const s of sections) expect(html, `section #${s.id}`).toMatch(new RegExp(`id="${s.id}"`))
    const headings = [...html.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)].map((m) => m[1]?.replace(/<[^>]+>/g, '').trim())
    expect(headings.length).toBeGreaterThanOrEqual(sections.length - 1)
    for (const h of headings) expect(h?.length).toBeGreaterThan(3)
    for (const job of experience) {
      expect(html).toContain(job.title)
      for (const duty of job.duties) expect(html).toContain(duty)
    }
    expect(html).toContain('<link rel="canonical" href="https://safwanhakim.com/"')
    expect(html).toContain('"@type":"Person"')
  })

  test('the page reads without JavaScript', async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false })
    const page = await context.newPage()
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Safwan Hakim')
    await expect(page.getByRole('heading', { name: 'Where I have worked.' })).toBeVisible()
    await context.close()
  })
})

test.describe('layout', () => {
  for (const width of WIDTHS) {
    test(`no horizontal overflow at ${String(width)}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      await page.goto('/')
      const overflow = await page.evaluate(() => {
        const doc = document.documentElement
        const wide = [...document.querySelectorAll<HTMLElement>('body *')]
          .filter((el) => el.getBoundingClientRect().right > doc.clientWidth + 1 && getComputedStyle(el).position !== 'fixed')
          .filter((el) => !el.closest('.sr-only, [hidden]'))
          .slice(0, 5)
          .map((el) => `${el.tagName.toLowerCase()}.${el.className.toString().slice(0, 60)}`)
        return { scroll: doc.scrollWidth, client: doc.clientWidth, wide }
      })
      expect(overflow.scroll, overflow.wide.join('\n')).toBeLessThanOrEqual(overflow.client)
    })
  }
})

test.describe('navigation', () => {
  test('desktop nav links scroll to their sections', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/')
    const nav = page.getByRole('navigation', { name: 'Sections', exact: true })
    for (const s of sections.filter((x) => x.inBar)) {
      await nav.getByRole('link', { name: s.short ?? s.label, exact: true }).click()
      await expect(page).toHaveURL(new RegExp(`#${s.id}$`))
      await expect
        .poll(async () => page.locator(`#${s.id}`).evaluate((el) => Math.round(el.getBoundingClientRect().top)), {
          message: `#${s.id} scrolled under the header`,
        })
        .toBeLessThan(200)
    }
  })

  test('mobile menu opens and closes with the keyboard and Escape', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')
    const toggle = page.getByRole('button', { name: 'Menu' })
    const menu = page.locator('#mobile-menu')
    await expect(menu).toBeHidden()
    await toggle.focus()
    await page.keyboard.press('Enter')
    await expect(menu).toBeVisible()
    await expect(page.getByRole('button', { name: 'Close' })).toHaveAttribute('aria-expanded', 'true')
    // focus moves into the menu, and the page behind it cannot take focus
    await expect(menu.getByRole('link').first()).toBeFocused()
    expect(await page.locator('main').evaluate((el: HTMLElement) => el.inert)).toBe(true)
    await page.keyboard.press('Escape')
    await expect(menu).toBeHidden()
    await expect(page.getByRole('button', { name: 'Menu' })).toBeFocused()
    expect(await page.locator('main').evaluate((el: HTMLElement) => el.inert)).toBe(false)

    // a menu link closes the menu and lands on its section
    await page.keyboard.press('Enter')
    await menu.getByRole('link', { name: 'Projects' }).click()
    await expect(menu).toBeHidden()
    await expect(page).toHaveURL(/#projects$/)
  })

  test('skip link moves focus to the main content', async ({ page }) => {
    await page.goto('/')
    await page.keyboard.press('Tab')
    const skip = page.getByRole('link', { name: 'Skip to content' })
    await expect(skip).toBeFocused()
    await expect(skip).toBeVisible()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/#main$/)
    await page.keyboard.press('Tab')
    const inMain = await page.evaluate(() => Boolean(document.activeElement?.closest('main')))
    expect(inMain).toBe(true)
  })
})

test.describe('links', () => {
  // docs/revamp/audit/links-and-contact.md is the source of truth for every outbound link
  const doc = readFileSync('docs/revamp/audit/links-and-contact.md', 'utf8')
  const documented = new Set([
    ...[...doc.matchAll(/`(https?:\/\/[^`\s]+|\/assets\/[^`\s]+)`/g)].map((m) => m[1]),
    // the audit lists the address in backticks with "(mailto:)" beside it
    ...[...doc.matchAll(/`([\w.+-]+@[\w-]+\.[\w.]+)` \(`mailto:`\)/g)].map((m) => `mailto:${m[1] ?? ''}`),
  ])
  const wa = 'https://wa.me/60177786836?text='
  const waMessages = [
    'Hi Safwan, I have a project in mind!',
    ...['Starter Website', 'Business Web App', 'Custom System / MVP'].map(
      (p) => `Hi Safwan, I'm interested in the ${p} package from your portfolio.`,
    ),
    "Hi Safwan, I'm interested in the Care Plan from your portfolio.",
  ]

  test('every contact, project and credential href matches the audit', async ({ page }) => {
    await page.goto('/')
    const hrefs = await page.locator('a[href]').evaluateAll((els) => els.map((a) => a.getAttribute('href') ?? ''))
    const outbound = [...new Set(hrefs.filter((h) => !h.startsWith('#') && !h.startsWith('/knowledge/') && h !== '/'))]
    for (const href of outbound) {
      if (href.startsWith(wa)) {
        expect(waMessages, href).toContain(decodeURIComponent(href.slice(wa.length)))
        continue
      }
      expect(documented.has(href), `undocumented link ${href}`).toBe(true)
    }
    for (const p of projects) expect(outbound).toContain(p.href)
    for (const c of ['https://wa.me/60177786836', 'mailto:putrafyp@gmail.com', 'https://www.linkedin.com/in/safwan-hakim/', 'https://github.com/wankimmy'])
      expect(outbound).toContain(c)
    // every external link opens safely in a new tab
    const unsafe = await page
      .locator('a[target="_blank"]')
      .evaluateAll((els) => els.filter((a) => !/noopener/.test(a.getAttribute('rel') ?? '')).length)
    expect(unsafe).toBe(0)
  })
})

test.describe('knowledge pages', () => {
  test('a node page renders, lists its connections and links back', async ({ page }) => {
    const node = graph.nodes.find((n) => n.id === 'laravel')
    expect(node).toBeDefined()
    const res = await page.goto('/knowledge/laravel/')
    expect(res?.status()).toBe(200)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(node?.label ?? '')
    await expect(page).toHaveTitle(new RegExp(node?.label ?? ''))
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://safwanhakim.com/knowledge/laravel/')
    await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toBeVisible()
    await page.getByRole('link', { name: /PHP/ }).first().click()
    await expect(page).toHaveURL(/\/knowledge\/php\/$/)
    await page.getByRole('link', { name: /See it in the Knowledge Universe/ }).click()
    await expect(page).toHaveURL(/\/\?node=php#star-map$/)
    await expect(page.locator('#star-map')).toBeVisible()
    // the home graph opens focused on that node
    await expect(page.getByRole('complementary', { name: 'PHP' })).toBeVisible()
  })

  test('home lists every node by category', async ({ page }) => {
    await page.goto('/')
    const links = await page.locator('#star-map a[href^="/knowledge/"]').evaluateAll((els) => els.map((a) => a.getAttribute('href')))
    expect(new Set(links).size).toBe(graph.nodes.length)
  })

  test('sitemap and robots are real files', async ({ request }) => {
    const robots = await request.get('/robots.txt')
    expect(await robots.text()).toContain('Sitemap: https://safwanhakim.com/sitemap.xml')
    const sitemap = await (await request.get('/sitemap.xml')).text()
    expect(sitemap.match(/<loc>/g)).toHaveLength(graph.nodes.length + 1)
  })
})
