/** Graph search (combobox pattern). Fuse.js loads on first use, in its own chunk. */
import { useEffect, useId, useRef, useState } from 'react'
import { Icon } from '../components/Icon.tsx'
import { categoryLabel, graph } from '../knowledge/graph.ts'
import type { KnowledgeNode } from '../knowledge/schema.ts'
import { CATEGORY_COLOR } from './palette.ts'
import type { GraphSearch } from './search.ts'

let searchPromise: Promise<GraphSearch> | null = null
const loadSearch = (): Promise<GraphSearch> =>
  (searchPromise ??= import('./search.ts').then(({ createSearch }) => createSearch(graph.nodes)))

export function SearchBox({ onChoose }: { onChoose: (id: string, from: HTMLElement) => void }) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<KnowledgeNode[]>([])
  const [active, setActive] = useState(0)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    let live = true
    if (query.trim().length < 2) return
    void loadSearch().then((s) => {
      if (!live) return
      setResults(s.search(query))
      setActive(0)
    })
    return () => {
      live = false
    }
  }, [query])

  const choose = (node: KnowledgeNode | undefined): void => {
    if (!node || !input.current) return
    setOpen(false)
    setQuery(node.label)
    onChoose(node.id, input.current)
  }

  const listId = `${id}-results`
  const expanded = open && query.trim().length >= 2
  const shown = query.trim().length >= 2 ? results : []
  return (
    <div className="relative min-w-0 flex-1 lg:max-w-72">
      <label htmlFor={`${id}-input`} className="sr-only">
        Search topics
      </label>
      <Icon name="search" className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate" />
      <input
        ref={input}
        id={`${id}-input`}
        type="search"
        role="combobox"
        aria-expanded={expanded}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={expanded && shown[active] ? `${id}-opt-${shown[active].id}` : undefined}
        autoComplete="off"
        placeholder="Search topics"
        className="h-11 w-full rounded-full bg-white pr-4 pl-10 text-sm text-navy shadow-clay ring-1 ring-line placeholder:text-slate focus:ring-2 focus:ring-magic focus:outline-none"
        value={query}
        onFocus={() => {
          void loadSearch()
          setOpen(true)
        }}
        onBlur={() => {
          setTimeout(() => {
            setOpen(false)
          }, 120)
        }}
        onChange={(e) => {
          setQuery(e.target.value)
          setOpen(true)
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            setActive((a) => Math.min(a + 1, shown.length - 1))
          } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            setActive((a) => Math.max(a - 1, 0))
          } else if (e.key === 'Enter') {
            e.preventDefault()
            choose(shown[active])
          } else if (e.key === 'Escape' && expanded) {
            e.stopPropagation()
            setOpen(false)
          }
        }}
      />
      <ul
        id={listId}
        role="listbox"
        aria-label="Matching topics"
        className={`absolute top-12 left-0 z-10 max-h-72 w-[min(20rem,calc(100vw-2.5rem))] overflow-y-auto rounded-inner bg-white p-1 shadow-clay-lg ring-1 ring-line ${expanded ? '' : 'hidden'}`}
        data-lenis-prevent
      >
        {expanded && shown.length === 0 && <li className="px-3 py-2 text-sm text-slate">No matching topic</li>}
        {shown.map((node, i) => (
          <li
            key={node.id}
            id={`${id}-opt-${node.id}`}
            role="option"
            aria-selected={i === active}
            className={`flex min-h-11 cursor-pointer items-center gap-2.5 rounded-inner px-3 text-sm ${i === active ? 'bg-frost text-navy' : 'text-navy'}`}
            onPointerDown={(e) => {
              e.preventDefault()
              choose(node)
            }}
            onPointerEnter={() => {
              setActive(i)
            }}
          >
            <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ background: CATEGORY_COLOR[node.category] }} />
            <span className="min-w-0 truncate font-medium">{node.label}</span>
            <span className="ml-auto shrink-0 pl-2 text-xs whitespace-nowrap text-slate">{categoryLabel(node.category)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
