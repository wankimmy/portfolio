/**
 * The chat proxy for `vite` and `vite preview` (vite.config.ts), so local chat behaves like production: the same
 * guard as nginx (server/chat-guard.js) fixes the system prompt, the reminder, the model and the turn window, then
 * the request goes to Ollama with the key from .env and the NDJSON stream comes back unchanged. The key never
 * reaches the browser and is never logged.
 *
 * It mirrors the nginx location in front of the guard (nginx.conf), so a preview on a LAN or a tunnel is not an
 * open relay for the key: the exact path only, an allowed Origin, a per-IP limit and the 64k body cap.
 */
import type { IncomingMessage, ServerResponse } from 'node:http'
import chatGuard from './chat-guard.js'

export const OLLAMA_CHAT_URL = 'https://ollama.com/api/chat'
/** nginx matches `location = /api/ollama/chat`: anything under it (/api/ollama/chat/x) is a 404, never forwarded. */
export const CHAT_PATH = '/api/ollama/chat'
/** The same cap as nginx (client_max_body_size 64k). */
export const MAX_BODY_BYTES = 64 * 1024
/** The local dev (5173) and preview (4173) servers, and the site itself. Anything else, or no Origin, is a 403. */
export const ALLOWED_ORIGINS: readonly string[] = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4173',
  'http://127.0.0.1:4173',
  'https://safwanhakim.com',
  'https://www.safwanhakim.com',
]
/** Per visitor IP, like nginx's 15r/m zone: the 16th request inside a minute is a 429. */
export const RATE_LIMIT = { max: 15, windowMs: 60_000 }

export interface DevChatProxyOptions {
  apiKey: string
  systemPrompt: () => string
  historyReminder: string
  /** Tests point this at a mock; defaults to Ollama Cloud. */
  upstreamUrl?: string
  /** Tests raise it so a suite of calls from one address is not limited; defaults to RATE_LIMIT. */
  rateLimit?: { max: number; windowMs: number }
}

/** A sliding window per key, in memory. Refused calls do not count, as in nginx. */
function createLimiter(max: number, windowMs: number): (key: string) => boolean {
  const hits = new Map<string, number[]>()
  return (key) => {
    const now = Date.now()
    const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs)
    if (recent.length >= max) {
      hits.set(key, recent)
      return false
    }
    recent.push(now)
    hits.set(key, recent)
    // a long-running dev server: forget addresses whose window has passed
    if (hits.size > 1000) {
      for (const [k, times] of hits) if (times.every((t) => now - t >= windowMs)) hits.delete(k)
    }
    return true
  }
}

/** The request path. Under Connect (Vite) req.url has the mount prefix cut off; originalUrl keeps it. */
function pathOf(req: IncomingMessage): string {
  const url = (req as IncomingMessage & { originalUrl?: string }).originalUrl ?? req.url ?? ''
  try {
    return new URL(url, 'http://localhost').pathname
  } catch {
    return ''
  }
}

/** The body as text, or null as soon as it passes the cap (the rest is not read: the 413 closes the connection). */
function readBody(req: IncomingMessage, limit: number): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let size = 0
    const onData = (chunk: Buffer): void => {
      size += chunk.length
      if (size > limit) {
        req.off('data', onData)
        req.pause()
        resolve(null)
        return
      }
      chunks.push(chunk)
    }
    req.on('data', onData)
    req.on('end', () => {
      resolve(Buffer.concat(chunks).toString('utf8'))
    })
    req.on('error', reject)
  })
}

function sendJson(res: ServerResponse, status: number, body: object, headers: Record<string, string> = {}): void {
  res.statusCode = status
  for (const [name, value] of Object.entries(headers)) res.setHeader(name, value)
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(body))
}

async function proxy(options: DevChatProxyOptions, allow: (key: string) => boolean, req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (pathOf(req) !== CHAT_PATH) {
    sendJson(res, 404, { error: 'not found' })
    return
  }
  // same order as nginx: the Origin check, then the limit, then the method, then the body
  if (!ALLOWED_ORIGINS.includes(req.headers.origin ?? '')) {
    sendJson(res, 403, { error: 'origin not allowed' })
    return
  }
  if (!allow(req.socket.remoteAddress ?? '')) {
    sendJson(res, 429, { error: 'too many requests' })
    return
  }
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'POST only' }, { Allow: 'POST' })
    return
  }
  // a declared size over the cap is refused before reading a byte of it
  const declared = Number(req.headers['content-length'])
  const raw = declared > MAX_BODY_BYTES ? null : await readBody(req, MAX_BODY_BYTES)
  if (raw === null) {
    sendJson(res, 413, { error: 'body too large' }, { Connection: 'close' })
    return
  }
  const out = chatGuard.guardChatRequest(raw, options.systemPrompt(), options.historyReminder)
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
  const limit = options.rateLimit ?? RATE_LIMIT
  const allow = createLimiter(limit.max, limit.windowMs)
  return async (req, res) => {
    try {
      await proxy(options, allow, req, res)
    } catch {
      if (!res.headersSent) sendJson(res, 500, { error: 'chat proxy failed' })
      else res.end()
    }
  }
}
