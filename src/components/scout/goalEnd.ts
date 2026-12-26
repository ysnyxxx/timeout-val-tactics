import { ABILITY_REACH } from '../../data/abilityReach.ts'
import { placeAt } from '../../data/mapAreas.ts'
import type { SkillGoal } from '../../data/skillGoals.ts'
import type { MapTactics } from '../../data/tactics.ts'
import { cast } from '../../engine/cast.ts'
import type { ReachMap } from '../../engine/reach.ts'
import { angleTo, onFloor, step } from '../../engine/reach.ts'
import type { Vec2 } from '../../types/tactics.ts'

/** How far a line runs when only the direction is known. */
const WAY_M = 16

/** A point in the direction the player looked. */
export const wayPoint = (goal: SkillGoal, metre: number) => step(goal.from, angleTo(goal.from, goal.to), WAY_M * metre)

/** The skill as used, with its end as far away as it reaches. */
export function fullUse(goal: SkillGoal, metre: number) {
  const far = Math.max(1, ABILITY_REACH[goal.ability]!.range) * metre
  return { from: goal.from, choice: 0, bend: 0, to: step(goal.from, angleTo(goal.from, goal.to), far) }
}

/** Where a goal ends on the map, or null when only the direction is known. */
export function goalEnd(goal: SkillGoal, reach: ReachMap): Vec2 | null {
  if (goal.kind === 'way') return null
  if (goal.kind === 'spot') return goal.to
  const shown = cast(reach, goal.ability, ABILITY_REACH[goal.ability]!, fullUse(goal, reach.metre))
  return shown.end === null ? null : shown.line.at(-1)!
}

export function goalText(goal: SkillGoal, map: MapTactics, reach: ReachMap): string {
  const end = goalEnd(goal, reach)
  const to = placeAt(map.areas, map.geometry, end ?? wayPoint(goal, reach.metre))
  if (end === null || !onFloor(reach, end)) return to === goal.place ? `${goal.place}, end not clear` : `${goal.place}, toward ${to}`
  return to === goal.place ? `Inside ${to}` : `${goal.place} to ${to}`
}
