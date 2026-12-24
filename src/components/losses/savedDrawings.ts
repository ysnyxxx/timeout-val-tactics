import type { Board } from '../tactics/board.ts'
import { readSaved, writeSaved } from '../tactics/saved.ts'

const KEY = 'timeout-losses-1'

/** Drawings on lost maps, by loss and side. They get the same checks as the plans in Agent tactics. */
export function loadDrawings(): Readonly<Record<string, Board>> {
  // Storage can be switched off or full. The app then works the same, without remembering.
  try {
    return readSaved(localStorage.getItem(KEY))?.boards ?? {}
  } catch {
    return {}
  }
}

export function storeDrawings(boards: Readonly<Record<string, Board>>): void {
  try {
    localStorage.setItem(KEY, writeSaved({ mapId: '', roster: null, showPros: true, showEnemies: true, boards }))
  } catch {
    /* Not saved. */
  }
}
