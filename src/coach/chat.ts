/**
 * The chat about a lost map: what a question asks to look up, and what was
 * found. The server looks it up in `server/setups.json`, and the app shows it
 * under the answer, so nobody has to trust a number the AI wrote.
 *
 * Only a type is imported, so the server can run it as it is.
 */
import type { CoachAsk } from './facts.ts'

export type Side = 'attack' | 'defense'
export const LANES = ['a', 'b', 'c', 'mid'] as const
export type Lane = (typeof LANES)[number]

/** One thing to look up in the pro rounds. */
export type Check =
  /** At least so many players in each part of the map, with one agent in a part of its own choice. */
  | { readonly kind: 'setup'; readonly side: Side; readonly players: Readonly<Partial<Record<Lane, number>>>; readonly agent: string | null; readonly at: Lane | null }
  /** A skill used from a part of the map early in the round. */
  | { readonly kind: 'skill'; readonly side: Side; readonly agent: string; readonly skill: string; readonly at: Lane }
  /** One agent, or two together, in the five. */
  | { readonly kind: 'pick'; readonly agents: readonly string[] }

/** [how often it came up, how often it was won] */
export type Rate = readonly [of: number, won: number]

export interface Found {
  readonly check: Check
  /** Null when fewer than 8 pro rounds or maps match. */
  readonly pros: Rate | null
  /** All pro rounds of that side on the map. Null for picks, where half is usual. */
  readonly usual: Rate | null
  /** Cloud9's own rounds, when there are at least 3 from 2 maps. */
  readonly own: Rate | null
}

export interface Turn { readonly question: string; readonly answer: string }
/** What the app sends: the same totals of the lost map the coach gets, and the question. */
export interface ChatAsk { readonly match: CoachAsk; readonly question: string; readonly before: readonly Turn[] }
export interface ChatAnswer {
  readonly answer: string
  readonly tips: readonly string[]
  readonly found: readonly Found[]
}

export const QUESTION_MAX = 300
/** How much of the chat goes along, so "and with Sova?" makes sense. */
export const TURNS_SENT = 2

export const laneName = (lane: Lane) => (lane === 'mid' ? 'mid' : lane.toUpperCase())

const inLane = (lane: Lane) => (lane === 'mid' ? 'in mid' : `on ${laneName(lane)}`)

/** "KAY/O on A, 4 or more on B, attack". `agent` and `skill` give the names people use. */
export function checkText(check: Check, agent: (id: string) => string, skill: (id: string) => string): string {
  if (check.kind === 'pick') return `${check.agents.map(agent).join(' and ')} in the team`
  if (check.kind === 'skill') return `${agent(check.agent)} uses ${skill(check.skill)} from ${laneName(check.at)} early, ${check.side}`
  const total = LANES.reduce((n, lane) => n + (check.players[lane] ?? 0), 0)
  const players = LANES.flatMap((lane) => {
    const n = check.players[lane] ?? 0
    return n === 0 ? [] : [`${n}${total === 5 ? '' : ' or more'} ${inLane(lane)}`]
  })
  return [...(check.agent === null ? [] : [`${agent(check.agent)} ${inLane(check.at!)}`]), ...players, check.side].join(', ')
}

const HALF: Rate = [2, 1]
export const share = ([of, won]: Rate) => won / of

/** Whether the difference is bigger than what chance alone often gives (2 standard errors). */
export function verdict({ pros, usual }: Found): 'better' | 'worse' | 'same' | null {
  if (pros === null) return null
  const normal = share(usual ?? HALF)
  const far = (share(pros) - normal) / Math.sqrt((normal * (1 - normal)) / pros[0])
  return far >= 2 ? 'better' : far <= -2 ? 'worse' : 'same'
}
