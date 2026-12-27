/** The drawing on the map as the AI gets it: names of places instead of points. */
import type { Drawing, Drawn } from '../../coach/drawing.ts'
import { DRAWN_MAX, WAY_MAX } from '../../coach/drawing.ts'
import { placeAt } from '../../data/mapAreas.ts'
import type { MapTactics } from '../../data/tactics.ts'
import { distance } from '../../engine/reach.ts'
import type { Side, Vec2 } from '../../types/tactics.ts'
import type { AgentMark, Board, LineMark } from '../tactics/board.ts'
import { isAgentMark } from '../tactics/board.ts'

/** An arrow that starts this close to an agent is where that agent goes. */
const STARTS_AT_M = 6
/** How often a line is looked at, so it does not jump over a place. */
const STEP_M = 2

/** Points along a line, close together. */
function along(points: readonly Vec2[], step: number): readonly Vec2[] {
  return points.flatMap((p, i) => {
    const next = points[i + 1]
    if (next === undefined) return [p]
    const n = Math.max(1, Math.ceil(distance(p, next) / step))
    return Array.from({ length: n }, (_, k) => ({ x: p.x + ((next.x - p.x) * k) / n, y: p.y + ((next.y - p.y) * k) / n }))
  })
}

/** Null when nothing is on the map. */
export function drawingOf(board: Board, map: MapTactics, side: Side): Drawing | null {
  const metre = map.geometry.unitsPerMeter
  const at = (point: Vec2) => placeAt(map.areas, map.geometry, point)
  const agents = board.marks.filter(isAgentMark)
  const agent = (mark: AgentMark): Drawn => {
    const place = at(mark.at)
    // The spawns are on no part of the map yet.
    const lane = place.endsWith('spawn') ? null : (map.places.find((p) => p.name === place)?.site ?? null)
    return { kind: 'agent', ours: mark.kind === 'ally', agent: mark.agent, at: place, lane }
  }
  const line = (mark: LineMark): Drawn => {
    const places = along(mark.points, STEP_M * metre).map(at).filter((place, i, all) => place !== all[i - 1])
    const start = mark.points[0]!
    const near = mark.arrow ? agents.filter((a) => distance(a.at, start) <= STARTS_AT_M * metre).sort((a, b) => distance(a.at, start) - distance(b.at, start))[0] : undefined
    return {
      kind: 'line', look: mark.wall ? 'wall' : !mark.arrow ? 'line' : mark.dashed ? 'walk' : 'go',
      // The end matters more than the last bends before it.
      way: places.length <= WAY_MAX ? places : [...places.slice(0, WAY_MAX - 1), places.at(-1)!],
      by: near === undefined ? null : { ours: near.kind === 'ally', agent: near.agent },
    }
  }
  const items: readonly Drawn[] = [
    ...agents.map(agent),
    ...board.plan.map((item): Drawn => ({ kind: 'skill', ours: item.enemy === undefined, agent: item.agent, skill: item.ability, from: at(item.from), to: at(item.to) })),
    ...board.marks.flatMap((mark): readonly Drawn[] => {
      if (isAgentMark(mark)) return []
      if (mark.kind === 'line') return [line(mark)]
      return [mark.kind === 'effect' ? { kind: 'effect', effect: mark.effect, at: at(mark.at) } : { kind: mark.kind, at: at(mark.at) }]
    }),
  ]
  return items.length === 0 ? null : { side, items: items.slice(0, DRAWN_MAX) }
}

const some = (n: number, one: string, more = `${one}s`) => (n === 0 ? [] : [`${n} ${n === 1 ? one : more}`])

/** "3 agents, 2 skills and 1 line", so it is clear what the AI sees. */
export function drawingText({ items }: Drawing): string {
  const count = (...kinds: readonly Drawn['kind'][]) => items.filter((d) => kinds.includes(d.kind)).length
  const parts = [...some(count('agent'), 'agent'), ...some(count('skill', 'effect'), 'skill'), ...some(count('line'), 'line'), ...some(count('kill', 'cross'), 'mark')]
  return parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`
}
