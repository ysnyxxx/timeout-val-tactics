import type { ReachMap } from '../../engine/reach.ts'
import { distance, onFloor } from '../../engine/reach.ts'
import type { Vec2 } from '../../types/tactics.ts'
import type { PlanItem } from './plan.ts'
import { movePlanItem, ownerOf } from './plan.ts'

/** The colours a drawing can have. Without one, lines are white and enemies red. */
export const MARK_COLORS = {
  white: '#ffffff', yellow: '#ffd43b', orange: '#ff9f43', red: '#ff5c69', pink: '#f783ff', blue: '#4dabf7', green: '#4ade80',
} as const
export type MarkColor = keyof typeof MARK_COLORS

interface Colored {
  /** Left out for the normal colour, as in older saves. */
  color?: MarkColor
}

/** The colour to store on a new mark. Null is the normal colour. */
export const tint = (color: MarkColor | null): Colored => (color === null ? {} : { color })
/** What to draw a mark with, or its normal colour. */
export const inkOf = (color: MarkColor | undefined, normal: string) => (color === undefined ? normal : MARK_COLORS[color])

/** A drawn path: a solid arrow to go, a dashed one to walk, a plain line, or an enemy wall. */
export interface LineMark extends Colored {
  readonly id: string
  readonly kind: 'line'
  readonly points: readonly Vec2[]
  readonly arrow: boolean
  readonly dashed: boolean
  /** An enemy skill that blocks the way, like a wall of smoke or fire. */
  readonly wall?: boolean
}

export interface StampMark extends Colored {
  readonly id: string
  readonly kind: 'kill' | 'cross'
  readonly at: Vec2
}

/** Enemy skills that can be put on the map without picking an agent. */
export type Effect = 'smoke' | 'fire' | 'flash' | 'stun' | 'slow' | 'reveal'

export interface EffectMark extends Colored {
  readonly id: string
  readonly kind: 'effect'
  readonly effect: Effect
  readonly at: Vec2
}

/** Radius in metres, taken from the most used skill of each kind. 0 = shown as an icon only. */
export const EFFECT_SIZES: Readonly<Record<Effect, number>> = {
  smoke: 4.1, fire: 4.5, flash: 0, stun: 5, slow: 6.5, reveal: 0,
}
export const isEffect = (v: unknown): v is Effect => typeof v === 'string' && Object.hasOwn(EFFECT_SIZES, v)

/** An agent, the user's own or an enemy. Only enemies can have another colour. Its skills are plan items whose `ally` or `enemy` is this mark's id. */
export interface AgentMark extends Colored {
  readonly id: string
  readonly kind: 'ally' | 'enemy'
  readonly agent: string
  readonly at: Vec2
}

export type Mark = LineMark | StampMark | EffectMark | AgentMark

/** The whole mark, or one end of a line. */
export type MarkPart = 'all' | 'start' | 'end'

export const isAgentMark = (mark: Mark): mark is AgentMark => mark.kind === 'ally' || mark.kind === 'enemy'

/** The same mark in another colour. The user's own agents keep theirs. */
export function recolor(mark: Mark, color: MarkColor | null): Mark {
  if (mark.kind === 'ally') return mark
  const next = { ...mark, ...tint(color) }
  if (color === null) delete next.color
  return next
}

/** The colour of the agent that a skill belongs to. */
export function colorOfOwner(marks: readonly Mark[], item: PlanItem): MarkColor | undefined {
  return item.enemy === undefined ? undefined : marks.find((mark) => mark.id === item.enemy)?.color
}

/** Everything the user put on one map and side. */
export interface Board {
  readonly plan: readonly PlanItem[]
  readonly marks: readonly Mark[]
}

export interface BoardState extends Board {
  /** Earlier boards, newest last, for undo. */
  readonly past: readonly Board[]
}

export const EMPTY_BOARD: BoardState = { plan: [], marks: [], past: [] }
const MOST_UNDOS = 50

/** The next board. `remember` is false while dragging, so undo jumps back to before the drag. */
export function changeBoard(state: BoardState, next: Board, remember: boolean): BoardState {
  if (next.plan === state.plan && next.marks === state.marks) return state
  const past = remember ? [...state.past.slice(1 - MOST_UNDOS), { plan: state.plan, marks: state.marks }] : state.past
  return { plan: next.plan, marks: next.marks, past }
}

