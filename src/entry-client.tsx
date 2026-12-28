import './styles.css'
import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { App } from './App.tsx'
import { opensWithIntro } from './magic/MagicHost.tsx'
import { startMotion } from './motion/index.ts'
import { resolveRoute } from './routes.ts'
import { startPointerFx } from './sky/startPointerFx.ts'

const route = resolveRoute(window.location.pathname)
// A load that opens with the intro starts at the top (owner, 2026-12-07: the intro shows on every fresh load and
// refresh), so for that load the browser must not put the last scroll position back: restoration is off while
// the page loads, and handed back when the load is over. Every other visit (Back and Forward, a hash link, a
// phone, reduced motion, Save-Data, no WebGL, the topic pages) is left to the browser entirely (round 7).
if (route.kind === 'home' && opensWithIntro()) {
  history.scrollRestoration = 'manual'
  window.scrollTo(0, 0)
  const release = (): void => {
    // (a task later: the browser's last look at restoring comes right after the load event)
    setTimeout(() => {
      history.scrollRestoration = 'auto'
    }, 0)
  }
  if (document.readyState === 'complete') release()
  else window.addEventListener('load', release, { once: true })
}

const container = document.getElementById('root')
if (container) {
  const app = (
    <StrictMode>
      <App route={route} />
    </StrictMode>
  )
  // prerendered pages hydrate; the dev server serves <!--app--> in the root, which is not an element
  if (container.firstElementChild) hydrateRoot(container, app)
  else createRoot(container).render(app)
}

startMotion()
startPointerFx()
