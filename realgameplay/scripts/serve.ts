// Serve a built site from a folder on a free local port, the way vercel.json does: a file if
// there is one, otherwise the page. For capture.ts and frames.ts.

import { createReadStream, existsSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, normalize } from 'node:path'

const TYPES: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.map': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
}

export function serve(dist: string, port = 0): Promise<{ url: string; close: () => void }> {
  const server = createServer((req, res) => {
    let path = '/'
    try {
      path = normalize(decodeURIComponent((req.url ?? '/').split('?')[0]!)).replace(/^(\.\.[/\\])+/, '')
    } catch {
      // A malformed escape: the page, like any other unknown path.
    }
    let file = join(dist, path)
    if (!file.startsWith(dist) || !existsSync(file) || statSync(file).isDirectory()) file = join(dist, 'index.html')
    res.setHeader('content-type', TYPES[extname(file)] ?? 'application/octet-stream')
    createReadStream(file).pipe(res)
  })
  return new Promise((resolve) => {
    server.listen(port, '127.0.0.1', () => {
      const addr = server.address()
      const bound = typeof addr === 'object' && addr ? addr.port : 0
      resolve({ url: `http://127.0.0.1:${bound}`, close: () => server.close() })
    })
  })
}
