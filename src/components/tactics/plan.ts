import { ABILITY_REACH, choices, withChoice } from '../../data/abilityReach.ts'
import type { MapTactics, Tactic } from '../../data/tactics.ts'
import { toMap } from '../../data/tactics.ts'
import type { ReachMap } from '../../engine/reach.ts'
import { angleTo, clampTarget, distance, firstWall, onFloor } from '../../engine/reach.ts'
import type { Side, Vec2 } from '../../types/tactics.ts'

/** One skill the user placed: where the agent stands and where it goes. */
export interface PlanItem {
  readonly id: string
  readonly agent: string
  readonly ability: string
  readonly from: Vec2
  readonly to: Vec2
  /** Which of the skill's choices is picked, like the number of bounces. */
  readonly choice: number
  /** How far a steered path is pushed sideways, in metres. */
  readonly bend: number
  /** The enemy marker that uses it, or undefined for the user's own team. */
  readonly enemy?: string
  /** The marker of the user's own agent that uses it, when the agent was dragged onto the map. */
  readonly ally?: string
}

/** The agent marker a skill belongs to and moves with, if any. */
export const ownerOf = (item: PlanItem): string | undefined => item.enemy ?? item.ally

/** The parts of a placed skill that can be dragged. */
export type PlanEnd = 'from' | 'to' | 'bend'

const FIRST_THROW_M = 14

/** A new item aimed `angle`, or null when the agent can't stand there. */
export function makePlanItem(map: ReachMap, id: string, agent: string, ability: string, from: Vec2, angle: number): PlanItem | null {
  const spec = ABILITY_REACH[ability]
  if (spec === undefined || !onFloor(map, from)) return null
  // Land a new throw in front of the wall; dragging it further makes it bounce.
  const wall = spec.mode === 'throw' ? (firstWall(map, from, angle)?.d ?? Infinity) - map.metre : Infinity
  // A camera starts on the wall. Dragging it closer puts it on the floor.
  const far = spec.floor ? spec.range * map.metre : Math.min((spec.flat ?? FIRST_THROW_M) * map.metre, wall)
  const to = clampTarget(map, spec, from, { x: from.x + Math.cos(angle) * far, y: from.y + Math.sin(angle) * far })
  return { id, agent, ability, from, to, choice: 0, bend: 0 }
}

/** Moves one end. The target always stays within reach, and the agent on the floor. */
export function movePlanItem(map: ReachMap, item: PlanItem, end: PlanEnd, point: Vec2): PlanItem {
  const spec = withChoice(ABILITY_REACH[item.ability]!, item.choice)
  if (end === 'bend') {
    const { from, to } = item
    const angle = angleTo(from, to)
    const side = (point.y - from.y) * Math.cos(angle) - (point.x - from.x) * Math.sin(angle)
    const most = distance(from, to) / 2
    return { ...item, bend: Math.max(-most, Math.min(most, side)) / map.metre }
  }
  if (end === 'to') return { ...item, to: clampTarget(map, spec, item.from, point) }
  if (!onFloor(map, point)) return item
  return { ...item, from: point, to: clampTarget(map, spec, point, item.to) }
}

/** Moves on to another choice, like one more bounce. */
export function choosePlanItem(map: ReachMap, item: PlanItem, choice: number): PlanItem {
  if (choice >= choices(ABILITY_REACH[item.ability]!).length) return item
  return movePlanItem(map, { ...item, choice }, 'to', item.to)
}

const NEAR_M = 10

/** The most used pro spot for the same skill close to where the agent stands. */
export function proSpotNear(map: MapTactics, side: Side, item: PlanItem): Tactic | null {
  const near = map.spots.filter((t) => {
    if (t.side !== side || t.agent !== item.agent || t.ability !== item.ability) return false
    const p = toMap(map.geometry, t.pos)
    return Math.hypot(p.x - item.from.x, p.y - item.from.y) <= NEAR_M * map.geometry.unitsPerMeter
  })
  return near.reduce<Tactic | null>((best, t) => (best === null || t.n > best.n ? t : best), null)
}
