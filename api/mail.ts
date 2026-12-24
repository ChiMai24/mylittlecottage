// Deployed mailbox endpoint (Vercel-style web function at /api/mail). The work
// is in server/mail.ts; the keys come from the host's environment settings.

// The import needs its .js ending: Vercel compiles each file on its own and Node
// then looks for exactly that name.
import { handleMail } from '../server/mail.js'

export async function POST(request: Request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
  return handleMail(
    request,
    { RESEND_API_KEY: process.env.RESEND_API_KEY, MAIL_TO: process.env.MAIL_TO, MAIL_FROM: process.env.MAIL_FROM },
    ip,
  )
}
