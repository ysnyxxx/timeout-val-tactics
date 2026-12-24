/**
 * Line-ups pros use on a map, and where each side usually is in a phase.
 *
 * `proplay/<map>.json` is built by `scripts/build_proplay.py` from the
 * hackathon's GRID data. It holds group statistics only.
 */
import type { Side } from '../types/tactics.ts'
import type { Phase } from './tactics.ts'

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

export interface UsualSpot {
  readonly place: string
  /** How often at least one player of the side is there. */
  readonly pct: number
  /** The busiest part of the place, in GRID x, y. */
  readonly pos: readonly number[]
  /** How often each agent is there while alive, from `n` rounds. Highest first. */
  readonly agents: readonly { readonly agent: string; readonly pct: number; readonly n: number }[]
}

/** Phases with too few rounds are left out. */
export type Positions = Readonly<Record<Side, Partial<Record<Phase, {
  readonly rounds: number
  readonly places: readonly UsualSpot[]
}>>>>

export interface ProPlay {
  /** Pro maps behind the line-ups. */
  readonly maps: number
  /** Most played first. */
  readonly lineups: readonly Lineup[]
  readonly positions: Positions
}

/** Where the other side usually is, most common place first. */
export function enemySpots(play: Pick<ProPlay, 'positions'>, side: Side, phase: Phase): readonly UsualSpot[] {
  return play.positions[side === 'attack' ? 'defense' : 'attack'][phase]?.places ?? []
}

export const winPct = (record: Pick<Lineup, 'played' | 'won'>) => Math.round((100 * record.won) / record.played)

/** The line-up with exactly these agents, or null when pros rarely play it. */
export function lineupOf(play: ProPlay, roster: readonly string[]): Lineup | null {
  const key = [...roster].sort().join()
  return play.lineups.find((l) => l.agents.join() === key) ?? null
}
