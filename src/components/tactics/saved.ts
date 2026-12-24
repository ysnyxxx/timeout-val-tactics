import { ABILITY_REACH, choices } from '../../data/abilityReach.ts'
import { AGENT_SKILLS } from '../../data/agentSkills.ts'
import { ROSTER_SIZE, TACTIC_MAPS } from '../../data/tactics.ts'
import type { Side, Vec2 } from '../../types/tactics.ts'
import type { Board, Mark } from './board.ts'
import { isEffect, MARK_COLORS } from './board.ts'
import type { PlanItem } from './plan.ts'

/** What this browser remembers between visits. Boards are keyed by map and side. */
export interface Saved {
  readonly mapId: string
  readonly roster: readonly string[] | null
  readonly showPros: boolean
  readonly showEnemies: boolean
  readonly boards: Readonly<Record<string, Board>>
}

const KEY = 'timeout-tactics-1'

type Loose = Readonly<Record<string, unknown>>
const isObject = (v: unknown): v is Loose => typeof v === 'object' && v !== null && !Array.isArray(v)
const isPoint = (v: unknown): v is Vec2 => isObject(v) && Number.isFinite(v.x) && Number.isFinite(v.y)
const isAgent = (v: unknown): v is string => typeof v === 'string' && Object.hasOwn(AGENT_SKILLS, v)
const list = (v: unknown): readonly unknown[] => (Array.isArray(v) ? v : [])

function isMark(v: unknown): v is Mark {
  if (!isObject(v) || typeof v.id !== 'string') return false
  if (v.color !== undefined && !(typeof v.color === 'string' && Object.hasOwn(MARK_COLORS, v.color))) return false
  if (v.kind === 'line') {
    return typeof v.arrow === 'boolean' && typeof v.dashed === 'boolean' &&
      (v.wall === undefined || typeof v.wall === 'boolean') &&
      list(v.points).length > 1 && list(v.points).every(isPoint)
  }
  if (v.kind === 'effect') return isEffect(v.effect) && isPoint(v.at)
  if (v.kind === 'enemy' || v.kind === 'ally') return isAgent(v.agent) && isPoint(v.at)
  return (v.kind === 'kill' || v.kind === 'cross') && isPoint(v.at)
}

function isPlanItem(v: unknown): v is PlanItem {
  if (!isObject(v) || typeof v.id !== 'string' || !isAgent(v.agent)) return false
  if (typeof v.ability !== 'string' || !AGENT_SKILLS[v.agent]!.includes(v.ability)) return false
  const options = Math.max(1, choices(ABILITY_REACH[v.ability]!).length)
  return isPoint(v.from) && isPoint(v.to) && Number.isFinite(v.bend) &&
    Number.isInteger(v.choice) && (v.choice as number) >= 0 && (v.choice as number) < options
}

/** Reads saved text. Anything this version doesn't know is left out, so an old save never breaks the app. */
export function readSaved(text: string | null): Saved | null {
  if (text === null) return null
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return null
  }
  if (!isObject(data)) return null
  const boards: Record<string, Board> = {}
  for (const [key, board] of Object.entries(isObject(data.boards) ? data.boards : {})) {
    if (!isObject(board)) continue
    const marks = list(board.marks).filter(isMark)
    const has = (kind: Mark['kind'], id: unknown) => id === undefined || marks.some((mark) => mark.kind === kind && mark.id === id)
    const plan = list(board.plan).filter(isPlanItem).filter((item) => has('enemy', item.enemy) && has('ally', item.ally))
    boards[key] = { plan, marks }
  }
  const known = TACTIC_MAPS.some((m) => m.id === data.mapId && m.load !== null)
  return {
    mapId: known ? (data.mapId as string) : 'haven',
    roster: Array.isArray(data.roster) ? [...new Set(data.roster.filter(isAgent))].slice(0, ROSTER_SIZE) : null,
    showPros: data.showPros !== false,
    showEnemies: data.showEnemies !== false,
    boards,
  }
}

/** A plan someone shared: one map and side. */
export interface SharedPlan {
  readonly side: Side
  readonly saved: Saved
}

export const boardKey = (mapId: string, side: Side) => `${mapId}-${side}`

/** Reads a plan from a link with the same checks as a save, since anyone can make one. */
export function readShared(text: string | null): SharedPlan | null {
  const saved = readSaved(text)
  if (text === null || saved === null) return null
  const { mapId, side } = JSON.parse(text) as Loose
  // A map this version doesn't have would open as an empty plan on another map.
  if (mapId !== saved.mapId || (side !== 'attack' && side !== 'defense')) return null
  const key = boardKey(saved.mapId, side)
  return { side, saved: { ...saved, boards: { [key]: saved.boards[key] ?? { plan: [], marks: [] } } } }
}

export function writeShared({ side, saved }: SharedPlan): string {
  return JSON.stringify({ ...(JSON.parse(writeSaved(saved)) as Loose), side })
}

/** Your own save with the shared plan put in. Your other maps stay as they are. */
export function keepShared(own: Saved | null, { saved }: SharedPlan): Saved {
  return { ...saved, boards: { ...own?.boards, ...saved.boards } }
}

/** The text to save. Undo steps and empty maps are not kept. */
export function writeSaved({ boards, ...rest }: Saved): string {
  const kept = Object.entries(boards)
    .filter(([, { plan, marks }]) => plan.length + marks.length > 0)
    .map(([key, { plan, marks }]) => [key, { plan, marks }])
  return JSON.stringify({ ...rest, boards: Object.fromEntries(kept) })
}

// Storage can be switched off or full. The app then works the same, without remembering.
export function loadSaved(): Saved | null {
  try {
    return readSaved(localStorage.getItem(KEY))
  } catch {
    return null
  }
}

export function storeSaved(saved: Saved): void {
  try {
    localStorage.setItem(KEY, writeSaved(saved))
  } catch {
    /* Not saved. */
  }
}
