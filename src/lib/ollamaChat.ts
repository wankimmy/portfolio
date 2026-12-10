/**
 * Streaming chat against Ollama Cloud through the site proxy (/api/ollama/chat).
 * The browser sends only the recent turns. The server (nginx in production, the Vite dev server locally) adds the
 * system prompt, pins the model and adds the API key, so none of them is in the bundle (server/chat-guard.js).
 * Ported from src/composables/useOllamaChat.js (v6), same endpoint, retry and NDJSON parsing.
 */

export const CHAT_ENDPOINT = '/api/ollama/chat'

/** Keep request payloads small: only the most recent turns are sent (the server keeps the same window). */
export const MAX_HISTORY_MESSAGES = 12

export interface ChatTurn {
  role: 'user' | 'assistant'
  content: string
}

interface StreamChunk {
  error?: string
  message?: { content?: string }
}

/** Returns the full reply. Calls onToken for every streamed content chunk. */
export async function streamChatReply(
  history: readonly ChatTurn[],
  onToken: (token: string) => void,
  signal?: AbortSignal,
): Promise<string> {
  const messages = history.slice(-MAX_HISTORY_MESSAGES).map(({ role, content }) => ({ role, content }))

  const send = (): Promise<Response> =>
    fetch(CHAT_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages }),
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
