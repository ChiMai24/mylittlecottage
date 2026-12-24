// Deployed chat endpoint (Vercel-style web function at /api/chat). The work is
// in server/chat.ts; the key comes from the host's environment settings.

// The import needs its .js ending: Vercel compiles each file on its own and Node
// then looks for exactly that name.
import { handleChat } from '../server/chat.js'

export async function POST(request: Request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
  const { GEMINI_API_KEY, GEMINI_MODEL, GEMINI_FALLBACK_MODELS } = process.env
  return handleChat(request, { GEMINI_API_KEY, GEMINI_MODEL, GEMINI_FALLBACK_MODELS }, ip)
}
