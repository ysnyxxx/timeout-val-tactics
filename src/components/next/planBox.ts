import type { CounterPlan } from '../../data/counter.ts'
import type { MapTactics } from '../../data/tactics.ts'
import type { Vec2 } from '../../types/tactics.ts'

/** Where the round goes: a ring on the plant area. */
export function goalOf(plan: CounterPlan, map: MapTactics): { readonly site: string; readonly at: Vec2 } | null {
  const site = plan.route === 'around' && plan.side === 'defense' ? plan.other : plan.near
  const place = site === null ? undefined : map.places.find((p) => p.name === `${site.toUpperCase()} Site`)
  return place === undefined ? null : { site: site!.toUpperCase(), at: place.position }
}

export interface PlanBox {
  readonly x: number
  readonly y: number
  readonly size: number
}

/** A square around everything the plan shows. */
export function planBox(plan: CounterPlan, map: MapTactics): PlanBox {
  const goal = goalOf(plan, map)
  const at = [
    plan.at, ...(goal === null ? [] : [goal.at]),
    ...(plan.route === 'through' ? [...plan.tools.slice(0, plan.smoke === null ? 2 : 1).map((t) => t.from), ...(plan.smoke === null ? [] : [plan.smoke.center])] : []),
  ]
  const xs = at.map((p) => p.x)
  const ys = at.map((p) => p.y)
  const size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), 260) + 170
  return { x: (Math.min(...xs) + Math.max(...xs) - size) / 2, y: (Math.min(...ys) + Math.max(...ys) - size) / 2, size }
}

interface Edges {
  readonly left: number
  readonly top: number
  readonly right: number
  readonly bottom: number
}

/** The words next to the ring, such as "GO A". Measured from the middle of the ring, before the marks are scaled. */
export interface GoalLabel {
  readonly text: string
  readonly x: number
  readonly y: number
  readonly anchor: 'start' | 'middle' | 'end'
  readonly box: Edges
}

export const GOAL_FONT = 20

/** Everything the words must stay clear of, measured the same way. */
export function goalObstacles(plan: CounterPlan, goal: Vec2, k: number): readonly Edges[] {
  const around = (at: Vec2, left: number, top: number, right: number, bottom: number): Edges => {
    const x = (at.x - goal.x) / k
    const y = (at.y - goal.y) / k
    return { left: x - left, top: y - top, right: x + right, bottom: y + bottom }
  }
  const name = plan.kind === 'site' ? 30 : Math.max(32, plan.player.length * 5.5)
  const target = [around(plan.at, 32, 32, 34, 32), around(plan.at, name, 0, name, plan.kind === 'site' ? 32 : 56)]
  if (plan.route !== 'through') return target
  const tools = plan.smoke === null ? plan.tools : plan.tools.slice(0, 1)
  const smoke = plan.smoke === null ? null : plan.smoke.radius / k
  return [
    ...target,
    ...tools.map((t) => around(t.from, 32, 28, 30, 29)),
    ...(smoke === null ? [] : [around(plan.smoke!.center, smoke, smoke, smoke, smoke)]),
  ]
}

/**
 * Puts the words on the side away from the habit. In a still picture with a
 * `box`, they go to another side when that one is cut off or covers a mark.
 */
export function goalLabel(plan: CounterPlan, goal: { readonly site: string; readonly at: Vec2 }, k: number, box?: PlanBox): GoalLabel {
  const text = `${plan.side === 'defense' ? 'GO' : 'HOLD'} ${goal.site}`
  const width = text.length * GOAL_FONT * 0.72
  const beside = (sign: 1 | -1): GoalLabel => ({
    text, x: 56 * sign, y: 7, anchor: sign === 1 ? 'start' : 'end',
    box: { left: sign === 1 ? 53 : -56 - width, right: sign === 1 ? 56 + width : -53, top: -11, bottom: 12 },
  })
  const middle = (y: number, x = 0): GoalLabel => ({ text, x, y, anchor: 'middle', box: { left: x - width / 2, right: x + width / 2, top: y - 18, bottom: y + 5 } })
  const away = plan.at.x > goal.at.x ? -1 : 1
  const first = beside(away)
  if (box === undefined) return first
  const marks = goalObstacles(plan, goal.at, k)
  const seen = (r: Edges) => goal.at.x + r.left * k >= box.x && goal.at.x + r.right * k <= box.x + box.size
    && goal.at.y + r.top * k >= box.y && goal.at.y + r.bottom * k <= box.y + box.size
  const clear = (r: Edges) => marks.every((m) => r.right <= m.left || r.left >= m.right || r.bottom <= m.top || r.top >= m.bottom)
  const places = [first, middle(72), middle(-57), beside(away === 1 ? -1 : 1), ...[1, -1].flatMap((sign) => [middle(66, 45 * away * sign), middle(-51, 45 * away * sign)])]
  // Words that are cut off are worse than words that touch a mark.
  return places.find((p) => seen(p.box) && clear(p.box)) ?? places.find((p) => seen(p.box)) ?? first
}
