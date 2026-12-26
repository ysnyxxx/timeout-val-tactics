import { ABILITY_REACH } from '../../data/abilityReach.ts'
import { placeAt } from '../../data/mapAreas.ts'
import type { SkillGoal } from '../../data/skillGoals.ts'
import type { MapTactics } from '../../data/tactics.ts'
import { cast } from '../../engine/cast.ts'
import type { ReachMap } from '../../engine/reach.ts'
import { angleTo, distance, onFloor, step } from '../../engine/reach.ts'
import type { Vec2 } from '../../types/tactics.ts'

/** Players this close together share one picture. Positions are saved in whole metres. */
const SAME_START_M = 3
/** Two lines with both ends this close look like one. */
const SAME_LINE_M = 6

/** The skill as used, with its end as far away as it reaches. */
export function fullUse(goal: SkillGoal, metre: number) {
  const far = Math.max(1, ABILITY_REACH[goal.ability]!.range) * metre
  return { from: goal.from, choice: 0, bend: 0, to: step(goal.from, angleTo(goal.from, goal.to), far) }
}

/** Where a goal ends on the map, or null when a flash finds no wall to go through. */
export function goalEnd(goal: SkillGoal, reach: ReachMap): Vec2 | null {
  if (goal.kind === 'spot') return goal.to
  const shown = cast(reach, goal.ability, ABILITY_REACH[goal.ability]!, fullUse(goal, reach.metre))
  return shown.end === null ? null : shown.line.at(-1)!
}

const turn = (a: Vec2, b: Vec2, c: Vec2) => Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x))
const crosses = ([a, b]: readonly [Vec2, Vec2], [c, d]: readonly [Vec2, Vec2]) =>
  turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0

export interface GoalStart {
  readonly key: string
  readonly player: number
  readonly agent: string
  readonly place: string
  readonly at: Vec2
  /** What this player does from here. */
  readonly goals: readonly SkillGoal[]
}

/** The goals to draw: in order, without the ones whose line crosses or covers an earlier line. */
export function clearGoals(goals: readonly SkillGoal[], reach: ReachMap): readonly SkillGoal[] {
  const near = (a: Vec2, b: Vec2) => distance(a, b) <= SAME_LINE_M * reach.metre
  const lines: (readonly [Vec2, Vec2])[] = []
  return goals.filter((goal) => {
    const line = [goal.from, goalEnd(goal, reach)!] as const
    if (lines.some((other) => crosses(line, other) || (near(line[0], other[0]) && near(line[1], other[1])))) return false
    lines.push(line)
    return true
  })
}

/** Where the players of these goals stand, once for each player and spot. */
export function goalStarts(goals: readonly SkillGoal[], metre: number): readonly GoalStart[] {
  const starts: (GoalStart & { readonly goals: SkillGoal[] })[] = []
  for (const goal of goals) {
    const { key, player, agent, place, from } = goal
    const same = starts.find((s) => s.player === player && s.agent === agent && distance(s.at, from) <= SAME_START_M * metre)
    if (same === undefined) starts.push({ key, player, agent, place, at: from, goals: [goal] })
    else same.goals.push(goal)
  }
  return starts
}

export function goalText(goal: SkillGoal, map: MapTactics, reach: ReachMap): string {
  const end = goalEnd(goal, reach)!
  const to = placeAt(map.areas, map.geometry, end)
  return to === goal.place ? `inside ${to}` : `${goal.place} ${onFloor(reach, end) ? 'to' : 'toward'} ${to}`
}
