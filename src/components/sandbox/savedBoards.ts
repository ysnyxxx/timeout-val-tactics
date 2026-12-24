import type { Side } from '../../types/tactics.ts'
import { MAP_IDS } from '../../data/allMaps.ts'
import type { Board } from '../tactics/board.ts'
import { readSaved, writeSaved } from '../tactics/saved.ts'

const KEY = 'timeout-sandbox-1'
/** The first version kept one drawing for each lost map and side, such as "2843069-pearl-attack". */
const OLD_KEY = 'timeout-losses-1'

/** What the Sandbox remembers between visits. There is one board for each map. */
export interface SavedSandbox {
  readonly mapId: string
  readonly side: Side
  /** The lost matches layer is on. */
  readonly losses: boolean
  readonly boards: Readonly<Record<string, Board>>
}

const START: SavedSandbox = { mapId: 'ascent', side: 'attack', losses: false, boards: {} }

/** Drawings of the first version, put together on one board for each map. */
export function readOld(text: string | null): Readonly<Record<string, Board>> {
  const boards: Record<string, Board> = {}
  for (const [key, board] of Object.entries(readSaved(text)?.boards ?? {})) {
    const id = key.split('-')[1]
    if (id === undefined || !MAP_IDS.includes(id)) continue
    const there = boards[id] ?? { plan: [], marks: [] }
    boards[id] = { plan: [...there.plan, ...board.plan], marks: [...there.marks, ...board.marks] }
  }
  return boards
}

/** Reads saved text. The boards get the same checks as the plans in Agent tactics. */
export function readSandbox(text: string | null): SavedSandbox | null {
  const checked = readSaved(text)
  if (text === null || checked === null) return null
  const { mapId, side, losses } = JSON.parse(text) as Record<string, unknown>
  return {
    mapId: typeof mapId === 'string' && MAP_IDS.includes(mapId) ? mapId : START.mapId,
    side: side === 'defense' ? 'defense' : 'attack',
    losses: losses === true,
    boards: checked.boards,
  }
}

// Storage can be switched off or full. The app then works the same, without remembering.
export function loadSandbox(): SavedSandbox {
  try {
    return readSandbox(localStorage.getItem(KEY)) ?? { ...START, boards: readOld(localStorage.getItem(OLD_KEY)) }
  } catch {
    return START
  }
}

export function storeSandbox({ boards, ...rest }: SavedSandbox): void {
  try {
    const { boards: kept } = JSON.parse(writeSaved({ mapId: '', roster: null, showPros: true, showEnemies: true, boards })) as SavedSandbox
    localStorage.setItem(KEY, JSON.stringify({ ...rest, boards: kept }))
  } catch {
    /* Not saved. */
  }
}
