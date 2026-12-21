// The mailbox: a round button in the top-right corner (left of the lamp button
// at night) that opens a letter form. Letters go to the server function
// (/api/mail), which emails them to Chi. Her address never reaches the browser.

import { useEffect, useRef, useState } from 'react'

const LIMITS = { name: 80, email: 120, message: 2000 } // server/mail.ts checks these too

const ERRORS: Record<string, string> = {
  'not-configured': "The mailbox isn't open yet. Please check back soon!",
  'rate-limited': "You've sent a few letters already! Please try again in an hour.",
  'bad-email': "That email address doesn't look right.",
  'too-long': 'Your letter is a little too long.',
  empty: 'Your letter is empty!',
}

type Status = 'idle' | 'sending' | 'sent'

export function Mailbox({ open, onToggle, besideLamp }: { open: boolean; onToggle: (open: boolean) => void; besideLamp: boolean }) {
  return (
    <>
      <button
        className={`mailbox-button${open ? ' is-open' : ''}${besideLamp ? ' beside-lamp' : ''}`}
        onClick={() => onToggle(!open)}
        aria-label="Send Chi a letter"
        aria-expanded={open}
        title="Send Chi a letter"
      >
        <MailboxIcon />
      </button>
      {open && <LetterForm onClose={() => onToggle(false)} />}
    </>
  )
}

function LetterForm({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const [website, setWebsite] = useState('') // honeypot: hidden from people, bots fill it in
  const [status, setStatus] = useState<Status>('idle')
  const [error, setError] = useState<string | null>(null)
  const first = useRef<HTMLInputElement>(null)

  useEffect(() => {
    first.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const send = async () => {
    if (status === 'sending') return
    if (!message.trim()) return setError(ERRORS.empty)
    setStatus('sending')
    setError(null)
    try {
      const res = await fetch('/api/mail', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, message, website }),
      })
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string }
      if (!res.ok || !body.ok) throw new Error(body.error ?? `http-${res.status}`)
      setStatus('sent')
      setMessage('')
    } catch (e) {
      const code = e instanceof Error ? e.message : 'error'
      setError(ERRORS[code] ?? "The letter didn't go through. Please try again in a moment.")
      setStatus('idle')
    }
  }

  // keep W/A/S/D and the arrow keys for typing, not the camera
  const keepKeys = (e: React.KeyboardEvent) => e.stopPropagation()

  return (
    <aside className="info-panel mailbox-panel" role="dialog" aria-label="Send Chi a letter">
      <div className="info-panel-head">
        <h2>Send Chi a letter</h2>
        <button className="icon-button" onClick={onClose} aria-label="Close">
          ×
        </button>
      </div>
      {status === 'sent' ? (
        <div className="mailbox-sent">
          <MailboxIcon flagUp />
          <p>Your letter is on its way to Chi!</p>
          <button className="hud-button" onClick={() => setStatus('idle')}>
            Write another
          </button>
        </div>
      ) : (
        <form
          className="mailbox-form"
          onSubmit={(e) => {
            e.preventDefault()
            void send()
          }}
        >
          <p className="chat-note">This goes straight to the real Chi's inbox.</p>
          <label>
            <span>
              Your name <em>(optional)</em>
            </span>
            <input ref={first} value={name} maxLength={LIMITS.name} autoComplete="name" onChange={(e) => setName(e.target.value)} onKeyDown={keepKeys} />
          </label>
          <label>
            <span>
              Your email <em>(optional, so she can write back)</em>
            </span>
            <input type="email" value={email} maxLength={LIMITS.email} autoComplete="email" onChange={(e) => setEmail(e.target.value)} onKeyDown={keepKeys} />
          </label>
          <label>
            <span>Your letter</span>
            <textarea value={message} maxLength={LIMITS.message} rows={6} onChange={(e) => setMessage(e.target.value)} onKeyDown={keepKeys} />
          </label>
          <label className="mailbox-honeypot" aria-hidden="true">
            Website
            <input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
          </label>
          {error && <div className="chat-error">{error}</div>}
          <div className="mailbox-actions">
            <span className="mailbox-count">
              {message.length} / {LIMITS.message}
            </span>
            <button className="hud-button" type="submit" disabled={status === 'sending' || !message.trim()}>
              {status === 'sending' ? 'Sending…' : 'Send letter'}
            </button>
          </div>
        </form>
      )}
    </aside>
  )
}

function MailboxIcon({ flagUp = false }: { flagUp?: boolean }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {/* a rounded country mailbox on a post, with its little flag */}
      <path d="M7 6h9.5a4.5 4.5 0 0 1 4.5 4.5V16H7" />
      <path d="M7 6a4.5 4.5 0 0 0-4.5 4.5V16H11v-5.5A4.5 4.5 0 0 0 7 6z" />
      <path d="M14 16v5.5" />
      <path d="M5 11h3.5" />
      {flagUp ? <path d="M16.5 11V5.5h3v2h-3" /> : <path d="M16.5 11h4.5" />}
    </svg>
  )
}
