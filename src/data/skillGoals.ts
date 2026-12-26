/**
 * Where a team's skills go. An ESTIMATE from where the player stood and which
 * way they looked: the match data has no landing location.
 * `scripts/skill_ends.py` works the ends out and says how they were tested.
 */
import type { Vec2 } from '../types/tactics.ts'
import { ABILITY_REACH } from './abilityReach.ts'
import type { ScoutFilter, Slice, TeamMapScout } from './scout.ts'
import { agentRounds, isGun, usesFor } from './scout.ts'
import { toMap } from './tactics.ts'
import type { MapGeometry } from './maps/types.ts'

/**
 * How much the aim tells about where a skill goes:
 * - spot: an end point, worked out
 * - path: the whole path, because the skill flies straight on or bounces one way
 * - way: the direction only, because the player picks how far
 * - screen: nothing, the player clicks a spot on their own map screen
 * - near: it is placed or used close to the player
 */
export type GoalKind = 'spot' | 'path' | 'way' | 'screen' | 'near'

/** Thrown skills with too few hits, or a bad fit, in the test of the end points. */
const UNTESTED = ['cyber-cage', 'barrier-mesh', 'stim-beacon', 'blast-pack', 'paint-shells']

export function goalKind(ability: string): GoalKind {
  // Drawn like a map skill in the app, but Omen aims it with the crosshair.
  if (ability === 'dark-cover') return 'spot'
  const spec = ABILITY_REACH[ability]
  if (spec === undefined) return 'near'
  if (spec.everyHit === true) return 'path'
  // The player holds the button to pick the length.
  if (spec.shortest !== undefined) return 'way'
  switch (spec.mode) {
    case 'throw': return UNTESTED.includes(ability) ? 'way' : 'spot'
    case 'beam': case 'lane': case 'run': case 'slide': case 'bounce': case 'through': return 'path'
    case 'map': return 'screen'
    case 'self': case 'sight': case 'wall': case 'fixed': return 'near'
    default: return 'way'
  }
}

/** One player's usual use of a skill: from a place, to the same end. */
export interface SkillGoal {
  readonly key: string
  /** Key of the `SpotCount` it belongs to. */
  readonly spotKey: string
  readonly kind: 'spot' | 'path'
  readonly player: number
  readonly agent: string
  readonly ability: string
  /** Where the player stood. */
  readonly place: string
  readonly from: Vec2
  /** The estimated end. For a path, only a point in that direction. */
  readonly to: Vec2
  readonly rounds: number
  readonly of: number
}

/** With fewer rounds than this there is too little data to show. */
export const MIN_ROUNDS = 3

/** Every estimated end that fits the filter, most rounds first. Skills with no known end have none. */
export function skillGoals(geometry: MapGeometry, data: TeamMapScout, slice: Slice, f: ScoutFilter): readonly SkillGoal[] {
  if (isGun(f.show)) return []
  return usesFor(slice, f).flatMap(([side, player, agent, ability, , , , ends]) => {
    const kind = goalKind(ability)
    if (kind !== 'spot' && kind !== 'path') return []
    const of = agentRounds(slice, side, player, agent)
    return ends.map((row): SkillGoal => {
      const [at, fromX, fromY, toX, toY, all, ...windows] = row as unknown as [number, number, number, number, number, number, ...number[]]
      const place = data.places[at]!
      // The same key as in `spotCounts`.
      const spotKey = [player, agent, ability, at].join('|')
      return {
        key: [spotKey, toX, toY, fromX, fromY].join('|'), spotKey, kind, player, agent, ability, place, of,
        // Saved in whole metres.
        from: toMap(geometry, [fromX * 100, fromY * 100]), to: toMap(geometry, [toX * 100, toY * 100]),
        rounds: f.window === null ? all : windows[f.window]!,
      }
    })
  }).filter((g) => g.rounds >= MIN_ROUNDS).sort((a, b) => b.rounds - a.rounds || a.key.localeCompare(b.key))
}

/** The part of the round with the most rounds in it, for when the one shown has none. */
export function bestWindow(countsIn: (window: number) => readonly { readonly rounds: number }[]): number | null {
  const sums = [0, 1, 2, 3, 4, 5].map((window) => countsIn(window).reduce((sum, c) => sum + c.rounds, 0))
  const most = Math.max(...sums)
  return most === 0 ? null : sums.indexOf(most)
}
