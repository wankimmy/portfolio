/**
 * Streaming chat against Ollama Cloud through the site proxy (/api/ollama/chat).
 * The API key never reaches the browser: the Vite dev proxy or nginx adds it server-side.
 * Ported from src/composables/useOllamaChat.js (v6), same endpoint, model, retry and NDJSON parsing.
 */
import { buildSystemPrompt } from './chatPrompt.ts'

export const CHAT_ENDPOINT = '/api/ollama/chat'
// Picked on 2026-11-12 from a test of eight Ollama Cloud models on visitor questions, then timed live:
// grounded, plain text, and the first words in about a second.
const DEFAULT_MODEL: string = import.meta.env.VITE_OLLAMA_MODEL || 'mimo-v2.6-flash'

/** Keep request payloads small: only the most recent turns are sent. */
export const MAX_HISTORY_MESSAGES = 12

export interface ChatTurn {
  role: 'user' | 'assistant'
  content: string
}

interface StreamChunk {
  error?: string
  message?: { content?: string }
}

let systemPrompt: string | undefined

/** Returns the full reply. Calls onToken for every streamed content chunk. */
export async function streamChatReply(
  history: readonly ChatTurn[],
  onToken: (token: string) => void,
  signal?: AbortSignal,
): Promise<string> {
  systemPrompt ??= buildSystemPrompt()
  const messages = [
    { role: 'system', content: systemPrompt },
    ...history.slice(-MAX_HISTORY_MESSAGES).map(({ role, content }) => ({ role, content })),
  ]

  // think: false skips the model's hidden reasoning, so the first words arrive sooner
  const send = (): Promise<Response> =>
    fetch(CHAT_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: DEFAULT_MODEL, messages, stream: true, think: false }),
      signal: signal ?? null,
    })

  let response = await send()
  // 429: the account allows only a few requests at once; one short wait usually clears it
  if (response.status === 429) {
    await new Promise((resolve) => setTimeout(resolve, 1500))
    signal?.throwIfAborted()
    response = await send()
  }
  if (!response.ok || !response.body) {
    throw new Error(`Chat request failed (${String(response.status)})`)
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffered = ''
  let fullReply = ''

  const consumeLine = (line: string): void => {
    const trimmed = line.trim()
    if (!trimmed) return
    let payload: StreamChunk
    try {
      payload = JSON.parse(trimmed) as StreamChunk
    } catch {
      return
    }
    if (payload.error) throw new Error(payload.error)
    const token = payload.message?.content
    if (token) {
      fullReply += token
      onToken(token)
    }
  }

  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buffered += decoder.decode(value, { stream: true })
    const lines = buffered.split('\n')
    buffered = lines.pop() ?? ''
    lines.forEach(consumeLine)
  }
  consumeLine(buffered)
  return fullReply
}
