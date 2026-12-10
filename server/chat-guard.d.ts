/** Types for server/chat-guard.js (plain JavaScript so njs can run it unchanged). */

export type GuardResult = { ok: true; body: string } | { ok: false; status: number; error: string }

/** The slice of the njs request object the handler uses. */
export interface NjsRequest {
  readonly requestText?: string | undefined
  headersOut: Record<string, string>
  variables: Record<string, string | undefined>
  return: (status: number, body?: string) => void
  internalRedirect: (uri: string) => void
}

declare const chatGuard: {
  readonly CHAT_MODEL: string
  readonly MAX_TURNS: number
  readonly MAX_CHARS: number
  readonly MAX_OUTPUT_TOKENS: number
  readonly UPSTREAM_LOCATION: string
  readonly guardChatRequest: (raw: unknown, systemPrompt: string, reminder: string) => GuardResult
  readonly handle: (r: NjsRequest, systemPrompt: string, reminder: string) => void
}

export default chatGuard
