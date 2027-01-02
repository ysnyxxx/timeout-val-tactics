import { describe, expect, it } from 'vitest'

import type { Insight, SpotCount } from '../../../data/scout.ts'
import { habitSpots } from '../useRival.ts'

const spot = (key: string): SpotCount => ({
  key, player: 0, agent: 'sova', ability: 'shockdart', gun: null, place: 'A', rounds: 5, of: 10, won: null, wonOf: 0, windows: [5],
})

const habit = (id: string, place: SpotCount | null): Insight => ({
  id, kind: place === null ? 'site' : 'skill', text: id, short: id, proof: '', count: '', basis: 10, spot: place, show: null,
})

describe('habit map spots', () => {
  it('keeps at most three spots', () => {
    expect(habitSpots(['a', 'b', 'c', 'd'].map((id) => habit(id, spot(id))))).toHaveLength(3)
  })

  it('keeps the order the habits were found in', () => {
    expect(habitSpots(['c', 'a', 'b'].map((id) => habit(id, spot(id)))).map((place) => place.key)).toEqual(['c', 'a', 'b'])
  })

  it('drops habits without a spot, and puts no later habit in their place', () => {
    expect(habitSpots([habit('site', null), habit('a', spot('a')), habit('b', spot('b')), habit('c', spot('c'))]).map((place) => place.key)).toEqual(['a', 'b'])
  })
})