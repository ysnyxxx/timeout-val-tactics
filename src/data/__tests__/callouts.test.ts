import { describe, expect, it } from 'vitest'

import { NOTES, placeNote } from '../callouts.ts'
import { MAP_CALLOUTS } from '../sampleData.ts'
import { TACTIC_MAPS } from '../tactics.ts'

/** The game's own callouts that were missing before. */
const ADDED: Readonly<Record<string, readonly string[]>> = {
  ascent: ['Garden', 'Wine', 'Mid Bottom'],
  lotus: ['A Door', 'C Door'],
}

describe('callouts', async () => {
  const maps = await Promise.all(TACTIC_MAPS.flatMap((m) => (m.load === null ? [] : [m.load()])))

  it.each(maps)('$name: notes and pro spots use real place names', (map) => {
    const names = map.places.map((p) => p.name)
    for (const name of [...Object.keys(NOTES[map.id] ?? {}), ...(ADDED[map.id] ?? [])]) expect(names).toContain(name)
    for (const t of map.spots) expect(names).toContain(t.place)
  })

  it('the sandbox has the same Ascent places as the tactics map', () => {
    const ascent = maps.find((m) => m.id === 'ascent')!.places.filter((p) => !/spawn/.test(p.name))
    expect(MAP_CALLOUTS.map((c) => c.name).sort()).toEqual(ascent.map((p) => p.name).sort())
    for (const c of MAP_CALLOUTS) expect(ascent.find((p) => p.name === c.name)!.position, c.name).toEqual(c.position)
  })

  it('has nothing to say about a place without a note', () => {
    expect(placeNote('haven', 'C Long')).toBeNull()
    expect(placeNote('nowhere', 'A Site')).toBeNull()
  })
})
