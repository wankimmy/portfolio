import { ChatWidget } from './components/ChatWidget.tsx'
import { SiteHeader, SkipLink } from './components/SiteHeader.tsx'
import { getNode } from './knowledge/graph.ts'
import { HomePage } from './pages/HomePage.tsx'
import { KnowledgeNodePage } from './pages/KnowledgeNodePage.tsx'
import { NotFoundPage } from './pages/NotFoundPage.tsx'
import type { Route } from './routes.ts'
import { NightSky } from './sky/NightSky.tsx'
import { MagicHost } from './magic/MagicHost.tsx'
import { CanvasHost } from './three/CanvasHost.tsx'

export function App({ route }: { route: Route }) {
  const node = route.kind === 'knowledge' ? getNode(route.id) : undefined
  return (
    <>
      <SkipLink />
      {/* behind everything: faint dots in light, the star field in dark */}
      <NightSky />
      <SiteHeader base={route.kind === 'home' ? '' : '/'} />
      {route.kind === 'home' ? <HomePage /> : node ? <KnowledgeNodePage node={node} /> : <NotFoundPage />}
      <ChatWidget />
      {/* the one persistent WebGL canvas (src/three/README.md); only the home page has 3D content */}
      {route.kind === 'home' && <MagicHost />}
      {route.kind === 'home' && <CanvasHost />}
    </>
  )
}
