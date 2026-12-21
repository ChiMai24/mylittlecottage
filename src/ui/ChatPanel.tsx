// Chat with the AI version of Chi: a side panel (a bottom sheet on phones) in
// the same cream paper as the info panel. It says plainly that it's an AI.

import { useEffect, useRef, useState } from 'react'
import { closeChat, MAX_MESSAGE, sendMessage, useChat } from '../chat/store'

export function ChatPanel() {
  const { open, messages, busy, error } = useChat()
  const [draft, setDraft] = useState('')
  const log = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (!open) return
    input.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeChat()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight })
  }, [messages])

  if (!open) return null
  const send = () => {
    if (!draft.trim() || busy) return
    void sendMessage(draft)
    setDraft('')
  }

  return (
    <aside className="info-panel chat-panel" role="dialog" aria-label="Chat with an AI version of Chi">
      <div className="info-panel-head">
        <h2>Chat with Chi</h2>
        <button className="icon-button" onClick={closeChat} aria-label="Close">
          ×
        </button>
      </div>
      <p className="chat-note">
        You're chatting with an <strong>AI version of Chi</strong>, not Chi herself. It can get things wrong.
      </p>
      <div className="chat-log" ref={log} aria-live="polite">
        {messages.length === 0 && <p className="chat-empty">Say hi, or ask about the room!</p>}
        {messages.map((m, i) =>
          m.role === 'model' && m.text ? (
            // a blank line in her reply starts a new bubble, like a few short texts in a row
            m.text
              .split(/\n\s*\n/)
              .filter((t) => t.trim())
              .map((t, j) => (
                <div key={`${i}-${j}`} className="chat-msg is-model">
                  {t.trim()}
                </div>
              ))
          ) : (
            <div key={i} className={`chat-msg is-${m.role}`}>
              {m.text || <span className="chat-dots">…</span>}
            </div>
          ),
        )}
        {error && <div className="chat-error">{error}</div>}
      </div>
      <form
        className="chat-form"
        onSubmit={(e) => {
          e.preventDefault()
          send()
        }}
      >
        <textarea
          ref={input}
          value={draft}
          maxLength={MAX_MESSAGE}
          rows={2}
          placeholder="Type a message…"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation() // keep W/A/S/D for typing, not the camera
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              send()
            }
          }}
        />
        <button className="hud-button" type="submit" disabled={busy || !draft.trim()}>
          Send
        </button>
      </form>
    </aside>
  )
}
