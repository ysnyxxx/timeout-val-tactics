/**
 * What is behind one "47 of 69 rounds", split every way the data allows.
 *
 * Single rounds and matches are not in the app: GRID's licence lets us publish
 * totals only. So this shows the same habit per patch, line-up and part of the
 * round instead.
 */
import type { Side } from '../types/tactics.ts'
import type { Slice, SpotCount, TeamMapScout } from './scout.ts'
import { agentRounds, spotCounts } from './scout.ts'

export interface EvidenceRow {
  readonly label: string
  readonly agents: readonly string[]
  readonly maps: number
  /** Null when it was seen once at most, which the data leaves out. */
  readonly rounds: number | null
  readonly of: number
}

export interface EvidenceReport {
  readonly patches: readonly EvidenceRow[]
  readonly lineups: readonly EvidenceRow[]
  /** The team's rounds on this side: when the habit was there, and in all. */
  readonly wonWith: number
  readonly with: number
  readonly won: number
  readonly all: number
}

export function evidenceFor(data: TeamMapScout, slice: Slice, side: Side, spot: SpotCount): EvidenceReport {
  const row = (label: string, agents: readonly string[], part: Slice): EvidenceRow => {
    const here = spotCounts(data, part, {
      side, show: spot.gun ?? 'all', ability: spot.ability, player: spot.player, agent: spot.agent, window: null,
    }).find((s) => s.place === spot.place)
    return { label, agents, maps: part.maps, rounds: here?.rounds ?? null, of: here?.of ?? agentRounds(part, side, spot.player, spot.agent) }
  }
  const [all = 0, won = 0] = slice.rounds[side] ?? []
  return {
    patches: data.patches.map((p) => row(`Patch ${p.from} to ${p.to}`, [], p.data)).filter((r) => r.of > 0),
    lineups: data.comps.map((c, i) => row(`Line-up ${i + 1}`, c.agents, c.data)).filter((r) => r.of > 0),
    wonWith: spot.won, with: spot.wonOf, won, all,
  }
}
