import { describe, expect, it } from 'vitest'

import type { Mark } from '../board.ts'
import type { PlanItem } from '../plan.ts'
import type { Saved } from '../saved.ts'
import { loadSaved, readSaved, storeSaved, writeSaved } from '../saved.ts'

const at = { x: 1, y: 2 }
const marks: readonly Mark[] = [
  { id: 'e', kind: 'enemy', agent: 'sova', at },
  { id: 'k', kind: 'kill', at },
  { id: 'l', kind: 'line', arrow: true, dashed: true, points: [at, { x: 5, y: 6 }] },
]
const item: PlanItem = { id: 'p', agent: 'kay/o', ability: 'flash-drive', from: at, to: { x: 9, y: 9 }, choice: 2, bend: 0 }
const theirs: PlanItem = { ...item, id: 'q', agent: 'sova', ability: 'recon-bolt', choice: 0, enemy: 'e' }
const saved: Saved = { mapId: 'bind', roster: ['kay/o'], showPros: false, boards: { 'bind-attack': { marks, plan: [item, theirs] } } }
const board = (part: object) => readSaved(JSON.stringify({ ...saved, boards: { a: { marks, plan: [], ...part } } }))!.boards.a!

describe('saved plans', () => {
  it('come back the same', () => {
    expect(readSaved(writeSaved(saved))).toEqual(saved)
  })

  it('leave out undo steps and empty maps', () => {
    const past = { plan: [], marks: [], past: [{ plan: [item], marks: [] }] }
    const text = writeSaved({ ...saved, boards: { empty: past, full: { ...past, marks } } })
    expect(text).not.toContain('past')
    expect(Object.keys(readSaved(text)!.boards)).toEqual(['full'])
  })

  it('start fresh when the save is missing or broken', () => {
    for (const text of [null, '', '{', 'null', '[]', '7']) expect(readSaved(text)).toBeNull()
    expect(readSaved('{}')).toEqual({ mapId: 'haven', roster: null, showPros: true, boards: {} })
  })

  it('drop only the parts that make no sense', () => {
    const bad = [{ ...item, agent: 'nobody' }, { ...item, ability: 'recon-bolt' }, { ...item, choice: 99 }, { ...item, to: null }, { ...item, enemy: 'gone' }]
    expect(board({ plan: [...bad, item] }).plan).toEqual([item])
    expect(board({ marks: [{ id: 'x', kind: 'star', at }, { id: 'y', kind: 'line', points: [at] }, 5, marks[1]] }).marks).toEqual([marks[1]])
    expect(readSaved(JSON.stringify({ ...saved, mapId: 'summit', roster: ['sova', 'sova', 'toString'] }))).toMatchObject({ mapId: 'haven', roster: ['sova'] })
  })

  it('does not fail without browser storage', () => {
    expect(loadSaved()).toBeNull()
    expect(() => storeSaved(saved)).not.toThrow()
  })
})
