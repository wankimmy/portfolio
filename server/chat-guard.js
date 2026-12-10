/**
 * Server-side guard for the chat proxy (/api/ollama/chat). One copy of the rules for both servers:
 * - production: nginx runs it through njs (server/chat-njs.js, nginx.conf), before the key is added;
 * - dev: the Vite dev server runs it in server/dev-chat-proxy.ts.
 *
 * The browser sends only {messages}. This rebuilds the upstream body from scratch, so a direct call cannot
 * bring its own system prompt, model or options (owner, 2026-12-10):
 * - every message must be {role: "user" | "assistant", content: string}; any other role (system, tool, a cased
 *   or padded spoof, a number, a missing role) is a 400, and so is a body whose last message is not a non-blank
 *   user message. The widget never sends anything else;
 * - only role and content are kept (images, tool calls, names and every other field are dropped);
 * - the last MAX_TURNS turns are kept, each cut to MAX_CHARS code points (never half an emoji);
 * - the server's system prompt goes first, and a short server reminder goes right before the visitor's final
 *   turn, after the history: earlier assistant turns come from the browser and may be fake;
 * - the model, stream, think and the output cap are fixed here; tools, format, keep_alive and the rest are never
 *   sent.
 *
 * Plain JavaScript on purpose: njs runs it as is (no build step), and Node, Vite and Vitest import the same file.
 * Keep it to syntax njs supports (no optional chaining, no named exports: njs modules export one default).
 */

/** Picked on 2026-11-12 from a test of eight Ollama Cloud models on visitor questions, then timed live. */
const CHAT_MODEL = 'mimo-v2.6-flash'
/** The same window the widget always sent: enough for a conversation, small enough to stay cheap. */
const MAX_TURNS = 12
/**
 * Per message, in code points. A longer one is cut, not refused: a long assistant reply in the history must not
 * break a chat.
 */
const MAX_CHARS = 2000
/** Ollama's num_predict: a reply is two to four sentences, so 500 tokens is plenty and caps the cost of a call. */
const MAX_OUTPUT_TOKENS = 500
/** The internal nginx location that adds the key and calls Ollama (nginx.conf). */
const UPSTREAM_LOCATION = '/_ollama_upstream'

function reject(error) {
  return { ok: false, status: 400, error: error }
}

/**
 * The first MAX_CHARS code points. njs counts a string's length in code points and Node in UTF-16 units, so
 * neither length nor slice agree between them. Array.from walks code points in both, so both cut at the same place
 * and never split a surrogate pair. A string no longer than MAX_CHARS units has no more code points than that.
 */
function cut(text) {
  if (text.length <= MAX_CHARS) return text
  const points = Array.from(text)
  return points.length > MAX_CHARS ? points.slice(0, MAX_CHARS).join('') : text
}

/**
 * Checks a raw request body and builds the body sent upstream.
 * Returns {ok: true, body} or {ok: false, status, error}. Never throws.
 */
function guardChatRequest(raw, systemPrompt, reminder) {
  if (typeof systemPrompt !== 'string' || systemPrompt.length === 0 || typeof reminder !== 'string' || reminder.length === 0) {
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
    if (m.role !== 'user' && m.role !== 'assistant') return reject('message role must be "user" or "assistant"')
    if (typeof m.content !== 'string') return reject('message content must be a string')
    turns.push({ role: m.role, content: cut(m.content) })
  }

  const recent = turns.slice(-MAX_TURNS)
  const last = recent[recent.length - 1]
  if (last.role !== 'user' || last.content.trim().length === 0) {
    return reject('the last message must be a non-empty user message')
  }

  const messages = [{ role: 'system', content: systemPrompt }]
    .concat(recent.slice(0, -1))
    .concat([{ role: 'system', content: reminder }, last])
  return {
    ok: true,
    body: JSON.stringify({
      model: CHAT_MODEL,
      messages: messages,
      stream: true,
      think: false,
      options: { num_predict: MAX_OUTPUT_TOKENS },
    }),
  }
}

/**
 * The njs content handler: a bad body is answered here and never reaches Ollama; a good one goes to the internal
 * upstream location with the rebuilt body in $chat_body (a js_var, so it survives the internal redirect).
 * `r` is the njs request object; the body is in memory because nginx.conf sizes the body buffer to the body cap.
 */
function handle(r, systemPrompt, reminder) {
  const out = guardChatRequest(r.requestText, systemPrompt, reminder)
  if (!out.ok) {
    r.headersOut['Content-Type'] = 'application/json'
    r.return(out.status, JSON.stringify({ error: out.error }))
    return
  }
  r.variables.chat_body = out.body
  r.internalRedirect(UPSTREAM_LOCATION)
}

export default { CHAT_MODEL, MAX_TURNS, MAX_CHARS, MAX_OUTPUT_TOKENS, UPSTREAM_LOCATION, guardChatRequest, handle }
