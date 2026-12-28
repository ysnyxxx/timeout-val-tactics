import type { CounterPlan } from '../../data/counter.ts'
import type { MapTactics } from '../../data/tactics.ts'
import type { Vec2 } from '../../types/tactics.ts'

/** Where the round goes: a ring on the plant area. */
export function goalOf(plan: CounterPlan, map: MapTactics): { readonly site: string; readonly at: Vec2 } | null {
  const site = plan.route === 'around' && plan.side === 'defense' ? plan.other : plan.near
  const place = site === null ? undefined : map.places.find((p) => p.name === `${site.toUpperCase()} Site`)
  return place === undefined ? null : { site: site!.toUpperCase(), at: place.position }
}

/** A square around everything the plan shows. */
export function planBox(plan: CounterPlan, map: MapTactics): { readonly x: number; readonly y: number; readonly size: number } {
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
