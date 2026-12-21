// The mailbox server function: visitors' letters to Chi, sent to her email.
//
// POST /api/mail with { name?, email?, message, website } and it answers
// { ok: true } or { error }. `website` is a honeypot field, hidden from people:
// bots fill it in, so a letter with it set is quietly dropped. Used by the Vite
// dev server (vite.config.ts) and by the deployed function (api/mail.ts).
//
// Sending goes through Resend (resend.com). Settings (environment only, never in
// the client or the repo): RESEND_API_KEY, MAIL_TO (Chi's address, where letters
// arrive) and optionally MAIL_FROM. Without a domain of her own, Resend sends
// only to the address of the Resend account, from onboarding@resend.dev, so
// MAIL_TO should be that address.

export type MailEnv = { RESEND_API_KEY?: string; MAIL_TO?: string; MAIL_FROM?: string }

export const MAIL_LIMITS = { name: 80, email: 120, message: 2000 }
const DEFAULT_FROM = "Chi's Room mailbox <onboarding@resend.dev>"
const RATE = { max: 3, windowMs: 60 * 60 * 1000 }
const EMAIL = /^[^\s@<>()",;]+@[^\s@<>()",;]+\.[^\s@<>()",;]+$/

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

// per visitor (IP), in memory; on serverless hosts each instance counts on its own
const hits = new Map<string, number[]>()
function rateLimited(ip: string) {
  const now = Date.now()
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < RATE.windowMs)
  if (recent.length >= RATE.max) return true
  recent.push(now)
  hits.set(ip, recent)
  if (hits.size > 5000) hits.clear()
  return false
}

/** One line, no control characters: safe for a subject line or a header. */
const oneLine = (s: string) => s.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim()

export async function handleMail(request: Request, env: MailEnv, ip: string): Promise<Response> {
  if (request.method !== 'POST') return json(405, { error: 'method' })
  if (!env.RESEND_API_KEY || !env.MAIL_TO) return json(503, { error: 'not-configured' })

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  const field = (k: string) => (typeof body?.[k] === 'string' ? (body[k] as string) : '')
  const name = oneLine(field('name'))
  const email = oneLine(field('email'))
  const message = field('message').replace(/\r\n/g, '\n').trim()
  if (field('website')) return json(200, { ok: true }) // a bot: pretend it went
  if (!message) return json(400, { error: 'empty' })
  if (name.length > MAIL_LIMITS.name || email.length > MAIL_LIMITS.email || message.length > MAIL_LIMITS.message)
    return json(400, { error: 'too-long' })
  if (email && !EMAIL.test(email)) return json(400, { error: 'bad-email' })
  if (rateLimited(ip)) return json(429, { error: 'rate-limited' })

  const from = name || 'a visitor'
  const text = [
    `A letter from ${from}${email ? ` (${email})` : ''}, left in the mailbox of Chi's Room:`,
    '',
    message,
    '',
    '—',
    email ? 'Reply to this email to write back.' : 'They left no email address, so you can’t write back.',
  ].join('\n')

  const sent = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: env.MAIL_FROM || DEFAULT_FROM,
      to: [env.MAIL_TO],
      subject: `Mailbox: a letter from ${from}`.slice(0, 120),
      text,
      ...(email ? { reply_to: email } : {}),
    }),
    signal: AbortSignal.timeout(15000),
  }).catch(() => null)
  if (!sent || !sent.ok) {
    const detail = sent ? await sent.text().catch(() => '') : 'network'
    console.error('[mail] Resend error', sent?.status, detail.slice(0, 500))
    return json(502, { error: 'upstream' })
  }
  return json(200, { ok: true })
}
