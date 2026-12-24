import { defineConfig, loadEnv, type Plugin, type ViteDevServer } from 'vite'
import react from '@vitejs/plugin-react'

type Handler = (request: Request, env: Record<string, string | undefined>, ip: string) => Promise<Response>

/**
 * The server functions during development: /api/chat (server/chat.ts) and
 * /api/mail (server/mail.ts) run inside the dev server, with their keys from
 * .env.local (never bundled into the site). Deployed, the same handlers run as
 * api/chat.ts and api/mail.ts.
 */
function serverFunctions(env: Record<string, string>): Plugin {
  const routes: Record<string, [string, string]> = {
    '/api/chat': ['/server/chat.ts', 'handleChat'],
    '/api/mail': ['/server/mail.ts', 'handleMail'],
  }
  return {
    name: 'server-functions',
    configureServer(server: ViteDevServer) {
      for (const [path, [file, name]] of Object.entries(routes)) {
        server.middlewares.use(path, async (req, res) => {
          const chunks: Buffer[] = []
          for await (const c of req) chunks.push(c as Buffer)
          const request = new Request(`http://localhost${path}`, {
            method: req.method,
            headers: { 'Content-Type': 'application/json' },
            body: req.method === 'POST' ? Buffer.concat(chunks) : undefined,
          })
          // load fresh each time, so edits to server/ apply without a restart
          const handle = (await server.ssrLoadModule(file))[name] as Handler
          const response = await handle(request, env, req.socket.remoteAddress ?? 'local')
          res.statusCode = response.status
          response.headers.forEach((v, k) => res.setHeader(k, v))
          if (!response.body) return res.end()
          const reader = response.body.getReader()
          for (;;) {
            const { done, value } = await reader.read()
            if (done) break
            res.write(value)
          }
          res.end()
        })
      }
    },
  }
}

/**
 * Link previews need the site's full address in index.html. Vercel gives it to
 * every build (the project's main domain); SITE_URL overrides it on other hosts.
 */
function siteUrl(env: Record<string, string>): Plugin {
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL
  const url = (env.SITE_URL || (vercel ? `https://${vercel}` : '')).replace(/\/+$/, '')
  return { name: 'site-url', transformIndexHtml: { order: 'pre', handler: (html) => html.replaceAll('%SITE_URL%', url) } }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [react(), serverFunctions(env), siteUrl(env)],
    server: { port: 5173 },
  }
})
