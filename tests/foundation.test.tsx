/**
 * Foundation review fixes that can be proven without a browser: the prerender template replacement, the
 * "Replay the magic" gate in the UI store and the removal of the self-rated numbers.
 */
import { describe, expect, it } from 'vitest'
import { renderTemplate } from '../scripts/prerender.ts'
import * as profileModule from '../src/content/profile.ts'
import { REPLAY_EVENT, useUi } from '../src/store/ui.ts'

const TEMPLATE =
  '<!doctype html><html><head><!--head:start--><title>t</title><!--head:end--></head><body><div id="root"><!--app--></div></body></html>'

describe('prerender template', () => {
  it('keeps $& and $1 in the head and the body verbatim', () => {
    const html = renderTemplate(TEMPLATE, '<meta name="description" content="Costs $& and $1 per month">', '<main>Costs $& and $1 per month</main>')
    expect(html).toContain('content="Costs $& and $1 per month"')
    expect(html).toContain('<main>Costs $& and $1 per month</main>')
    // both markers are replaced, and no part of a marker leaked into the page
    expect(html).not.toContain('head:start')
    expect(html).not.toContain('<!--app-->')
    expect(html).not.toContain('<title>t</title>')
  })

  it('keeps a literal $` and $\' alone too', () => {
    const html = renderTemplate(TEMPLATE, '<title>A $` and $\' B</title>', '<main>$`$</main>')
    expect(html).toContain('<title>A $` and $\' B</title>')
    expect(html).toContain('<main>$`$</main>')
  })
})

describe('Replay the magic', () => {
  it('is off by default, so the Contact button stays invisible and disabled (e2e checks the built page)', () => {
    expect(useUi.getInitialState().magicReady).toBe(false)
    useUi.setState({ magicReady: false })
    expect(useUi.getState().magicReady).toBe(false)
  })

  it('can be switched on by the 3D phase, and keeps the event name it listens for', () => {
    useUi.getState().setMagicReady(true)
    expect(useUi.getState().magicReady).toBe(true)
    useUi.getState().setMagicReady(false)
    expect(REPLAY_EVENT).toBe('magic:replay')
  })
})

describe('self-rated numbers', () => {
  it('are gone from the profile module, so they cannot reach the bundle', () => {
    expect(Object.keys(profileModule)).not.toContain('selfAssessment')
  })
})
