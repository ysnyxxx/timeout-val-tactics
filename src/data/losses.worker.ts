/** Fetches and reads the hackathon's match files off the main thread. */
import { Decompress } from 'fzstd'

import type { MatchIndex, PlaceFinder, Round } from './lossFeed.ts'
import { isValorant, lineSplitter, measure, readMatches, readTable, roundReader } from './lossFeed.ts'

/** A fixed version, so a later change of the data can't break the app during judging. */
const DATA = 'https://raw.githubusercontent.com/cloud9esports/stl-hackathon-2026-grid-starter/af2355877299e99b27e247951415e6fb5a40fc82'

export type Ask =
  | { readonly id: number; readonly kind: 'matches' }
  | { readonly id: number; readonly kind: 'detail'; readonly matchId: string; readonly finder: PlaceFinder }
export type Answer =
  | { readonly id: number; readonly kind: 'done'; readonly result: unknown }
  | { readonly id: number; readonly kind: 'failed' }
  /** Share of the file that is read, 0 to 1. */
  | { readonly id: number; readonly kind: 'progress'; readonly share: number }

const send = (answer: Answer) => postMessage(answer)

async function get(path: string, signal?: AbortSignal): Promise<Response> {
  const response = await fetch(`${DATA}/${path}`, { credentials: 'omit', referrerPolicy: 'no-referrer', ...(signal && { signal }) })
  if (!response.ok) throw new Error(`${path}: ${response.status}`)
  return response
}

let index: Promise<MatchIndex> | null = null
function matchIndex(): Promise<MatchIndex> {
  index ??= Promise.all(['meta/games.csv', 'meta/rosters.csv', 'val/series.csv'].map(async (path) => (await get(path)).text()))
    .then(([games, rosters, series]) => readMatches(readTable(games!, isValorant), readTable(rosters!, isValorant), readTable(series!)))
  // Asking again after a failure must try again.
  index.catch(() => (index = null))
  return index
}

const read = new Map<string, readonly Round[]>()
let running: AbortController | null = null

async function roundsOf(seriesId: string, games: ReadonlySet<string>, onShare: (share: number) => void): Promise<readonly Round[]> {
  // Only the match on screen matters, so a click on another one stops the last download.
  running?.abort()
  const known = read.get(seriesId)
  if (known !== undefined) return known
  running = new AbortController()
  const { signal } = running
  const response = await get(`val/events_${seriesId}_grid.jsonl.zst`, signal)
  const size = Number(response.headers.get('content-length'))
  const reader = roundReader(games)
  const lines = lineSplitter(reader.line)
  const unpack = new Decompress((bytes, final) => lines(bytes, final))
  const stream = response.body!.getReader()
  let got = 0
  for (let part = await stream.read(); !part.done; part = await stream.read()) {
    unpack.push(part.value)
    got += part.value.length
    if (size > 0) onShare(Math.min(1, got / size))
    signal.throwIfAborted()
  }
  unpack.push(new Uint8Array(0), true)
  read.set(seriesId, reader.rounds())
  return reader.rounds()
}

async function answer(ask: Ask): Promise<unknown> {
  const { matches, lineups } = await matchIndex()
  if (ask.kind === 'matches') return matches
  const match = matches.find((m) => m.id === ask.matchId)!
  const rounds = await roundsOf(match.seriesId, new Set(lineups.keys()), (share) => send({ id: ask.id, kind: 'progress', share }))
  return measure(match, rounds, lineups.get(match.gameId)!, ask.finder)
}

addEventListener('message', ({ data }: MessageEvent<Ask>) => {
  answer(data).then(
    (result) => send({ id: data.id, kind: 'done', result }),
    () => send({ id: data.id, kind: 'failed' }),
  )
})
