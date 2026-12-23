import { readFileSync, readdirSync } from 'node:fs'
import { createServer } from 'node:http'
import type { IncomingMessage, Server, ServerResponse } from 'node:http'
import { extname, join, relative, sep } from 'node:path'
import { gzipSync } from 'node:zlib'

const CONTENT_TYPES: Readonly<Record<string, string>> = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
}

const COMPRESSIBLE = new Set(['.css', '.html', '.js', '.json', '.svg', '.txt'])

interface StaticFile {
  readonly body: Buffer
  readonly gzipped: Buffer | null
  readonly contentType: string
  readonly cacheControl: string
}

/**
 * Read the built app into memory once, keyed by URL path.
 *
 * Requests are looked up in this map and never touch the disk, so a crafted
 * path cannot reach a file outside the build folder.
 */
function loadStaticFiles(root: string): Map<string, StaticFile> {
  const files = new Map<string, StaticFile>()
  for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue
    const path = join(entry.parentPath, entry.name)
    const urlPath = '/' + relative(root, path).split(sep).join('/')
    const extension = extname(entry.name).toLowerCase()
    const body = readFileSync(path)
    files.set(urlPath, {
      body,
      gzipped: COMPRESSIBLE.has(extension) ? gzipSync(body) : null,
      contentType: CONTENT_TYPES[extension] ?? 'application/octet-stream',
      // Vite puts a content hash in every name under /assets/.
      cacheControl: urlPath.startsWith('/assets/')
        ? 'public, max-age=31536000, immutable'
        : 'no-cache',
    })
  }
  return files
}

function send(
  req: IncomingMessage,
  res: ServerResponse,
  status: number,
  headers: Record<string, string>,
  body: Buffer | string,
) {
  res.writeHead(status, {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Content-Length': String(Buffer.byteLength(body)),
    ...headers,
  })
  res.end(req.method === 'HEAD' ? undefined : body)
}

function sendJson(
  req: IncomingMessage,
  res: ServerResponse,
  status: number,
  value: unknown,
  headers: Record<string, string> = {},
) {
  send(
    req,
    res,
    status,
    {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...headers,
    },
    JSON.stringify(value),
  )
}

/** Build the server for a folder holding the output of `vite build`. */
export function createApp(staticRoot: string): Server {
  const files = loadStaticFiles(staticRoot)
  if (!files.has('/index.html')) {
    throw new Error(`No index.html in ${staticRoot}. Run "npm run build" first.`)
  }

  return createServer((req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      sendJson(req, res, 405, { error: 'Method not allowed' }, { Allow: 'GET, HEAD' })
      return
    }

    const path = (req.url ?? '/').split('?', 1)[0]!
    if (path === '/api/health') {
      sendJson(req, res, 200, { status: 'ok' })
      return
    }

    const file = files.get(path === '/' ? '/index.html' : path)
    if (file === undefined) {
      sendJson(req, res, 404, { error: 'Not found' })
      return
    }

    const headers: Record<string, string> = {
      'Content-Type': file.contentType,
      'Cache-Control': file.cacheControl,
    }
    if (file.gzipped === null) {
      send(req, res, 200, headers, file.body)
      return
    }
    headers.Vary = 'Accept-Encoding'
    if (/\bgzip\b/.test(String(req.headers['accept-encoding'] ?? ''))) {
      headers['Content-Encoding'] = 'gzip'
      send(req, res, 200, headers, file.gzipped)
      return
    }
    send(req, res, 200, headers, file.body)
  })
}
