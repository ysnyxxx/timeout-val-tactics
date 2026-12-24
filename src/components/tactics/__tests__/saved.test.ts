import { describe, expect, it } from 'vitest'

import type { Mark } from '../board.ts'
import type { PlanItem } from '../plan.ts'
import type { Saved } from '../saved.ts'
import { keepShared, loadSaved, readSaved, readShared, storeSaved, writeSaved, writeShared } from '../saved.ts'

const at = { x: 1, y: 2 }
const marks: readonly Mark[] = [
  { id: 'e', kind: 'enemy', agent: 'sova', at },
  { id: 'k', kind: 'kill', at },
  { id: 'l', kind: 'line', arrow: true, dashed: true, points: [at, { x: 5, y: 6 }] },
]
const item: PlanItem = { id: 'p', agent: 'kay/o', ability: 'flash-drive', from: at, to: { x: 9, y: 9 }, choice: 2, bend: 0 }
const theirs: PlanItem = { ...item, id: 'q', agent: 'sova', ability: 'recon-bolt', choice: 0, enemy: 'e' }
const saved: Saved = { mapId: 'bind', roster: ['kay/o'], showPros: false, showEnemies: false, boards: { 'bind-attack': { marks, plan: [item, theirs] } } }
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
    expect(readSaved('{}')).toEqual({ mapId: 'haven', roster: null, showPros: true, showEnemies: true, boards: {} })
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

describe('shared plans', () => {
  const text = writeShared({ side: 'attack', saved })

  it('come back the same', () => {
    expect(readShared(text)).toEqual({ side: 'attack', saved })
  })

  it('hold one map and side only', () => {
    const more = JSON.stringify({ ...JSON.parse(text), boards: { ...saved.boards, 'haven-attack': { plan: [], marks } } })
    expect(Object.keys(readShared(more)!.saved.boards)).toEqual(['bind-attack'])
  })

  it('are refused when the map or side is unknown', () => {
    for (const part of [{ mapId: 'summit' }, { side: 'both' }]) {
      expect(readShared(JSON.stringify({ ...JSON.parse(text), ...part }))).toBeNull()
    }
    for (const bad of [null, '', '[]']) expect(readShared(bad)).toBeNull()
  })

  it('replace only the same map and side when kept', () => {
    const mine = { plan: [], marks: [marks[1]!] }
    const own: Saved = { ...saved, mapId: 'haven', boards: { 'bind-attack': mine, 'haven-attack': mine } }
    expect(keepShared(own, { side: 'attack', saved })).toEqual({ ...saved, boards: { ...saved.boards, 'haven-attack': mine } })
    expect(keepShared(null, { side: 'attack', saved })).toEqual(saved)
  })
})

it('keeps your own agents and their skills, but not skills of a missing agent', () => {
  const ally = { id: 'a', kind: 'ally', agent: 'kay/o', at: { x: 1, y: 2 } }
  const skill = { id: 's', agent: 'kay/o', ability: 'zero-point', from: { x: 1, y: 2 }, to: { x: 3, y: 4 }, choice: 0, bend: 0, ally: 'a' }
  const read = (marks: unknown[]) => readSaved(JSON.stringify({ mapId: 'bind', boards: { 'bind-attack': { plan: [skill], marks } } }))!.boards['bind-attack']
  expect(read([ally])).toEqual({ plan: [skill], marks: [ally] })
  expect(read([])).toEqual({ plan: [], marks: [] })
  expect(read([{ ...ally, kind: 'enemy' }])!.plan).toEqual([])
})

it('keeps line colors, enemy walls and enemy skills, and drops ones it does not know', () => {
  const read = (marks: unknown[]) => readSaved(JSON.stringify({ mapId: 'bind', boards: { 'bind-attack': { plan: [], marks } } }))!.boards['bind-attack']!.marks
  const line = { id: 'l', kind: 'line', arrow: true, dashed: false, points: [{ x: 1, y: 2 }, { x: 3, y: 4 }] }
  const smoke = { id: 's', kind: 'effect', effect: 'smoke', at: { x: 1, y: 2 } }
  const good = [line, { ...line, id: 'r', color: 'red' }, { ...line, id: 'w', arrow: false, wall: true }, smoke, { ...smoke, id: 'p', color: 'pink' }]
  expect(read(good)).toEqual(good)
  expect(read([{ ...line, color: 'url(x)' }, { ...line, wall: 1 }, { ...smoke, effect: 'nuke' }, { ...smoke, at: null }, { ...smoke, color: 'url(x)' }])).toEqual([])
})