export function undoBoard(state: BoardState): BoardState {
  const last = state.past.at(-1)
  return last === undefined ? state : { ...last, past: state.past.slice(0, -1) }
}

/** Removes a mark or a placed skill. An agent takes its skills along. */
export function removeFrom(board: Board, id: string): Board {
  return {
    plan: board.plan.filter((item) => item.id !== id && ownerOf(item) !== id),
    marks: board.marks.filter((mark) => mark.id !== id),
  }
}

/** Moves a mark. An agent stays on the floor, and its skills follow. */
export function moveMark(map: ReachMap, board: Board, id: string, part: MarkPart, to: Vec2, by: Vec2): Board {
  const mark = board.marks.find((m) => m.id === id)
  if (mark === undefined || (isAgentMark(mark) && !onFloor(map, to))) return board
  const moved: Mark =
    mark.kind !== 'line'
      ? { ...mark, at: to }
      : {
          ...mark,
          points: mark.points.map((p, i) => {
            if (part === 'all') return { x: p.x + by.x, y: p.y + by.y }
            return i === (part === 'start' ? 0 : mark.points.length - 1) ? to : p
          }),
        }
  return {
    marks: board.marks.map((m) => (m === mark ? moved : m)),
    plan:
      isAgentMark(mark) && board.plan.some((item) => ownerOf(item) === id)
        ? board.plan.map((item) => (ownerOf(item) === id ? movePlanItem(map, item, 'from', to) : item))
        : board.plan,
  }
}

/** Puts one of the user's agents on the map. Each has one marker, so a second drop moves it. */
export function putAlly(map: ReachMap, board: Board, id: string, agent: string, at: Vec2): Board {
  if (!onFloor(map, at)) return board
  const there = allyOf(board, agent)
  if (there !== undefined) return moveMark(map, board, there.id, 'all', at, at)
  return { ...board, marks: [...board.marks, { id, kind: 'ally', agent, at }] }
}

export const allyOf = (board: Board, agent: string) =>
  board.marks.find((mark) => mark.kind === 'ally' && mark.agent === agent)

/** Drops the user's agents that left the team, with their skills. Enemies stay. */
export function keepTeam(board: Board, roster: readonly string[]): Board {
  const plan = board.plan.filter((item) => item.enemy !== undefined || roster.includes(item.agent))
  const marks = board.marks.filter((mark) => mark.kind !== 'ally' || roster.includes(mark.agent))
  return plan.length === board.plan.length && marks.length === board.marks.length ? board : { plan, marks }
}

/** Fewer points for a hand-drawn path, never further than `slack` from the original. */
export function simplify(points: readonly Vec2[], slack: number): readonly Vec2[] {
  if (points.length < 3) return points
  const a = points[0]!
  const b = points.at(-1)!
  const length = distance(a, b)
  let far = 0
  let at = 0
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i]!
    const d = length < 1e-6 ? distance(a, p) : Math.abs((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / length
    if (d > far) {
      far = d
      at = i
    }
  }
  if (far <= slack) return [a, b]
  return [...simplify(points.slice(0, at + 1), slack).slice(0, -1), ...simplify(points.slice(at), slack)]
}

/** The path with rounded corners. */
export function linePath(points: readonly Vec2[]): string {
  const first = points[0]!
  const last = points.at(-1)!
  let d = `M${first.x} ${first.y}`
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i]!
    const q = points[i + 1]!
    // Turn within the last part of each stretch, so corners stay where they were drawn.
    const turn = (from: Vec2) => {
      const k = Math.min(0.5, 14 / Math.max(1, distance(p, from)))
      return `${p.x + (from.x - p.x) * k} ${p.y + (from.y - p.y) * k}`
    }
    d += `L${turn(points[i - 1]!)}Q${p.x} ${p.y} ${turn(q)}`
  }
  return `${d}L${last.x} ${last.y}`
}

/** The two strokes at the tip of an arrow. */
export function arrowHead(points: readonly Vec2[], size: number): string {
  const tip = points.at(-1)!
  const back = points.at(-2) ?? tip
  const a = Math.atan2(tip.y - back.y, tip.x - back.x)
  const wing = (turn: number) => `${tip.x - Math.cos(a + turn) * size} ${tip.y - Math.sin(a + turn) * size}`
  return `M${wing(0.55)}L${tip.x} ${tip.y}L${wing(-0.55)}`
}
