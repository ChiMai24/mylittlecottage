// Chat with the AI version of Chi: the open flag, the conversation, and
// sending a message to the server function (/api/chat), whose reply streams
// in word by word. While she waits she "thinks" (a "…" bubble); while the
// reply streams she plays `talk`.

import { useSyncExternalStore } from 'react'
import { holdAction, holdClip, setThinking } from '../avatar/store'

export type ChatMessage = { role: 'user' | 'model'; text: string }

type State = { open: boolean; messages: ChatMessage[]; busy: boolean; error: string | null }

let state: State = { open: false, messages: [], busy: false, error: null }
const listeners = new Set<() => void>()
const set = (patch: Partial<State>) => {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

export const chatState = () => state
export const openChat = () => set({ open: true })
export const closeChat = () => set({ open: false })
export function useChat() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => state,
  )
}

/** Longest message a visitor can send (the server checks too). */
export const MAX_MESSAGE = 600
/** How many earlier messages go with each request. */
const HISTORY = 12

const ERRORS: Record<string, string> = {
  'not-configured': "The chat isn't switched on yet. Please check back soon!",
  'rate-limited': "That's a lot of questions! Please wait a few minutes and try again.",
  'too-long': `Please keep messages under ${MAX_MESSAGE} characters.`,
  upstream: 'Lots of people are chatting right now and my brain needs a second! Please try again in a minute.',
}

export async function sendMessage(text: string) {
  const clean = text.trim().slice(0, MAX_MESSAGE)
  if (!clean || state.busy) return
  const history = [...state.messages, { role: 'user' as const, text: clean }]
  set({ messages: [...history, { role: 'model', text: '' }], busy: true, error: null })
  setThinking(true)
  holdAction('think')
  let reply = ''
  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: history.slice(-HISTORY) }),
    })
    if (!res.ok || !res.body) {
      const body = await res.json().catch(() => ({}))
      throw new Error((body as { error?: string }).error ?? `http-${res.status}`)
    }
    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      const chunk = decoder.decode(value, { stream: true })
      if (!chunk) continue
      if (!reply) {
        setThinking(false)
        holdClip('talk')
      }
      reply += chunk
      set({ messages: [...history, { role: 'model', text: reply }] })
    }
    if (!reply) throw new Error('empty')
  } catch (e) {
    const code = e instanceof Error ? e.message : 'error'
    set({ messages: history, error: ERRORS[code] ?? 'Something went wrong. Please try again in a moment.' })
  } finally {
    setThinking(false)
    // let her finish the sentence with a little more talking, then rest
    setTimeout(() => holdClip(null), reply ? 1200 : 0)
    set({ busy: false })
  }
}
