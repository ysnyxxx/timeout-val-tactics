/**
 * Line-ups pros use on a map, and where each side usually is in a phase.
 *
 * `proplay/<map>.json` is built by `scripts/build_proplay.py` from the
 * hackathon's GRID data. It holds group statistics only.
 */
import type { Side } from '../types/tactics.ts'
import { LOW_SAMPLE_THRESHOLD } from '../types/tactics.ts'
import type { Phase } from './tactics.ts'
import { isCloud9, MIN_SAMPLE_MAPS } from './teams.ts'

export interface LineupTeam {
  readonly name: string
  readonly played: number
  readonly won: number
}

/** Five agents that pro teams played together. The numbers count maps, not matches. */
export interface Lineup {
  /** Sorted by name. */
  readonly agents: readonly string[]
  readonly played: number
  readonly won: number
  /** Most maps first. */
  readonly teams: readonly LineupTeam[]
}

/** Five agents one team played together. The numbers count maps. */
export interface ProRoster {
  readonly name: string
  readonly league: string
  /** Sorted by name. */
  readonly agents: readonly string[]
  readonly played: number
  /** Null under 3 maps. */
  readonly won: number | null
  /** Last month it was used, as 2025-08. */
  readonly to: string
}

export interface UsualSpot {
  readonly place: string
  /** How often at least one player of the side is there. */
  readonly pct: number
  /** The busiest part of the place, in GRID x, y. */
  readonly pos: readonly number[]
  /** How often each agent is there while alive, from `n` rounds. Highest first. */
  readonly agents: readonly { readonly agent: string; readonly pct: number; readonly n: number }[]
}

/** Up to 4 places where one agent is most often, highest first. */
export interface AgentPlaces {
  /** Rounds behind it. */
  readonly n: number
  readonly places: readonly (readonly [place: string, pct: number])[]
  /** Where it stands in the first place, in GRID x, y. Only for one roster of one team. */
  readonly pos?: readonly number[]
}

/** Phases with too few rounds are left out. */
export type Positions = Readonly<Record<Side, Partial<Record<Phase, {
  readonly rounds: number
  readonly places: readonly UsualSpot[]
  /** By agent. Agents with too few rounds are left out. */
  readonly agents: Readonly<Record<string, AgentPlaces>>
}>>>>

export interface ProPlay {
  /** Pro maps behind the line-ups. */
  readonly maps: number
  /** Most played first. */
  readonly lineups: readonly Lineup[]
  /** One team each, most used first. */
  readonly rosters: readonly ProRoster[]
  readonly positions: Positions
}

/** Where the other side usually is, most common place first. */
export function enemySpots(play: Pick<ProPlay, 'positions'>, side: Side, phase: Phase): readonly UsualSpot[] {
  return play.positions[side === 'attack' ? 'defense' : 'attack'][phase]?.places ?? []
}

/** A marker for the other side: one agent of a roster, or the agent seen most at a place. */
export interface EnemyPin {
  /** The agent's id for a roster, else the place. */
  readonly key: string
  readonly agent: string
  readonly place: string
  readonly pct: number
  /** Rounds behind `pct`. */
  readonly n: number
  readonly pos: readonly number[]
  /** `pct` is this agent alone, not anyone of the side. */
  readonly alone: boolean
}

export function placePins(positions: Positions | null, side: Side, phase: Phase): readonly EnemyPin[] {
  const seen = positions?.[side][phase]
  return seen?.places.map((spot) => ({
    key: spot.place, agent: spot.agents[0]?.agent ?? '', place: spot.place, pct: spot.pct, n: seen.rounds, pos: spot.pos, alone: false,
  })) ?? []
}

/** One marker for each agent of a roster, at its usual place. Agents with too few rounds have none. */
export function rosterPins(positions: Positions | null, roster: readonly string[], side: Side, phase: Phase): readonly EnemyPin[] {
  return roster.flatMap((agent) => {
    const usual = positions?.[side][phase]?.agents[agent]
    const top = usual?.places[0]
    return usual?.pos === undefined || top === undefined ? [] : [{
      key: agent, agent, place: top[0], pct: top[1], n: usual.n, pos: usual.pos, alone: true,
    }]
  })
}

export interface RosterFilter {
  readonly tag: 'all' | 'cloud9' | 'other'
  /** One team, from `teamKey`. */
  readonly team: string | null
  /** Lowest win rate to show, in percent. */
  readonly minRate: number
  readonly recentOnly: boolean
  readonly sort: 'rate' | 'recent' | 'maps'
}
export const ALL_ROSTERS: RosterFilter = { tag: 'all', team: null, minRate: 0, recentOnly: false, sort: 'rate' }

/** Some names are used in both leagues. */
export const teamKey = (r: Pick<ProRoster, 'league' | 'name'>) => `${r.league}:${r.name}`

const monthNumber = (month: string) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5))
/** A roster is recent when it was used in the last months of its league's data on this map. */
const RECENT_MONTHS = 3

export function filterRosters(rosters: readonly ProRoster[], f: RosterFilter): readonly ProRoster[] {
  const last: Record<string, number> = {}
  for (const r of rosters) last[r.league] = Math.max(last[r.league] ?? 0, monthNumber(r.to))
  // Low samples come last, so a 2-0 roster is not the best one.
  const few = (r: ProRoster) => Number(r.played < LOW_SAMPLE_THRESHOLD) + Number(r.played < MIN_SAMPLE_MAPS)
  const rate = (r: ProRoster) => (r.won ?? 0) / r.played
  return rosters
    .filter((r) => (f.tag === 'all' || isCloud9(r) === (f.tag === 'cloud9'))
      && (f.team === null || teamKey(r) === f.team)
      && (f.minRate === 0 || (r.played >= MIN_SAMPLE_MAPS && 100 * rate(r) >= f.minRate))
      && (!f.recentOnly || monthNumber(r.to) > last[r.league]! - RECENT_MONTHS))
    .sort((a, b) => (f.sort === 'recent' ? b.to.localeCompare(a.to) : f.sort === 'rate' ? few(a) - few(b) || rate(b) - rate(a) : 0)
      || b.played - a.played)
}

export const winPct = (record: Pick<Lineup, 'played' | 'won'>) => Math.round((100 * record.won) / record.played)

/** The line-up with exactly these agents, or null when pros rarely play it. */
export function lineupOf(play: ProPlay, roster: readonly string[]): Lineup | null {
  const key = [...roster].sort().join()
  return play.lineups.find((l) => l.agents.join() === key) ?? null
}
