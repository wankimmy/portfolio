/** SSR entry used only at build time by scripts/prerender.ts. */
import { StrictMode } from 'react'
import { renderToString } from 'react-dom/server'
import { App } from './App.tsx'
import { prerenderRoutes, type Route } from './routes.ts'
import { headFor, sitemapXml } from './seo/head.ts'

export function render(route: Route): string {
  return renderToString(
    <StrictMode>
      <App route={route} />
    </StrictMode>,
  )
}

export { headFor, prerenderRoutes, sitemapXml }
