import './styles.css'
import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { App } from './App.tsx'
import { startMotion } from './motion/index.ts'
import { resolveRoute } from './routes.ts'

const container = document.getElementById('root')
if (container) {
  const app = (
    <StrictMode>
      <App route={resolveRoute(window.location.pathname)} />
    </StrictMode>
  )
  // prerendered pages hydrate; the dev server serves <!--app--> in the root, which is not an element
  if (container.firstElementChild) hydrateRoot(container, app)
  else createRoot(container).render(app)
}

startMotion()
