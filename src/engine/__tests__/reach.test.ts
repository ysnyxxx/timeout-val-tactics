import { describe, expect, it } from 'vitest'

import { cast, proUse } from '../cast.ts'
import { ABILITY_REACH } from '../../data/abilityReach.ts'
import abilities from '../../data/tactics/abilities.json'
import { TACTIC_MAPS, toMap } from '../../data/tactics.ts'
import type { MapGeometry } from '../../data/maps/types.ts'
import {
  BOUNCES, bouncePath, clampTarget, firstWall, onFloor, reachMap, throughWallPath, viewFrom, walkFrom,
} from '../reach.ts'

/** Two 100 x 100 rooms, 4 m of wall between them. 10 units are 1 m. */
const rooms = (gap: number): MapGeometry => {
  const right = 100 + gap
  const box = (x: number) => [[x, 0, x + 100, 0, 3], [x + 100, 0, x + 100, 100, 3], [x + 100, 100, x, 100, 3], [x, 100, x, 0, 3]]
  return {
    scale: 1, offset: { x: 0, y: 0 }, unitsPerMeter: 10, gridToMap: [1, 0, 0, 0, 1, 0],
    floor: `M0 0H100V100H0ZM${right} 0H${right + 100}V100H${right}Z`,
    sites: [], lines: '', thinLines: '', circles: [], walls: [...box(0), ...box(right)],
  }
}
const from = { x: 50, y: 50 }

describe('KAY/O flash', () => {
  const map = reachMap(rooms(40))

  it('bounces off the wall and never goes through it', () => {
    const path = bouncePath(map, from, 0.3, BOUNCES['flash-drive']![0]!)
    expect(path.points.length).toBeGreaterThan(2)
    for (const p of path.points) expect(onFloor(map, p)).toBe(true)
    // Leaves the wall at the same angle it came in.
    const [, hit, next] = path.points
    expect(Math.atan2(next!.y - hit!.y, hit!.x - next!.x)).toBeCloseTo(0.3, 5)
  })

  it('pops sooner after a bounce', () => {
    const open: MapGeometry = { ...rooms(40), walls: [] }
    const free = bouncePath(reachMap(open, true), from, 0, BOUNCES['flash-drive']![0]!)
    expect(free.points).toHaveLength(2)
    expect(free.pop!.x - from.x).toBeCloseTo(18 * 1.6 * 10, 5)
  })
})

describe('Breach flash', () => {
  it('goes through the wall and pops on the other side', () => {
    const path = throughWallPath(reachMap(rooms(40)), from, 0, 35)
    expect(path.pop!.x).toBeGreaterThan(140)
    expect(path.pop!.x).toBeLessThan(150)
  })

  it("can't get through more than 10 m", () => {
    expect(throughWallPath(reachMap(rooms(120)), from, 0, 35).pop).toBeNull()
  })

  it('needs a wall in range', () => {
    expect(throughWallPath(reachMap(rooms(40)), from, 0, 3).pop).toBeNull()
  })
})

describe('reach', () => {
  const map = reachMap(rooms(40))
  const other = { x: 190, y: 50 }

  it('stops a placed skill at a wall but not a map-screen smoke', () => {
    expect(clampTarget(map, ABILITY_REACH.trademark!, from, other).x).toBeLessThan(100)
    expect(clampTarget(map, ABILITY_REACH['sky-smoke']!, from, other)).toEqual(other)
  })

  it('keeps targets in range', () => {
    const p = clampTarget(map, ABILITY_REACH.turret!, { x: 10, y: 50 }, { x: 90, y: 50 })
    expect(p.x).toBeCloseTo(55, 5)
  })

  it('keeps a creature in its own room', () => {
    for (const p of walkFrom(map, from, 40).cells.values()) expect(p.x).toBeLessThanOrEqual(100)
  })

  it('covers every ability in the data', () => {
    for (const id of Object.keys(abilities)) expect(ABILITY_REACH[id], id).toBeDefined()
  })
})

describe('floor edge', () => {
  const noWalls = { ...rooms(40), walls: [] }
  const from = { x: 50, y: 50 }
  it('stops a flash where a wall is missing from the drawing', () => {
    const map = reachMap(noWalls)
    for (let angle = 0; angle < 6; angle += 0.5) {
      expect(onFloor(map, bouncePath(map, from, angle, BOUNCES['flash-drive']![0]!).pop!)).toBe(true)
    }
  })
  it('lets a flash fly over open drops', () => {
    expect(firstWall(reachMap(noWalls, true), from, 0)).toBeNull()
  })
})

describe('shipped maps', async () => {
  const maps = await Promise.all(TACTIC_MAPS.flatMap((m) => (m.load === null ? [] : [m.load()])))

  it.each(maps)('$name: flashes pop on the floor', (m) => {
    const map = reachMap(m.geometry, m.id === 'abyss')
    let through = 0
    let breach = 0
    for (const t of m.spots) {
      if (t.aim === null || !['flash-drive', 'flashpoint'].includes(t.ability)) continue
      const start = toMap(m.geometry, t.pos)
      const spec = ABILITY_REACH[t.ability]!
      const flash = cast(map, t.ability, spec, proUse(spec, start, (t.aim.deg * Math.PI) / 180, map.metre)!)
      const path = { pop: flash.end }
      if (t.ability === 'flashpoint') {
        breach++
        if (path.pop !== null) through++
      }
      // Abyss has open drops that a flash can fly over.
      if (m.id !== 'abyss' && path.pop !== null && onFloor(map, start)) expect(onFloor(map, path.pop), t.id).toBe(true)
    }
    // Real Breach throws should come out the other side; that checks the wall model.
    if (breach > 0) expect(through / breach).toBeGreaterThan(0.8)
    expect(viewFrom(map, { x: 500, y: 500 }, 30).length).toBeGreaterThan(100)
    expect(firstWall(map, { x: -500, y: -500 }, Math.PI)).toBeNull()
  })
})
