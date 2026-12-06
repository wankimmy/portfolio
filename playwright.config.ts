import { defineConfig } from '@playwright/test'

/**
 * End-to-end checks against the production build (`vite preview` serves dist/).
 * Runs in the installed Microsoft Edge (`channel: 'msedge'`): no bundled browser download.
 *
 *   npm run build && npm run e2e
 *   NGINX_BASE_URL=http://127.0.0.1:8089 npx playwright test e2e/nginx.spec.ts   (against the Docker image)
 *   SHOTS=1 npx playwright test e2e/screenshots.spec.ts                            (docs/revamp/reports/foundation-shots)
 */
const PORT = 4173
/** Point at an already running server (another preview, or the nginx container) instead of starting one. */
const external = process.env.PREVIEW_URL
const baseURL = external ?? `http://127.0.0.1:${String(PORT)}`

/**
 * Every spec runs as a returning visitor (the first-visit intro already seen), so the white intro layer never
 * sits over the page they test. e2e/magic.spec.ts clears this to test the first visit.
 */
export const RETURNING_VISITOR = {
  cookies: [],
  origins: [{ origin: new URL(baseURL).origin, localStorage: [{ name: 'magic:intro-seen', value: '1' }] }],
}

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: [['list']],
  outputDir: 'test-results',
  use: {
    baseURL,
    storageState: RETURNING_VISITOR,
    channel: 'msedge',
    headless: true,
    trace: 'retain-on-failure',
  },
  webServer: external
    ? undefined
    : {
        command: `npx vite preview --port ${String(PORT)} --strictPort --host 127.0.0.1`,
        url: `http://127.0.0.1:${String(PORT)}/`,
        reuseExistingServer: !process.env.CI,
        timeout: 60_000,
      },
})
