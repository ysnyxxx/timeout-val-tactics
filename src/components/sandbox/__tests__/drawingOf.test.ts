import { beforeAll, expect, it } from 'vitest'

import { readDrawing } from '../../../../server/drawing.ts'
import { loadMap } from '../../../data/allMaps.ts'
import type { MapTactics } from '../../../data/tactics.ts'
import { EMPTY_BOARD } from '../../tactics/board.ts'
import { drawingOf, drawingText } from '../drawingOf.ts'

let map: MapTactics
beforeAll(async () => {
  map = await loadMap('ascent')
})
const at = (name: string) => map.places.find((p) => p.name === name)!.position

it('is nothing for an empty map', () => expect(drawingOf(EMPTY_BOARD, map, 'attack')).toBeNull())

it('names the places, and whose arrow it is', () => {
  const drawing = drawingOf({
    marks: [
      { id: '1', kind: 'ally', agent: 'kay/o', at: at('A Main') }, { id: '2', kind: 'enemy', agent: 'jett', at: at('Defender spawn') },
      { id: '3', kind: 'line', points: [at('A Main'), at('A Site')], arrow: true, dashed: false }, { id: '4', kind: 'effect', effect: 'smoke', at: at('Market') },
    ],
    plan: [{ id: '5', agent: 'kay/o', ability: 'zero-point', from: at('A Main'), to: at('A Site'), choice: 0, bend: 0, ally: '1' }],
  }, map, 'attack')!
  expect(drawing.items).toEqual([
    { kind: 'agent', ours: true, agent: 'kay/o', at: 'A Main', lane: 'a' }, { kind: 'agent', ours: false, agent: 'jett', at: 'Defender spawn', lane: null },
    { kind: 'skill', ours: true, agent: 'kay/o', skill: 'zero-point', from: 'A Main', to: 'A Site' },
    { kind: 'line', look: 'go', way: ['A Main', 'Door', 'A Site'], by: { ours: true, agent: 'kay/o' } }, { kind: 'effect', effect: 'smoke', at: 'Market' },
  ])
  expect(readDrawing(JSON.parse(JSON.stringify(drawing)), 'ascent')).toEqual(drawing)
  expect(drawingText(drawing)).toBe('2 agents, 2 skills and 1 line')
})
