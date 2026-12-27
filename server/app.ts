import { readFileSync, readdirSync } from 'node:fs'
import { createServer } from 'node:http'
import type { IncomingMessage, Server, ServerResponse } from 'node:http'
import { extname, join, relative, sep } from 'node:path'
import { pipeline } from 'node:stream'
import { gzipSync } from 'node:zlib'

import type { ChatAnswer, ChatAsk, ChatSummary } from '../src/coach/chat.ts'
import type { CoachAsk, CoachPlan } from '../src/coach/facts.ts'
import type { RoundAsk, RoundPlan } from '../src/coach/round.ts'
import type { Chat } from './chat.ts'
import { CHAT_MAX_BYTES, readChat } from './chat.ts'
import type { Coach } from './coach.ts'
import { ASK_MAX_BYTES, readAsk } from './coach.ts'
import type { PlanStore } from './plans.ts'
import { cleanPlan, isPlanId, PLAN_DAYS, PLAN_MAX_BYTES } from './plans.ts'
import { Quota } from './quota.ts'
import type { RoundCoach } from './round.ts'
import { readRoundAsk, ROUND_MAX_BYTES } from './round.ts'
import type { VideoStore } from './videos.ts'
import { parseRange } from './videos.ts'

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

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
}

function send(
  req: IncomingMessage,
  res: ServerResponse,
  status: number,
  headers: Record<string, string>,
  body: Buffer | string,
) {
  res.writeHead(status, {
    ...SECURITY_HEADERS,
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

/** The request's text, or null when it is longer than `limit` bytes. */
async function readBody(req: IncomingMessage, limit: number): Promise<string | null> {
  const parts: Buffer[] = []
  let size = 0
  for await (const part of req as AsyncIterable<Buffer>) {
    size += part.length
    // Keep reading without storing, so the browser still gets the answer.
    if (size <= limit) parts.push(part)
  }
  return size > limit ? null : Buffer.concat(parts).toString('utf8')
}

/** Cloud Run adds the real address last. Anything before it can be made up. */
function clientAddress(req: IncomingMessage): string {
  const forwarded = String(req.headers['x-forwarded-for'] ?? '').split(',').at(-1)!.trim()
  return forwarded || (req.socket.remoteAddress ?? '')
}

function logError(message: string, error: unknown) {
  console.error(JSON.stringify({ severity: 'ERROR', message: `${message}: ${String(error)}` }))
}

/** Google services the app can use. It works without them, but hides what needs them. */
export interface Services {
  readonly plans?: PlanStore
  readonly videos?: VideoStore
  /** Each new plan costs money. */
  readonly coach?: Coach
  /** A plan for one round. It costs the same. */
  readonly round?: RoundCoach
  /** Each question costs money. */
  readonly chat?: Chat
}

/** What strangers may ask the AI, and how often. */
interface Paid<Ask, Answer> {
  readonly most: number
  readonly read: (body: string) => Ask | null
  readonly perAddress: Quota
  readonly inTotal: Quota
  /** Answers already paid for, by request. The daily limit keeps this small. */
  readonly paid: Map<string, Promise<Answer>>
}

const HOUR = 60 * 60 * 1000
const GB = 1024 ** 3
/** One answer to a ranged request. The browser asks again for the next part. */
const VIDEO_PART_BYTES = 8 * 1024 * 1024

/** Build the server for a folder holding the output of `vite build`. */
export function createApp(staticRoot: string, { plans, videos, coach, round, chat }: Services = {}): Server {
  const files = loadStaticFiles(staticRoot)
  if (!files.has('/index.html')) {
    throw new Error(`No index.html in ${staticRoot}. Run "npm run build" first.`)
  }

  // Limits on what strangers can make us pay for.
  const sharesPerAddress = new Quota(30, HOUR)
  const sharesInTotal = new Quota(3000, 24 * HOUR)
  const videoBytes = new Quota(20 * GB, 24 * HOUR)
  /** For the whole match and for single rounds together. */
  const plansLimit = { perAddress: new Quota(20, HOUR), inTotal: new Quota(100, 24 * HOUR) }
  const coachPlans: Paid<CoachAsk, CoachPlan> = { most: ASK_MAX_BYTES, read: readAsk, ...plansLimit, paid: new Map() }
  const roundPlans: Paid<RoundAsk, RoundPlan> = { most: ROUND_MAX_BYTES, read: readRoundAsk, ...plansLimit, paid: new Map() }
  const chatAnswers: Paid<ChatAsk, ChatAnswer | ChatSummary> = { most: CHAT_MAX_BYTES, read: readChat, perAddress: new Quota(20, HOUR), inTotal: new Quota(100, 24 * HOUR), paid: new Map() }

  async function sendCloud(req: IncomingMessage, res: ServerResponse) {
    const list = await videos?.list().catch((error: unknown) => {
      logError('Could not list the videos', error)
      return []
    })
    sendJson(req, res, 200, {
      share: plans !== undefined,
      coach: coach !== undefined,
      videos: (list ?? []).map((video) => video.path),
    })
  }

  /** The JSON text of a request, or null after answering a bad one. */
  async function readJson(req: IncomingMessage, res: ServerResponse, limit: number): Promise<string | null> {
    // Other websites can't send this type without asking first, which we never allow.
    if (!/^application\/json\b/.test(req.headers['content-type'] ?? '')) {
      sendJson(req, res, 415, { error: 'Send JSON' })
      return null
    }
    const body = await readBody(req, limit)
    if (body === null) sendJson(req, res, 413, { error: 'Too big' })
    return body
  }

  /** Answers with something that costs money, once for the same request. */
  async function sendPaid<Ask, Answer>(req: IncomingMessage, res: ServerResponse, ask: (question: Ask) => Promise<Answer>, { most, read, perAddress, inTotal, paid }: Paid<Ask, Answer>) {
    const body = await readJson(req, res, most)
    if (body === null) return
    const question = read(body)
    if (question === null) {
      sendJson(req, res, 400, { error: 'Not a match' })
      return
    }
    const key = JSON.stringify(question)
    let answer = paid.get(key)
    if (answer === undefined) {
      if (!perAddress.take(clientAddress(req)) || !inTotal.take()) {
        sendJson(req, res, 429, { error: 'Too many questions. Try again later' })
        return
      }
      answer = ask(question)
      paid.set(key, answer)
      if (paid.size > 500) paid.delete(paid.keys().next().value!)
    }
    try {
      sendJson(req, res, 200, await answer)
    } catch (error) {
      paid.delete(key)
      logError('The AI coach failed', error)
      sendJson(req, res, 502, { error: 'The coach did not answer' })
    }
  }

  async function savePlan(req: IncomingMessage, res: ServerResponse, store: PlanStore) {
    const body = await readJson(req, res, PLAN_MAX_BYTES)
    if (body === null) return
    const plan = cleanPlan(body)
    if (plan === null) {
      sendJson(req, res, 400, { error: 'Not a plan' })
      return
    }
    if (!sharesPerAddress.take(clientAddress(req)) || !sharesInTotal.take()) {
      sendJson(req, res, 429, { error: 'Too many plans. Try again later' })
      return
    }
    sendJson(req, res, 201, { id: await store.save(plan), days: PLAN_DAYS })
  }

  async function sendPlan(req: IncomingMessage, res: ServerResponse, store: PlanStore, id: string) {
    const plan = isPlanId(id) ? await store.load(id) : null
    if (plan === null) {
      sendJson(req, res, 404, { error: 'Not found' })
      return
    }
    const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'private, max-age=3600' }
    send(req, res, 200, headers, plan)
  }

  async function sendVideo(req: IncomingMessage, res: ServerResponse, store: VideoStore, path: string) {
    const video = (await store.list()).find((v) => v.path === path)
    if (video === undefined) {
      sendJson(req, res, 404, { error: 'Not found' })
      return
    }
    const range = parseRange(req.headers.range, video.size)
    if (range === null) {
      sendJson(req, res, 416, { error: 'Outside the video' }, { 'Content-Range': `bytes */${video.size}` })
      return
    }
    const start = range?.start ?? 0
    const end = range === undefined ? video.size - 1 : Math.min(range.end, start + VIDEO_PART_BYTES - 1)
    const headers: Record<string, string> = {
      ...SECURITY_HEADERS,
      'Content-Type': video.contentType,
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'public, max-age=3600',
    }
    if (range !== undefined) {
      headers['Content-Range'] = `bytes ${start}-${end}/${video.size}`
      headers['Content-Length'] = String(end - start + 1)
    }
    // Without a range there is no length: Cloud Run refuses a known length over 32 MiB.
    const status = range === undefined ? 200 : 206
    if (req.method === 'HEAD') {
      res.writeHead(status, headers)
      res.end()
      return
    }
    if (!videoBytes.take('', end - start + 1)) {
      sendJson(req, res, 429, { error: 'Too many videos played today' })
      return
    }
    res.writeHead(status, headers)
    pipeline(store.read(video.path, start, end), res, (error) => {
      // People skip ahead or close the page all the time. That is not a fault.
      if (error && error.code !== 'ERR_STREAM_PREMATURE_CLOSE') logError('Could not send a video', error)
    })
  }

  function sendStatic(req: IncomingMessage, res: ServerResponse, path: string) {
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
  }

  async function answer(req: IncomingMessage, res: ServerResponse) {
    const path = (req.url ?? '/').split('?', 1)[0]!
    if (req.method === 'POST' && path === '/api/plans' && plans !== undefined) {
      await savePlan(req, res, plans)
    } else if (req.method === 'POST' && path === '/api/coach' && coach !== undefined) {
      await sendPaid(req, res, coach, coachPlans)
    } else if (req.method === 'POST' && path === '/api/coach/round' && round !== undefined) {
      await sendPaid(req, res, round, roundPlans)
    } else if (req.method === 'POST' && path === '/api/chat' && chat !== undefined) {
      await sendPaid(req, res, chat, chatAnswers)
    } else if (req.method !== 'GET' && req.method !== 'HEAD') {
      sendJson(req, res, 405, { error: 'Method not allowed' }, { Allow: 'GET, HEAD' })
    } else if (path === '/api/health') {
      sendJson(req, res, 200, { status: 'ok' })
    } else if (path === '/api/cloud') {
      await sendCloud(req, res)
    } else if (path.startsWith('/api/plans/') && plans !== undefined) {
      await sendPlan(req, res, plans, path.slice('/api/plans/'.length))
    } else if (path.startsWith('/videos/') && videos !== undefined) {
      await sendVideo(req, res, videos, decodePath(path.slice('/videos/'.length)))
    } else {
      sendStatic(req, res, path)
    }
  }

  return createServer((req, res) => {
    answer(req, res).catch((error: unknown) => {
      if (req.destroyed && !req.complete) return
      logError(`Could not answer ${req.method}`, error)
      if (res.headersSent) res.destroy()
      else sendJson(req, res, 503, { error: 'Try again later' })
    })
  })
}

/** Bad escapes match no file, so they end as "not found". */
function decodePath(path: string): string {
  try {
    return decodeURIComponent(path)
  } catch {
    return ''
  }
}
