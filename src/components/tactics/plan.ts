import { ABILITY_REACH } from '../../data/abilityReach.ts'
import type { MapTactics, Tactic } from '../../data/tactics.ts'
import { toMap } from '../../data/tactics.ts'
import type { ReachMap } from '../../engine/reach.ts'
import { clampTarget, onFloor } from '../../engine/reach.ts'
import type { Side, Vec2 } from '../../types/tactics.ts'

/** One skill the user placed: where the agent stands and where it goes. */
export interface PlanItem {
  readonly id: string
  readonly agent: string
  readonly ability: string
  readonly from: Vec2
  readonly to: Vec2
}

export const planAngle = ({ from, to }: PlanItem) => Math.atan2(to.y - from.y, to.x - from.x)

const FIRST_THROW_M = 14

/** A new item aimed `angle`, or null when the agent can't stand there. */
export function makePlanItem(map: ReachMap, id: string, agent: string, ability: string, from: Vec2, angle: number): PlanItem | null {
  const spec = ABILITY_REACH[ability]
  if (spec === undefined || !onFloor(map, from)) return null
  const far = FIRST_THROW_M * map.metre
  const to = clampTarget(map, spec, from, { x: from.x + Math.cos(angle) * far, y: from.y + Math.sin(angle) * far })
  return { id, agent, ability, from, to }
}

/** Moves one end. The target always stays within reach, and the agent on the floor. */
export function movePlanItem(map: ReachMap, item: PlanItem, end: 'from' | 'to', point: Vec2): PlanItem {
  const spec = ABILITY_REACH[item.ability]!
  if (end === 'to') return { ...item, to: clampTarget(map, spec, item.from, point) }
  if (!onFloor(map, point)) return item
  return { ...item, from: point, to: clampTarget(map, spec, point, item.to) }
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
