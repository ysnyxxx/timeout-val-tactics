import { describe, expect, it } from 'vitest'

import { loadMap, MAP_IDS } from '../allMaps.ts'
import { placeAt } from '../mapAreas.ts'
import { toMap } from '../tactics.ts'

describe.each(MAP_IDS)('places on %s', (id) => {
  it('puts each place inside its own area', async () => {
    const { areas, geometry, places } = await loadMap(id)
    expect([...areas.names].sort()).toEqual(places.map((p) => p.name).sort())
    expect(places.filter((p) => placeAt(areas, geometry, p.position) !== p.name)).toEqual([])
  })

  it('covers every point, also outside the map', async () => {
    const { areas, geometry } = await loadMap(id)
    const width = (row: readonly number[]) => row.reduce((sum, n, i) => (i > 0 && i % 2 === 0 ? sum + n : sum), 0)
    expect(new Set(areas.rows.map(width)).size).toBe(1)
    for (const at of [{ x: -500, y: -500 }, { x: 5000, y: 5000 }]) expect(areas.names).toContain(placeAt(areas, geometry, at))
  })

  it('names pro spots after the area they are in', async () => {
    const { areas, geometry, spots } = await loadMap(id)
    expect(spots.filter((s) => placeAt(areas, geometry, toMap(geometry, s.pos)) !== s.place).map((s) => s.id)).toEqual([])
  })
})

it('does not reach through walls', async () => {
  const { areas, geometry } = await loadMap('haven')
  const at = (x: number, y: number) => placeAt(areas, geometry, { x: x * geometry.scale + geometry.offset.x, y: y * geometry.scale + geometry.offset.y })
  // The hallway next to defender spawn is closest to B Back in a straight line, but only through a wall.
  expect(at(183, 108)).toBe('Defender spawn')
  expect(at(194, 137)).toBe('B Back')
})
