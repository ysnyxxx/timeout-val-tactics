import { describe, expect, it } from 'vitest'

import type { MapGeometry } from '../../../data/maps/types.ts'
import { reachMap } from '../../../engine/reach.ts'
import type { Board, BoardState, Mark } from '../board.ts'
import { arrowHead, changeBoard, EMPTY_BOARD, keepTeam, linePath, moveMark, putAlly, recolor, removeFrom, simplify, undoBoard } from '../board.ts'
import type { PlanItem } from '../plan.ts'
import { makePlanItem } from '../plan.ts'

/** One 50 m room; 10 units are 1 m. */
const room: MapGeometry = {
  scale: 1, offset: { x: 0, y: 0 }, unitsPerMeter: 10, gridToMap: [1, 0, 0, 0, 1, 0],
  floor: 'M0 0H500V500H0Z', sites: [], lines: '', thinLines: '', circles: [],
  walls: [[0, 0, 500, 0, 3], [500, 0, 500, 500, 3], [500, 500, 0, 500, 3], [0, 500, 0, 0, 3]],
}
const map = reachMap(room)
const enemy: Mark = { id: 'e', kind: 'enemy', agent: 'kay/o', at: { x: 250, y: 250 } }
const line: Mark = { id: 'l', kind: 'line', arrow: true, dashed: false, points: [{ x: 0, y: 0 }, { x: 50, y: 50 }, { x: 100, y: 0 }] }
const skill = (id: string, by?: string): PlanItem => {
  const item = makePlanItem(map, id, 'kay/o', 'zero-point', { x: 250, y: 250 }, 0)!
  return by === undefined ? item : { ...item, enemy: by }
}
const board: Board = { marks: [enemy, line], plan: [skill('mine'), skill('theirs', 'e')] }

describe('marks', () => {
  it('moves an enemy together with its own skills only', () => {
    const next = moveMark(map, board, 'e', 'all', { x: 200, y: 260 }, { x: -50, y: 10 })
    expect(next.marks[0]).toMatchObject({ at: { x: 200, y: 260 } })
    expect(next.plan.map((item) => item.from)).toEqual([{ x: 250, y: 250 }, { x: 200, y: 260 }])
  })

  it('keeps an enemy on the floor', () => {
    expect(moveMark(map, board, 'e', 'all', { x: 900, y: 250 }, { x: 650, y: 0 })).toBe(board)
  })

  it('moves a whole line or just one end', () => {
    const points = (part: 'all' | 'start' | 'end') => {
      const mark = moveMark(map, board, 'l', part, { x: 7, y: 8 }, { x: 1, y: 2 }).marks[1]!
      return mark.kind === 'line' ? mark.points : []
    }
    expect(points('all')).toEqual([{ x: 1, y: 2 }, { x: 51, y: 52 }, { x: 101, y: 2 }])
    expect(points('start')).toEqual([{ x: 7, y: 8 }, { x: 50, y: 50 }, { x: 100, y: 0 }])
    expect(points('end')).toEqual([{ x: 0, y: 0 }, { x: 50, y: 50 }, { x: 7, y: 8 }])
  })

  it('deletes an enemy with its skills, and a skill alone', () => {
    const gone = removeFrom(board, 'e')
    expect([gone.marks.length, gone.plan.map((item) => item.id)]).toEqual([1, ['mine']])
    const one = removeFrom(board, 'theirs')
    expect([one.marks.length, one.plan.map((item) => item.id)]).toEqual([2, ['mine']])
  })
})

describe('undo', () => {
  it('goes back one step, and treats a drag as one step', () => {
    let state: BoardState = changeBoard(EMPTY_BOARD, { plan: [], marks: [enemy] }, true)
    const before = state.marks
    for (const [i, x] of [210, 220, 230].entries()) {
      state = changeBoard(state, moveMark(map, state, 'e', 'all', { x, y: 250 }, { x: 0, y: 0 }), i === 0)
    }
    expect(state.marks[0]).toMatchObject({ at: { x: 230 } })
    state = undoBoard(state)
    expect(state.marks).toBe(before)
    state = undoBoard(state)
    expect(state).toEqual(EMPTY_BOARD)
    expect(undoBoard(state)).toBe(state)
  })

  it('does not remember a change that did nothing', () => {
    const state: BoardState = { ...board, past: [] }
    expect(changeBoard(state, { plan: board.plan, marks: board.marks }, true)).toBe(state)
  })
})

describe('drawn lines', () => {
  it('straightens a shaky line but keeps real corners', () => {
    const shaky = Array.from({ length: 40 }, (_, i) => ({ x: i * 5, y: (i % 2) * 2 }))
    expect(simplify(shaky, 5)).toHaveLength(2)
    const corner = [...shaky, ...Array.from({ length: 40 }, (_, i) => ({ x: 200, y: i * 5 }))]
    expect(simplify(corner, 5)).toHaveLength(3)
  })

  it('starts and ends where it was drawn, also when it is a loop', () => {
    const loop = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 0 }]
    expect(simplify(loop, 5)).toEqual(loop)
    expect(linePath(loop)).toMatch(/^M0 0L.*L0 0$/)
    expect(linePath(loop)).not.toContain('NaN')
    expect(arrowHead(loop, 10)).toContain('L0 0L')
  })
})

describe("the user's own agents on the map", () => {
  const own: Board = {
    marks: [enemy, { id: 'a', kind: 'ally', agent: 'kay/o', at: { x: 250, y: 250 } }],
    plan: [skill('loose'), { ...skill('his'), ally: 'a' }, skill('theirs', 'e')],
  }

  it('get one marker each', () => {
    const one = putAlly(map, board, 'a', 'kay/o', { x: 100, y: 100 })
    expect(one.marks).toHaveLength(3)
    const moved = putAlly(map, one, 'b', 'kay/o', { x: 120, y: 100 })
    expect(moved.marks).toHaveLength(3)
    expect(moved.marks[2]).toMatchObject({ id: 'a', at: { x: 120, y: 100 } })
    expect(putAlly(map, moved, 'c', 'sova', { x: 120, y: 100 }).marks).toHaveLength(4)
  })

  it('stay on the floor', () => {
    expect(putAlly(map, board, 'a', 'kay/o', { x: 900, y: 100 })).toBe(board)
  })

  it('take their skills along when moved or deleted', () => {
    const next = putAlly(map, own, 'x', 'kay/o', { x: 200, y: 200 })
    expect(next.plan.map((item) => item.from.x)).toEqual([250, 200, 250])
    expect(removeFrom(own, 'a')).toEqual({ marks: [enemy], plan: [own.plan[0], own.plan[2]] })
  })

  it('leave with the team, and enemies stay', () => {
    expect(keepTeam(own, ['sova'])).toEqual({ marks: [enemy], plan: [own.plan[2]] })
    expect(keepTeam(own, ['kay/o'])).toBe(own)
  })
})

it('gives any drawing another color and back, but not your own agents', () => {
  const kill: Mark = { id: 'k', kind: 'kill', at: { x: 1, y: 1 } }
  expect(recolor(kill, 'blue')).toEqual({ ...kill, color: 'blue' })
  expect(recolor(recolor(kill, 'blue'), null)).toEqual(kill)
  const own: Mark = { id: 'a', kind: 'ally', agent: 'sova', at: { x: 1, y: 1 } }
  expect(recolor(own, 'blue')).toBe(own)
})
