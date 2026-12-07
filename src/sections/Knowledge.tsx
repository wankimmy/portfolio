import { ChapterLabel } from '../components/ChapterLabel.tsx'
import { LineIcon, Logo, Monogram } from '../components/Logo.tsx'
import { Potion, type PotionShape } from '../components/Potion.tsx'
import { Stage } from '../components/Stage.tsx'
import { sticker, type StickerTilt } from '../components/Sticker.tsx'
import type { MouseEvent } from 'react'
import { SKILL_ONLY } from '../content/skills.ts'
import { TOPIC_MARK, type TopicMark as Mark } from '../content/topicMarks.ts'
import { KnowledgeGraph } from '../graph/KnowledgeGraph.tsx'
import { CATEGORY_COLOR } from '../graph/palette.ts'
import { focusReturn, useGraph } from '../graph/state.ts'
import { nodesByCategory } from '../knowledge/graph.ts'
import { shakePotion } from '../store/potions.ts'

/** The six potions, in the order of the groups: three bottle shapes, no two alike side by side or one above the other. */
const POTIONS: readonly PotionShape[] = ['round', 'cone', 'square', 'square', 'round', 'cone']
const LABEL_TILTS: readonly StickerTilt[] = ['l2', 'r2', 'l2', 'r2', 'l2', 'r2']

/**
 * With JavaScript, a list item drives the same selection as the graph (camera and panel) instead of leaving
 * the page; modifier clicks still open the node page. Without JavaScript it is a plain link to that page.
 */
function openFromList(e: MouseEvent<HTMLAnchorElement>, id: string): void {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
  e.preventDefault()
  focusReturn.el = e.currentTarget
  useGraph.getState().select(id)
  // phones: KnowledgeGraph already brings the stage top under the header, above the bottom sheet
  if (!window.matchMedia('(min-width: 64rem)').matches) return
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  document.querySelector('[data-graph-stage]')?.scrollIntoView({ block: 'center', behavior: reduce ? 'instant' : 'smooth' })
}

/**
 * The mark on a tile (src/content/topicMarks.ts): a brand in its own colour, a concept as a line icon and one of
 * Safwan's own products as a monogram, both in the colour of the tile's group. Decoration: the tile's name is its
 * text. The colours are SVG attributes, never style attributes (CSP).
 */
function TopicMark({ mark, color }: { mark: Mark | undefined; color: string }) {
  if (!mark) return null
  return (
    <span className="topic-mark" data-topic-mark={mark.kind}>
      {mark.kind === 'brand' ? <Logo id={mark.logo} brand /> : mark.kind === 'icon' ? <LineIcon id={mark.icon} color={color} /> : <Monogram text={mark.text} color={color} />}
    </span>
  )
}

/**
 * Knowledge Universe: the interactive graph (src/graph/) and, below it, the topics as tiles under their six
 * categories. The tiles are the keyboard and no-WebGL path: every one selects the same node as the graph, and
 * without JS it links to the node's own page.
 *
 * The tiles are the skills list too (owner, 2026-12-07: the separate Skills section is gone). A skill that is a
 * topic is that topic's tile; the six that have no topic page (src/content/skills.ts, SKILL_ONLY) are tiles of
 * the same look that are not links: a span, nothing to click or to focus. The list keeps both anchors: #skills,
 * and #tech, the id the Skills section had (old links land here).
 *
 * Each group has a potion (src/components/Potion.tsx) and its name as the potion's label. With motion on, the
 * tiles of a group fly out of its potion when it first comes into view (src/motion/potions.ts). They are always
 * here, in their places, in the server HTML: the motion only moves them. The potion is a button ("Shake the
 * Frontend potion"): a click or Enter plays its pop, with its sound, again (src/store/potions.ts).
 */
export function Knowledge() {
  const groups = nodesByCategory()
  return (
    <section id="star-map" aria-labelledby="star-map-title" className="relative pt-28 pb-20 lg:py-32">
      <div className="wrap">
        <div className="relative grid gap-8 lg:grid-cols-12">
          <header className="max-w-3xl lg:col-span-9">
            <div data-reveal>
              <ChapterLabel section="star-map" />
            </div>
            <h2 id="star-map-title" className="mt-5 text-h2" data-reveal>
              Explore My Knowledge Universe
            </h2>
            <p className="mt-5 text-lead text-soft" data-reveal>
              Everything I&apos;ve learned, built and explored, interconnected.
            </p>
          </header>
          <Stage
            section="star-map"
            side="corner"
            className="absolute -top-[5.75rem] right-0 h-[4.5rem] w-28 lg:relative lg:inset-auto lg:col-span-3 lg:h-40 lg:w-auto"
          />
        </div>
      </div>

      {/* outside the text column: the graph runs from edge to edge of the window */}
      <KnowledgeGraph />

      <div className="wrap">
        <div id="skills" className="mt-16">
          {/* the id the Skills section had: old links to it land on the list that holds the skills now */}
          <span id="tech" className="block" />
          <div className="grid gap-x-8 gap-y-12 md:grid-cols-2 lg:grid-cols-3">
            {groups.map(({ category, nodes }, i) => (
              <section key={category.id} id={`group-${category.id}`} aria-labelledby={`group-${category.id}-title`} data-reveal data-potion-group>
                <div className="potion-head">
                  {/* its liquid is the category's colour in the graph (an SVG attribute: the CSP allows no style attributes) */}
                  <button
                    type="button"
                    className="potion-btn"
                    data-potion-shake
                    aria-label={`Shake the ${category.label} potion`}
                    onClick={(e) => {
                      shakePotion(e.currentTarget)
                    }}
                  >
                    <Potion shape={POTIONS[i % POTIONS.length] ?? 'round'} color={CATEGORY_COLOR[category.id]} />
                  </button>
                  <div className="min-w-0 pb-1">
                    <h3 id={`group-${category.id}-title`} className={sticker({ tilt: LABEL_TILTS[i % LABEL_TILTS.length], className: 'potion-label' })}>
                      {category.label}
                    </h3>
                    <p className="mt-2.5 text-sm text-soft">{category.description}</p>
                  </div>
                </div>
                <ul className="topic-list mt-5 flex flex-wrap gap-x-2.5 gap-y-3">
                  {nodes.map((node) => (
                    <li key={node.id}>
                      <a
                        className={sticker({ className: 'topic-tile' })}
                        href={node.contentPath}
                        data-graph-node={node.id}
                        onClick={(e) => {
                          openFromList(e, node.id)
                        }}
                      >
                        <TopicMark mark={TOPIC_MARK[node.id]} color={CATEGORY_COLOR[node.category]} />
                        {node.label}
                      </a>
                    </li>
                  ))}
                  {SKILL_ONLY.filter((skill) => skill.category === category.id).map((skill) => (
                    <li key={skill.item}>
                      <span className={sticker({ className: 'topic-tile' })} data-skill={skill.item}>
                        <TopicMark mark={skill.mark} color={CATEGORY_COLOR[category.id]} />
                        {skill.item}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
