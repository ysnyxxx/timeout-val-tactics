import { describe, expect, it } from 'vitest'

import { readOld, readSandbox } from '../savedBoards.ts'

const kill = (id: string) => ({ id, kind: 'kill', at: { x: 1, y: 2 } })

describe('the saved Sandbox', () => {
  it('keeps the map, side and boards, and forgets that lost matches were on', () => {
    const text = JSON.stringify({ mapId: 'pearl', side: 'defense', losses: true, boards: { pearl: { plan: [], marks: [kill('a')] } } })
    expect(readSandbox(text)).toEqual({ mapId: 'pearl', side: 'defense', boards: { pearl: { plan: [], marks: [kill('a')] } } })
  })

  it('leaves out what it does not know', () => {
    const text = JSON.stringify({ mapId: 'moon', side: 'up', boards: { ascent: { plan: [{ id: 1 }], marks: [{ kind: 'kill' }] } } })
    expect(readSandbox(text)).toEqual({ mapId: 'ascent', side: 'attack', boards: { ascent: { plan: [], marks: [] } } })
    expect(readSandbox('{')).toBeNull()
    expect(readSandbox(null)).toBeNull()
  })

  it('puts the drawings of the first version on one board for each map', () => {
    const old = JSON.stringify({ boards: {
      '1-pearl-attack': { plan: [], marks: [kill('a')] },
      '2-pearl-defense': { plan: [], marks: [kill('b')] },
      '3-moon-attack': { plan: [], marks: [kill('c')] },
    } })
    expect(readOld(old)).toEqual({ pearl: { plan: [], marks: [kill('a'), kill('b')] } })
    expect(readOld(null)).toEqual({})
  })
})
