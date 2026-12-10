/**
 * The chat proxy for `vite` and `vite preview` (vite.config.ts), so local chat behaves like production: the same
 * guard as nginx (server/chat-guard.js) fixes the system prompt, the model and the turn window, then the request
 * goes to Ollama with the key from .env and the NDJSON stream comes back unchanged. The key never reaches the
 * browser and is never logged. Rate limits and the Origin check are production-only (nginx.conf).
 */
import type { IncomingMessage, ServerResponse } from 'node:http'
import chatGuard from './chat-guard.js'

export const OLLAMA_CHAT_URL = 'https://ollama.com/api/chat'
/** The same cap as nginx (client_max_body_size 64k). */
export const MAX_BODY_BYTES = 64 * 1024

export interface DevChatProxyOptions {
  apiKey: string
  systemPrompt: () => string
  /** Tests point this at a mock; defaults to Ollama Cloud. */
  upstreamUrl?: string
}

/** The body as text, or null when it is over the cap (the rest is still drained so the socket stays usable). */
function readBody(req: IncomingMessage, limit: number): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let size = 0
    req.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size <= limit) chunks.push(chunk)
    })
    req.on('end', () => {
      resolve(size > limit ? null : Buffer.concat(chunks).toString('utf8'))
    })
    req.on('error', reject)
  })
}

function sendJson(res: ServerResponse, status: number, body: object): void {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(body))
}

async function proxy(options: DevChatProxyOptions, req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    sendJson(res, 405, { error: 'POST only' })
    return
  }
  const raw = await readBody(req, MAX_BODY_BYTES)
  if (raw === null) {
    sendJson(res, 413, { error: 'body too large' })
    return
  }
  const out = chatGuard.guardChatRequest(raw, options.systemPrompt())
  if (!out.ok) {
    sendJson(res, out.status, { error: out.error })
    return
  }

  // the visitor closed the chat or the page: stop the upstream call too
  const controller = new AbortController()
  res.on('close', () => {
    controller.abort()
  })
  let upstream: Response
  try {
    upstream = await fetch(options.upstreamUrl ?? OLLAMA_CHAT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(options.apiKey ? { Authorization: `Bearer ${options.apiKey}` } : {}) },
      body: out.body,
      signal: controller.signal,
    })
  } catch {
    if (!res.writableEnded) sendJson(res, 502, { error: 'chat upstream unreachable' })
    return
  }

  res.statusCode = upstream.status
  res.setHeader('Content-Type', upstream.headers.get('content-type') ?? 'application/x-ndjson')
  res.setHeader('Cache-Control', 'no-cache')
  res.flushHeaders()
  if (upstream.body) {
    const reader = upstream.body.getReader()
    try {
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        res.write(value)
      }
    } catch {
      // the visitor left or the upstream dropped: end what was sent
    }
  }
  res.end()
}

/** A Connect/Node handler for /api/ollama/chat. It never throws: failures end the response. */
export function createDevChatProxy(options: DevChatProxyOptions): (req: IncomingMessage, res: ServerResponse) => Promise<void> {
  return async (req, res) => {
    try {
      await proxy(options, req, res)
    } catch {
      if (!res.headersSent) sendJson(res, 500, { error: 'chat proxy failed' })
      else res.end()
    }
  }
}
