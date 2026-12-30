import type { CounterPlan } from '../../data/counter.ts'
import { shownTools } from '../../data/counter.ts'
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
    ...(plan.route === 'through' ? [...shownTools(plan).map((t) => t.from), ...(plan.smoke === null ? [] : [plan.smoke.center])] : []),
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

/** The words next to the ring, such as "GO A", with the number of their step. Measured from the middle of the ring, before the marks are scaled. */
export interface GoalLabel {
  readonly text: string
  readonly x: number
  readonly y: number
  readonly anchor: 'start' | 'middle' | 'end'
  /** Middle of the step number, left of the words. */
  readonly badge: Vec2
  readonly box: Edges
}

export const GOAL_FONT = 20
/** Room for the step number. */
const BADGE = 27

const touch = (a: Edges, b: Edges) => a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom

/** The space one mark takes, `k` times as big as its numbers, around a point of the map. */
const spaceAt = (at: Vec2, k: number, left: number, top: number, right: number, bottom: number): Edges =>
  ({ left: at.x - left * k, top: at.y - top * k, right: at.x + right * k, bottom: at.y + bottom * k })
const inside = (r: Edges, box: PlanBox) => r.left >= box.x && r.right <= box.x + box.size && r.top >= box.y && r.bottom <= box.y + box.size

/** The enemy's icon, and their name under it. */
function habitSpace(plan: CounterPlan, k: number): readonly Edges[] {
  const name = plan.kind === 'site' ? 30 : Math.max(32, plan.player.length * 5.5)
  return [spaceAt(plan.at, k, 32, 32, 34, 32), spaceAt(plan.at, k, name, 0, name, plan.kind === 'site' ? 32 : 56)]
}
const toolSpace = (at: Vec2, k: number) => spaceAt(at, k, 32, 28, 30, 29)
function smokeSpace(plan: CounterPlan): readonly Edges[] {
  const smoke = plan.route === 'through' ? plan.smoke : null
  return smoke === null ? [] : [spaceAt(smoke.center, 1, smoke.radius, smoke.radius, smoke.radius, smoke.radius)]
}

/**
 * Where our skill icons are drawn. That is where the pros stood, or the closest
 * free place when the icon would cover the enemy there. A still picture keeps
 * them out of the smoke too. On the other map the smoke moves, and they stay.
 */
export function toolPoints(plan: CounterPlan, k: number, box?: PlanBox): readonly Vec2[] {
  const taken = [...habitSpace(plan, k), ...(box === undefined ? [] : smokeSpace(plan))]
  return shownTools(plan).map(({ from }) => {
    const tries = [from, ...[20, 35, 50, 65, 80, 100, 120, 140].flatMap((far) => Array.from({ length: 16 }, (_, i) => (
      { x: from.x + far * k * Math.cos((i * Math.PI) / 8), y: from.y + far * k * Math.sin((i * Math.PI) / 8) }
    )))]
    const at = tries.find((p) => {
      const r = toolSpace(p, k)
      return (box === undefined || inside(r, box)) && !taken.some((t) => touch(r, t))
    }) ?? from
    taken.push(toolSpace(at, k))
    return at
  })
}

export const PLACE_FONT = 15

export interface PlaceName {
  readonly text: string
  readonly at: Vec2
  readonly ours: boolean
  readonly box: Edges
}

/** The places the steps talk about, next to their marks. Left out where there is no free room. */
export function placeNames(plan: CounterPlan, map: MapTactics, k: number, box: PlanBox): readonly PlaceName[] {
  const goal = goalOf(plan, map)
  const tools = toolPoints(plan, k, box)
  const marks = [...habitSpace(plan, k), ...smokeSpace(plan), ...tools.map((t) => toolSpace(t, k))]
  if (goal !== null) {
    const r = goalLabel(plan, goal, k, box).box
    marks.push(spaceAt(goal.at, k, -r.left, -r.top, r.right, r.bottom))
  }
  const out: PlaceName[] = []
  const add = (text: string, mark: Vec2, below: number, ours: boolean) => {
    if (out.some((o) => o.text === text)) return
    const half = (text.length * PLACE_FONT * 0.62) / 2
    const spots = [[0, below], [0, -38], [half + 38, 5], [-half - 38, 5], [half, below], [-half, below], [half, -38], [-half, -38]] as const
    for (const [x, y] of spots) {
      const at = { x: mark.x + x * k, y: mark.y + y * k }
      const r = spaceAt(at, k, half, PLACE_FONT * 0.85, half, 4)
      if (!inside(r, box) || marks.some((m) => touch(r, m))) continue
      marks.push(r)
      out.push({ text, at, ours, box: r })
      return
    }
  }
  // The ring already names the site.
  if (plan.kind !== 'site') add(plan.place, plan.at, 70, false)
  shownTools(plan).forEach((t, i) => add(t.place, tools[i]!, 43, true))
  return out
}

/** Everything the words must stay clear of, measured the same way. */
export function goalObstacles(plan: CounterPlan, goal: Vec2, k: number, box?: PlanBox): readonly Edges[] {
  return [...habitSpace(plan, k), ...toolPoints(plan, k, box).map((t) => toolSpace(t, k)), ...smokeSpace(plan)].map((r) => ({
    left: (r.left - goal.x) / k, top: (r.top - goal.y) / k, right: (r.right - goal.x) / k, bottom: (r.bottom - goal.y) / k,
  }))
}

/**
 * Puts the words on the side away from the habit. In a still picture with a
 * `box`, they go to another side when that one is cut off or covers a mark.
 */
export function goalLabel(plan: CounterPlan, goal: { readonly site: string; readonly at: Vec2 }, k: number, box?: PlanBox): GoalLabel {
  const text = `${plan.side === 'defense' ? 'GO' : 'HOLD'} ${goal.site}`
  const words = text.length * GOAL_FONT * 0.72
  const width = words + BADGE
  const beside = (sign: 1 | -1): GoalLabel => ({
    text, x: sign === 1 ? 56 + BADGE : -56, y: 7, anchor: sign === 1 ? 'start' : 'end',
    badge: { x: sign === 1 ? 67 : -71 - text.length * GOAL_FONT * 0.62, y: 0 },
    box: { left: sign === 1 ? 53 : -56 - width, right: sign === 1 ? 56 + width : -53, top: -11, bottom: 12 },
  })
  const middle = (y: number, x = 0): GoalLabel => ({ text, x: x + BADGE / 2, y, anchor: 'middle', badge: { x: x - width / 2 + 11, y: y - 7 }, box: { left: x - width / 2, right: x + width / 2, top: y - 18, bottom: y + 6 } })
  const away = plan.at.x > goal.at.x ? -1 : 1
  const first = beside(away)
  if (box === undefined) return first
  const marks = goalObstacles(plan, goal.at, k, box)
  const seen = (r: Edges) => goal.at.x + r.left * k >= box.x && goal.at.x + r.right * k <= box.x + box.size
    && goal.at.y + r.top * k >= box.y && goal.at.y + r.bottom * k <= box.y + box.size
  const clear = (r: Edges) => marks.every((m) => r.right <= m.left || r.left >= m.right || r.bottom <= m.top || r.top >= m.bottom)
  const places = [first, middle(72), middle(-57), beside(away === 1 ? -1 : 1), ...[1, -1].flatMap((sign) => [middle(66, 45 * away * sign), middle(-51, 45 * away * sign)])]
  // Words that are cut off are worse than words that touch a mark.
  return places.find((p) => seen(p.box) && clear(p.box)) ?? places.find((p) => seen(p.box)) ?? first
}
