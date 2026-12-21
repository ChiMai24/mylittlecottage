// Deployed chat endpoint (Vercel-style web function at /api/chat). The work is
// in server/chat.ts; the key comes from the host's environment settings.

import { handleChat } from '../server/chat'

export async function POST(request: Request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
  return handleChat(request, { GEMINI_API_KEY: process.env.GEMINI_API_KEY, GEMINI_MODEL: process.env.GEMINI_MODEL }, ip)
}
