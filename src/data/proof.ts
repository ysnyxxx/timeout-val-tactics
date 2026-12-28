/**
 * Do habits last? Finds a team's habits in its older matches only, then looks
 * for the same habit in its newer ones.
 *
 * Older and newer are two groups of game patches, so no match is in both. A
 * habit repeats when the same player on the same agent still uses the skill
 * from the same place more than from any other.
 */
import type { Side } from '../types/tactics.ts'
import type { ScoutFilter, Slice, SpotCount, TeamMapScout, TeamScout } from './scout.ts'
import { agentRounds, insights, spotCounts } from './scout.ts'

export interface HabitCheck {
  readonly mapId: string
  readonly side: Side
  readonly player: string
  readonly agent: string
  readonly ability: string
  readonly place: string
  readonly older: { readonly from: string; readonly to: string; readonly rounds: number; readonly of: number }
  readonly newer: { readonly from: string; readonly to: string; readonly rounds: number; readonly of: number }
  readonly repeated: boolean
}

/** Newer rounds needed before we judge a habit. */
export const MIN_NEWER = 15
const SIDES: readonly Side[] = ['defense', 'attack']

const every = (side: Side): ScoutFilter => ({ side, show: 'all', ability: null, player: null, agent: null, window: null })

/** Every place one player used a skill from, most rounds first. */
function placesOf(data: TeamMapScout, slice: Slice, side: Side, spot: Pick<SpotCount, 'ability' | 'player' | 'agent'>): readonly SpotCount[] {
  return [...spotCounts(data, slice, { ...every(side), ability: spot.ability, player: spot.player, agent: spot.agent })]
    .sort((a, b) => b.rounds - a.rounds)
}

export function checkHabits(scout: TeamScout): readonly HabitCheck[] {
  const out: HabitCheck[] = []
  for (const [mapId, data] of Object.entries(scout.maps)) {
    for (let i = 0; i + 1 < data.patches.length; i++) {
      const older = data.patches[i]!
      const newer = data.patches[i + 1]!
      for (const side of SIDES) {
        for (const { spot } of insights(data, older.data, every(side))) {
          if (spot === null || spot.ability === null) continue
          const of = agentRounds(newer.data, side, spot.player, spot.agent)
          if (of < MIN_NEWER) continue
          const now = placesOf(data, newer.data, side, spot)
          const here = now.find((s) => s.place === spot.place)
          out.push({
            mapId, side, player: data.players[spot.player]!, agent: spot.agent, ability: spot.ability, place: spot.place,
            older: { from: older.from, to: older.to, rounds: spot.rounds, of: spot.of },
            newer: { from: newer.from, to: newer.to, rounds: here?.rounds ?? 0, of },
            repeated: here !== undefined && here.rounds === now[0]!.rounds,
          })
        }
      }
    }
  }
  return out
}

export interface ProofTotals {
  readonly checked: number
  readonly repeated: number
  readonly teams: number
  /**
   * How often players on OTHER teams have the same favourite place for the same
   * skill, in percent. Some places are popular with everyone, so a habit only
   * says something about this team when it repeats more often than this.
   */
  readonly othersPct: number
}

const MIN_OTHER = 15

export function proofTotals(files: readonly TeamScout[]): ProofTotals {
  const all = files.map((file) => ({ file, checks: checkHabits(file) })).filter((c) => c.checks.length > 0)
  const shares = all.flatMap(({ file, checks }) => checks.flatMap((check) => {
    const favourites = files.filter((f) => f !== file).flatMap((f) => {
      const data = f.maps[check.mapId]
      if (data === undefined) return []
      const best = new Map<number, SpotCount>()
      for (const s of spotCounts(data, data.all, { ...every(check.side), ability: check.ability, agent: check.agent })) {
        if (s.of >= MIN_OTHER && s.rounds > (best.get(s.player)?.rounds ?? 0)) best.set(s.player, s)
      }
      return [...best.values()]
    })
    return favourites.length === 0 ? [] : [favourites.filter((s) => s.place === check.place).length / favourites.length]
  }))
  return {
    checked: all.reduce((sum, c) => sum + c.checks.length, 0),
    repeated: all.reduce((sum, c) => sum + c.checks.filter((h) => h.repeated).length, 0),
    teams: all.length,
    othersPct: Math.round((100 * shares.reduce((a, b) => a + b, 0)) / shares.length),
  }
}
