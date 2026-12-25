import { expect, it } from 'vitest'

import { colorInUse, effectTool, isUndoKey, lineTool } from '../tools.ts'

const key = (key: string, more = {}) => ({ key, code: 'KeyZ', ctrlKey: true, metaKey: false, shiftKey: false, ...more })

it('knows the undo key in any typing language', () => {
  for (const event of [key('z'), key('Z'), key('я'), key('Process'), key('z', { ctrlKey: false, metaKey: true })]) {
    expect(isUndoKey(event)).toBe(true)
  }
  // On a German keyboard Y sits where Z is.
  for (const event of [key('y'), key('z', { ctrlKey: false }), key('Z', { shiftKey: true }), key('c', { code: 'KeyC' })]) {
    expect(isUndoKey(event)).toBe(false)
  }
})

it('tells drawing tools from the ones that need a click', () => {
  expect(lineTool('wall')).toMatchObject({ wall: true })
  expect([lineTool('smoke'), lineTool({ enemy: 'jett' }), effectTool('go'), effectTool({ ally: 'jett' })]).toEqual([null, null, null, null])
  expect(effectTool('fire')).toBe('fire')
})

it('shows the color that a tool really draws in', () => {
  expect(colorInUse('go', null, null)).toBe('white')
  expect(colorInUse('kill', null, null)).toBe('red')
  expect(colorInUse('wall', null, null)).toBe('red')
  expect(colorInUse({ enemy: 'jett' }, null, null)).toBe('red')
  // A smoke is grey and a fire orange until a color is picked.
  expect(colorInUse('smoke', null, null)).toBeNull()
  expect(colorInUse('smoke', 'blue', null)).toBe('blue')
  // A picked drawing shows its own color, not the one for the next drawing.
  const line = { id: 'a', kind: 'line', points: [], arrow: false, dashed: false } as const
  expect(colorInUse('move', 'blue', line)).toBe('white')
  expect(colorInUse('move', 'blue', { ...line, color: 'pink' })).toBe('pink')
})
