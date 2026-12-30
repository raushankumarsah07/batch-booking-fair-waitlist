import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { InputError } from './time.js'

const dist = fileURLToPath(new URL('../dist/', import.meta.url))
const types = {
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.html': 'text/html',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
}

async function body(req) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json')
    throw new InputError('Use application/json.')
  let raw = ''
  req.setEncoding('utf8')
  for await (const chunk of req) {
    raw += chunk
    if (raw.length > 4096) throw new InputError('Payload too large.')
  }
  try {
    return JSON.parse(raw)
  } catch {
    throw new InputError('Invalid JSON.')
  }
}

export function makeServer(booking) {
  return createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'"
    )
    const json = (value, code = 200) => {
      res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify(value))
    }
    try {
      if (
        !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host) ||
        (req.headers.origin && req.headers.origin !== 'http://' + req.headers.host)
      ) {
        return json({ error: 'This service is for local use.' }, 403)
      }
      const { pathname, searchParams } = new URL(req.url, 'http://localhost')
      const at = searchParams.get('at')?.replace(/ (\d\d:\d\d)$/, '+$1')
      if (req.method === 'POST' && pathname === '/api/events')
        return json(booking.event(await body(req)))
      if (req.method !== 'GET') return json({ error: 'Method not allowed.' }, 405)
      if (pathname === '/api/batches') return json(booking.dashboard(req.headers['x-player-phone']))
      if (pathname === '/api/desk') return json(booking.dashboard(null, true))
      const batch = pathname.match(/^\/api\/batches\/([^/]+)$/)
      if (batch) return json(booking.batch(batch[1], at))
      const player = pathname.match(/^\/api\/people\/([^/]+)\/history$/)
      if (player) return json(booking.history(decodeURIComponent(player[1]), at))
      if (pathname.startsWith('/api/')) return json({ error: 'Unknown endpoint.' }, 404)
      const route = ['/', '/bookings', '/desk'].includes(pathname) ? '/index.html' : pathname
      const path = resolve(dist, '.' + route)
      const type = types[extname(path)]
      if (!path.startsWith(resolve(dist) + sep) || !type) return json({ error: 'Not found.' }, 404)
      const contents = await readFile(path)
      res.writeHead(200, { 'Content-Type': type })
      res.end(contents)
    } catch (err) {
      if (err instanceof InputError || err instanceof URIError) return json({ error: err.message }, 400)
      if (err.code === 'ENOENT') return json({ error: 'Not found.' }, 404)
      console.error(err)
      json({ error: 'Could not complete this request.' }, 500)
    }
  })
}

export async function listen(booking, port = 0) {
  const server = makeServer(booking)
  await new Promise((done, fail) => server.once('error', fail).listen(port, '127.0.0.1', done))
  return { server, url: 'http://127.0.0.1:' + server.address().port }
}
