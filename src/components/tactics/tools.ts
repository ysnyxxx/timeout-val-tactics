import type { Effect, Mark, MarkColor } from './board.ts'
import { isEffect } from './board.ts'

/** What the next click or drag on the map does. */
export type Tool =
  | 'move' | 'go' | 'walk' | 'solid' | 'dashed' | 'wall' | 'kill' | 'cross' | Effect
  | { readonly enemy: string }
  | { readonly ally: string }

/** How each drawing tool's line looks. */
const LINE_TOOLS = {
  go: { arrow: true, dashed: false },
  walk: { arrow: true, dashed: true },
  solid: { arrow: false, dashed: false },
  dashed: { arrow: false, dashed: true },
  wall: { arrow: false, dashed: false, wall: true },
} as const

export interface LineLook {
  readonly arrow: boolean
  readonly dashed: boolean
  readonly wall?: boolean
  readonly color?: MarkColor
}

export const lineTool = (tool: Tool): LineLook | null =>
  typeof tool === 'string' && tool in LINE_TOOLS ? LINE_TOOLS[tool as keyof typeof LINE_TOOLS] : null

/** The enemy skill this tool puts down with a click. */
export const effectTool = (tool: Tool): Effect | null => (isEffect(tool) ? tool : null)

/** Ctrl+Z, or Cmd+Z on a Mac. Some typing languages hide the letter, so the key's place counts then. */
export const isUndoKey = (event: Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'metaKey' | 'shiftKey'>) =>
  (event.ctrlKey || event.metaKey) && !event.shiftKey &&
  (event.key.toLowerCase() === 'z' || (event.code === 'KeyZ' && !/^[a-z]$/i.test(event.key)))

/** The colour that the picked drawing has, or that the next one gets. Null when each skill has its own. */
export function colorInUse(tool: Tool, color: MarkColor | null, drawn: Mark | null): MarkColor | null {
  const picked = drawn === null ? color : (drawn.color ?? null)
  if (picked !== null) return picked
  const wall = drawn === null ? tool === 'wall' : drawn.kind === 'line' && drawn.wall === true
  if (wall) return 'red'
  if (drawn === null ? lineTool(tool) !== null : drawn.kind === 'line') return 'white'
  const red = drawn === null ? tool === 'kill' || tool === 'cross' || (typeof tool === 'object' && 'enemy' in tool) : drawn.kind !== 'effect'
  return red ? 'red' : null
}
