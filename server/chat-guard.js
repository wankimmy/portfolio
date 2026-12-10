/**
 * Server-side guard for the chat proxy (/api/ollama/chat). One copy of the rules for both servers:
 * - production: nginx runs it through njs (server/chat-njs.js, nginx.conf), before the key is added;
 * - dev: the Vite dev server runs it in server/dev-chat-proxy.ts.
 *
 * The browser sends only {messages}. This rebuilds the upstream body from scratch, so a direct call cannot
 * bring its own system prompt, model or options (owner, 2026-12-10):
 * - the system prompt is the server's, always first;
 * - only user and assistant turns are kept (system, tool or any other role is dropped), with role and content
 *   only (images, tool calls, names and every other field are dropped);
 * - the last MAX_TURNS turns are kept, each cut to MAX_CHARS characters;
 * - the model, stream and think are fixed here; tools, format, options, keep_alive and the rest are never sent.
 *
 * Plain JavaScript on purpose: njs runs it as is (no build step), and Node, Vite and Vitest import the same file.
 * Keep it to syntax njs supports (no optional chaining, no named exports: njs modules export one default).
 */

/** Picked on 2026-11-12 from a test of eight Ollama Cloud models on visitor questions, then timed live. */
const CHAT_MODEL = 'mimo-v2.6-flash'
/** The same window the widget always sent: enough for a conversation, small enough to stay cheap. */
const MAX_TURNS = 12
/** Per message. A longer one is cut, not refused: a long assistant reply in the history must not break a chat. */
const MAX_CHARS = 2000
/** The internal nginx location that adds the key and calls Ollama (nginx.conf). */
const UPSTREAM_LOCATION = '/_ollama_upstream'

function reject(error) {
  return { ok: false, status: 400, error: error }
}

/**
 * Checks a raw request body and builds the body sent upstream.
 * Returns {ok: true, body} or {ok: false, status: 400, error}. Never throws.
 */
function guardChatRequest(raw, systemPrompt) {
  if (typeof systemPrompt !== 'string' || systemPrompt.length === 0) {
    return { ok: false, status: 500, error: 'chat is not configured' }
  }
  if (typeof raw !== 'string' || raw.length === 0) return reject('empty body')
  let data
  try {
    data = JSON.parse(raw)
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- njs has no optional catch binding: catch needs a name
  } catch (e) {
    return reject('body is not JSON')
  }
  if (data === null || typeof data !== 'object' || Array.isArray(data)) return reject('body must be a JSON object')
  const list = data.messages
  if (!Array.isArray(list) || list.length === 0) return reject('messages must be a non-empty array')

  const turns = []
  for (let i = 0; i < list.length; i++) {
    const m = list[i]
    if (m === null || typeof m !== 'object' || Array.isArray(m)) return reject('each message must be an object')
    if (typeof m.content !== 'string') return reject('message content must be a string')
    if (m.role !== 'user' && m.role !== 'assistant') continue
    const content = m.content.length > MAX_CHARS ? m.content.slice(0, MAX_CHARS) : m.content
    turns.push({ role: m.role, content: content })
  }

  const recent = turns.slice(-MAX_TURNS)
  const last = recent[recent.length - 1]
  if (!last || last.role !== 'user' || last.content.trim().length === 0) {
    return reject('the last message must be a non-empty user message')
  }

  const messages = [{ role: 'system', content: systemPrompt }].concat(recent)
  return { ok: true, body: JSON.stringify({ model: CHAT_MODEL, messages: messages, stream: true, think: false }) }
}

/**
 * The njs content handler: a bad body is answered here and never reaches Ollama; a good one goes to the internal
 * upstream location with the rebuilt body in $chat_body (a js_var, so it survives the internal redirect).
 * `r` is the njs request object; the body is in memory because nginx.conf sizes the body buffer to the body cap.
 */
function handle(r, systemPrompt) {
  const out = guardChatRequest(r.requestText, systemPrompt)
  if (!out.ok) {
    r.headersOut['Content-Type'] = 'application/json'
    r.return(out.status, JSON.stringify({ error: out.error }))
    return
  }
  r.variables.chat_body = out.body
  r.internalRedirect(UPSTREAM_LOCATION)
}

export default { CHAT_MODEL, MAX_TURNS, MAX_CHARS, UPSTREAM_LOCATION, guardChatRequest, handle }
