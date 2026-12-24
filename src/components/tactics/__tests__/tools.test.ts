import { expect, it } from 'vitest'

import { effectTool, isUndoKey, lineTool } from '../tools.ts'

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
