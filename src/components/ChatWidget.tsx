import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { WHATSAPP } from '../content/contact.ts'
import { streamChatReply, type ChatTurn } from '../lib/ollamaChat.ts'
import { useUi } from '../store/ui.ts'
import { Icon } from './Icon.tsx'

interface Message extends ChatTurn {
  id: string
}

const GREETING: Message = {
  id: 'greeting',
  role: 'assistant',
  content:
    "Hi, I'm Safwan AI. Ask me about Safwan's work, his services and pricing, or whether he can take on your project lah.",
}

/** Shown when the proxy or model fails. The WhatsApp link below the bubble is the real fallback action. */
const FALLBACK_REPLY = "Sorry, the assistant is unavailable right now. You can WhatsApp Safwan directly at wa.me/60177786836."

/** About Safwan and hiring him only: the bot gives no tech help (owner, 2026-12-10). */
const SUGGESTIONS = ['What does Safwan do?', 'How much for a website?', 'Is he open for new projects?']

/** Everything inside the dialog that can take focus, in DOM order, for the Tab cycle. */
const FOCUSABLE = 'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'

/** Ported from ChatWidget.vue (v6): same endpoint, streaming, history window and WhatsApp fallback. */
export function ChatWidget() {
  const open = useUi((s) => s.chatOpen)
  const setOpen = useUi((s) => s.setChatOpen)
  const [showHint, setShowHint] = useState(false)
  /** the visitor has scrolled past the hero: the hint is folded into the round button (owner, 2026-12-07) */
  const [pastHero, setPastHero] = useState(false)
  const [draft, setDraft] = useState('')
  const [messages, setMessages] = useState<Message[]>([GREETING])
  const [streaming, setStreaming] = useState(false)
  const [waiting, setWaiting] = useState(false)
  const [failed, setFailed] = useState(false)

  const inputRef = useRef<HTMLTextAreaElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const launcherRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const abortRef = useRef<AbortController | null>(null)
  const idRef = useRef(0)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setShowHint(true)
    }, 1800)
    return () => {
      window.clearTimeout(timer)
      abortRef.current?.abort()
    }
  }, [])

  // The hint belongs to the hero. Once the hero's bottom edge has gone above the middle of the window it folds into
  // the round button, and it is back when the visitor returns. Measured on the hero itself (not through an observer
  // with a percentage margin, which a short window can leave with no root at all), and never folded at the very
  // top of the page, whatever the window's height. A page with no hero (a topic page) keeps it.
  useEffect(() => {
    const hero = document.getElementById('home')
    if (!hero) return undefined
    const look = (): void => {
      setPastHero(window.scrollY > 4 && hero.getBoundingClientRect().bottom < window.innerHeight / 2)
    }
    look()
    window.addEventListener('scroll', look, { passive: true })
    window.addEventListener('resize', look, { passive: true })
    return () => {
      window.removeEventListener('scroll', look)
      window.removeEventListener('resize', look)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    inputRef.current?.focus()
    // Escape closes the dialog from anywhere, streaming or not, and hands focus back to the launcher.
    // Tab and Shift+Tab cycle inside the dialog: it is aria-modal, so the page behind must not take focus.
    const onKey = (event: globalThis.KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault()
        setOpen(false)
        launcherRef.current?.focus()
        return
      }
      if (event.key !== 'Tab') return
      const panel = panelRef.current
      if (!panel) return
      const focusable = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null)
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (!first || !last) return
      const active = document.activeElement
      if (event.shiftKey && (active === first || !panel.contains(active))) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && (active === last || !panel.contains(active))) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
    }
  }, [open, setOpen])

  useEffect(() => {
    const el = listRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages, waiting])

  const close = (): void => {
    setOpen(false)
    launcherRef.current?.focus()
  }

  const nextId = (prefix: string): string => {
    idRef.current += 1
    return `${prefix}-${String(idRef.current)}`
  }

  const send = async (text: string): Promise<void> => {
    const content = text.trim()
    if (!content || streaming) return
    const userMessage: Message = { id: nextId('u'), role: 'user', content }
    const history = [...messages, userMessage].filter((m) => m.id !== GREETING.id).map(({ role, content: c }) => ({ role, content: c }))
    setMessages((list) => [...list, userMessage])
    setDraft('')
    setStreaming(true)
    setWaiting(true)
    setFailed(false)

    const replyId = nextId('a')
    let started = false
    abortRef.current = new AbortController()
    try {
      const reply = await streamChatReply(
        history,
        (token) => {
          if (!started) {
            started = true
            setWaiting(false)
            setMessages((list) => [...list, { id: replyId, role: 'assistant', content: token }])
            return
          }
          setMessages((list) => list.map((m) => (m.id === replyId ? { ...m, content: m.content + token } : m)))
        },
        abortRef.current.signal,
      )
      if (!reply) throw new Error('empty reply')
    } catch (error) {
      if ((error as Error).name !== 'AbortError') {
        setFailed(true)
        setMessages((list) =>
          started
            ? list.map((m) => (m.id === replyId && !m.content ? { ...m, content: FALLBACK_REPLY } : m))
            : [...list, { id: replyId, role: 'assistant', content: FALLBACK_REPLY }],
        )
      }
    } finally {
      abortRef.current = null
      setStreaming(false)
      setWaiting(false)
      inputRef.current?.focus()
    }
  }

  const onSubmit = (event: FormEvent): void => {
    event.preventDefault()
    void send(draft)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      void send(draft)
    }
  }

  return (
    // data-magic-avoid: the 3D dragon is never drawn over it (src/magic/MagicRig.ts)
    <div className="fixed right-4 bottom-4 z-30 flex flex-col items-end gap-3 md:right-6 md:bottom-6" data-magic-avoid>
      <div
        id="chat-panel"
        role="dialog"
        aria-modal="true"
        aria-label="AI assistant chat"
        ref={panelRef}
        hidden={!open}
        className="flex h-[min(34rem,calc(100dvh-7rem))] w-[min(24rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-card border-2 border-ink bg-white shadow-sticker"
      >
        <header className="flex items-center gap-3 border-b border-line px-4 py-3">
          <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-panel text-sm font-semibold text-blue">
            SH
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-ink">Safwan AI</p>
            <p className="truncate text-xs text-soft">Safwan's AI assistant</p>
          </div>
          <button type="button" aria-label="Close chat" onClick={close} className="grid size-11 place-items-center rounded-full text-soft hover:bg-mist hover:text-ink">
            <Icon name="close" />
          </button>
        </header>

        {/* aria-busy while tokens arrive; the live region is the one-line status below, never the list itself */}
        <div
          ref={listRef}
          className="flex-1 space-y-3 overflow-y-auto px-4 py-4"
          aria-busy={streaming || waiting}
          data-lenis-prevent
        >
          {messages.map((m) => (
            <p
              key={m.id}
              className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm whitespace-pre-wrap ${
                m.role === 'user' ? 'ml-auto bg-blue text-white' : 'bg-mist text-ink'
              }`}
            >
              {m.content}
            </p>
          ))}
          {waiting && (
            <p className="w-fit rounded-2xl bg-mist px-3.5 py-2.5 text-sm text-soft" aria-hidden="true">
              …
            </p>
          )}
          {failed && (
            <a className="btn btn-secondary min-h-11 px-4 text-sm" href={WHATSAPP} target="_blank" rel="noopener noreferrer">
              WhatsApp Safwan
              <Icon name="arrowUpRight" className="size-4" />
            </a>
          )}
          {!streaming && messages.length === 1 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => void send(s)}
                  className="min-h-9 rounded-full bg-white px-3 text-left text-xs font-medium text-blue ring-1 ring-line hover:bg-panel"
                >
                  {s}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* The one live region: short transitions only, so a screen reader is not re-read on every token. */}
        <p role="status" aria-live="polite" className="min-h-5 px-4 pb-1 text-xs text-soft">
          {waiting ? 'Assistant is typing…' : streaming ? 'Assistant is replying…' : failed ? 'Reply unavailable' : messages.length > 1 ? 'Reply ready' : ''}
        </p>

        <form onSubmit={onSubmit} className="flex items-end gap-2 border-t border-line p-3">
          <label htmlFor="chat-input" className="sr-only">
            Your message
          </label>
          <textarea
            id="chat-input"
            ref={inputRef}
            rows={1}
            value={draft}
            readOnly={streaming}
            onChange={(e) => {
              setDraft(e.target.value)
            }}
            onKeyDown={onKeyDown}
            placeholder="Ask about Safwan, his work or pricing…"
            className="max-h-32 min-h-[3.75rem] flex-1 resize-none sm:min-h-11 rounded-2xl bg-mist px-3.5 py-2.5 text-sm text-ink placeholder:text-soft focus:outline-2 focus:outline-blue"
          />
          <button
            type="submit"
            aria-label="Send message"
            disabled={streaming || !draft.trim()}
            className="grid size-11 shrink-0 place-items-center rounded-full bg-blue text-white hover:bg-blue disabled:bg-line disabled:text-soft"
          >
            <Icon name="send" className="size-5" />
          </button>
        </form>
      </div>

      <div className="flex items-center">
        {showHint && !open && (
          <button
            type="button"
            onClick={() => {
              setShowHint(false)
              setOpen(true)
            }}
            // the sticker and its fold are in styles.css (.chat-hint): folded it is hidden, so it takes no focus
            data-folded={pastHero || undefined}
            className="chat-hint hidden sm:flex"
          >
            Talk with my AI
          </button>
        )}
        <button
          ref={launcherRef}
          type="button"
          aria-label="Chat with Safwan's AI assistant"
          aria-expanded={open}
          aria-controls="chat-panel"
          onClick={() => {
            setShowHint(false)
            setOpen(!open)
          }}
          className="grid size-14 place-items-center rounded-full border-2 border-ink bg-blue text-white shadow-sticker transition-colors duration-200 hover:bg-ink"
        >
          <Icon name={open ? 'close' : 'chat'} className="size-6" />
        </button>
      </div>
    </div>
  )
}
