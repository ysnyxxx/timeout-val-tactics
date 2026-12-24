import { describe, expect, it } from 'vitest'

import {
  ANGLE_OPEN_FONT,
  ANGLE_OPEN_OFFSET,
  COVER,
  FLOORPLAN_WALLS,
  FLOOR_LABELS,
  WALKABLE,
  ZONES,
  buildCoverWalls,
  buildFloorplanWalls,
  isWalkable,
  rect,
} from '../floorplan.ts'
import { computePlanarSightline, prepareWalls } from '../../engine/raycast.ts'
import { degToRad } from '../../types/tactics.ts'
import { SAMPLE_OPERATORS } from '../sampleData.ts'

describe('buildFloorplanWalls', () => {
  it('walls a lone rectangle on all four sides', () => {
    const walls = buildFloorplanWalls([rect(0, 0, 100, 100)])
    expect(walls).toHaveLength(4)
    for (const w of walls) {
      expect(Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y)).toBeCloseTo(100, 6)
    }
  })

  it('opens a doorway where two rooms overlap', () => {
    // Two rooms overlapping in x 80..120: the shared faces must be open.
    const walls = buildFloorplanWalls([rect(0, 0, 120, 100), rect(80, 0, 200, 100)])
    // The inner vertical faces at x=120 and x=80 are fully interior, so they
    // must not produce any wall.
    const verticalAt = (x: number) =>
      walls.filter((w) => w.a.x === x && w.b.x === x)
    expect(verticalAt(120)).toHaveLength(0)
    expect(verticalAt(80)).toHaveLength(0)
  })

  it('keeps the parts of an edge that are NOT covered by a neighbour', () => {
    // A corridor OVERLAPPING a wide room: only the corridor mouth opens.
    const walls = buildFloorplanWalls([rect(0, 0, 200, 100), rect(80, 90, 120, 200)])
    const bottomOfRoom = walls.filter(
      (w) => w.a.y === 100 && w.b.y === 100,
    )
    expect(bottomOfRoom).toHaveLength(2)
    const total = bottomOfRoom.reduce((sum, w) => sum + Math.abs(w.b.x - w.a.x), 0)
    // 200 wide minus the 40-wide doorway.
    expect(total).toBeCloseTo(160, 6)
  })

  it('leaves a merely-touching neighbour walled off', () => {
    // Documented behaviour, and the reason WALKABLE neighbours overlap: a
    // shared edge is not an opening, because neither rect contains the
    // other's edge in its interior.
    const walls = buildFloorplanWalls([rect(0, 0, 200, 100), rect(80, 100, 120, 200)])
    const alongSeam = walls.filter((w) => w.a.y === 100 && w.b.y === 100)
    expect(alongSeam.length).toBeGreaterThan(0)
  })
  it('emits no zero-length segments for the real floorplan', () => {
    for (const w of FLOORPLAN_WALLS) {
      expect(Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y)).toBeGreaterThan(0.5)
    }
  })

  it('produces a closed outline: every wall is axis-aligned', () => {
    for (const w of buildFloorplanWalls()) {
      const horizontal = Math.abs(w.a.y - w.b.y) < 1e-9
      const vertical = Math.abs(w.a.x - w.b.x) < 1e-9
      expect(horizontal || vertical).toBe(true)
    }
  })
})

describe('walls are synced 1:1 with the visible floorplan', () => {
  it('places no wall strictly inside the walkable area', () => {
    for (const wall of buildFloorplanWalls()) {
      // Sample the middle of each wall and nudge along its normal. A boundary
      // wall must have walkable floor on AT MOST one side.
      const mx = (wall.a.x + wall.b.x) / 2
      const my = (wall.a.y + wall.b.y) / 2
      const horizontal = Math.abs(wall.a.y - wall.b.y) < 1e-9
      const n = 2
      const sideA = horizontal ? { x: mx, y: my - n } : { x: mx - n, y: my }
      const sideB = horizontal ? { x: mx, y: my + n } : { x: mx + n, y: my }
      const inside = [sideA, sideB].filter((p) => isWalkable(p)).length
      expect(inside).toBeLessThanOrEqual(1)
    }
  })

  it('blocks a sightline that leaves the floorplan', () => {
    // An observer in B site cannot see into A site: the two are far apart and
    // separated by non-walkable void.
    const result = computePlanarSightline({
      operator: {
        id: 'probe',
        position: { x: 250, y: 760 },
        plane: 'ground',
        aimAngle: degToRad(-55),
        fovDeg: 40,
        range: 900,
      },
      walls: prepareWalls(FLOORPLAN_WALLS),
      smokes: [],
    })
    // Every ray must terminate well short of the 900-unit range.
    for (const p of result.unblockedPolygon.slice(1)) {
      expect(Math.hypot(p.x - 250, p.y - 760)).toBeLessThan(880)
    }
  })
})

describe('cover blocks', () => {
  it('sit inside the walkable area, not on the void', () => {
    for (const block of COVER) {
      const { x, y, w, h } = block.area
      expect(isWalkable({ x: x + w / 2, y: y + h / 2 })).toBe(true)
    }
  })

  it('low crates block the ground plane only', () => {
    const walls = buildCoverWalls(COVER.filter((c) => c.height === 'low'))
    expect(walls.length).toBeGreaterThan(0)
    for (const w of walls) {
      expect(w.blocks).toEqual(['ground'])
      expect(w.blocks).not.toContain('elevated')
    }
  })

  it('gives each block exactly four edges', () => {
    expect(buildCoverWalls(COVER)).toHaveLength(COVER.length * 4)
  })
})

describe('zones', () => {
  it('are all inside the walkable area', () => {
    for (const zone of ZONES) {
      const { x, y, w, h } = zone.area
      expect(isWalkable({ x: x + w / 2, y: y + h / 2 })).toBe(true)
    }
  })

  it('includes both plant sites, both spawns and two elevated zones', () => {
    expect(ZONES.filter((z) => z.kind === 'plant')).toHaveLength(2)
    expect(ZONES.filter((z) => z.kind === 'spawn')).toHaveLength(2)
    expect(ZONES.filter((z) => z.kind === 'elevated').length).toBeGreaterThanOrEqual(2)
  })
})

describe('callout labels never collide', () => {
  /** Rough drawn extent of a caption, in map units. */
  function extentOf(text: string, size = 16) {
    return { halfW: (text.length * size * 0.62) / 2, halfH: size * 0.72 }
  }

  it('keeps clear space between every pair of captions', () => {
    for (let i = 0; i < FLOOR_LABELS.length; i++) {
      for (let j = i + 1; j < FLOOR_LABELS.length; j++) {
        const a = FLOOR_LABELS[i]!
        const b = FLOOR_LABELS[j]!
        const ea = extentOf(a.text, a.size)
        const eb = extentOf(b.text, b.size)
        const overlapX = Math.abs(a.at.x - b.at.x) < ea.halfW + eb.halfW
        const overlapY = Math.abs(a.at.y - b.at.y) < ea.halfH + eb.halfH
        // This is the HEAVEN/A SITE and MID/CATWALK regression.
        expect(
          overlapX && overlapY,
          `"${a.text}" overlaps "${b.text}"`,
        ).toBe(false)
      }
    }
  })

  it('places every caption on walkable floor', () => {
    for (const label of FLOOR_LABELS) {
      expect(isWalkable(label.at), `"${label.text}" is off the floorplan`).toBe(true)
    }
  })

  it('covers the areas a coach actually calls', () => {
    const texts = FLOOR_LABELS.map((l) => l.text)
    for (const required of ['HEAVEN', 'A SITE', 'MID', 'CATWALK', 'B SITE', 'A MAIN']) {
      expect(texts).toContain(required)
    }
  })
})

describe('walkable silhouette', () => {
  it('is fully connected', () => {
    // Flood fill across overlapping rectangles; every room must be reachable.
    const seen = new Set<number>([0])
    const queue = [0]
    while (queue.length > 0) {
      const i = queue.pop()!
      const a = WALKABLE[i]!
      WALKABLE.forEach((b, j) => {
        if (seen.has(j)) return
        const overlapX = a.x < b.x + b.w && b.x < a.x + a.w
        const overlapY = a.y < b.y + b.h && b.y < a.y + a.h
        if (overlapX && overlapY) {
          seen.add(j)
          queue.push(j)
        }
      })
    }
    expect(seen.size).toBe(WALKABLE.length)
  })

  it('joins neighbours by true overlap, never a shared edge', () => {
    // A shared edge would be walled off by buildFloorplanWalls and would
    // silently seal a doorway a coach can see is open.
    for (let i = 0; i < WALKABLE.length; i++) {
      for (let j = i + 1; j < WALKABLE.length; j++) {
        const a = WALKABLE[i]!
        const b = WALKABLE[j]!
        const dx = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
        const dy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
        // Either they do not meet at all, or they overlap in BOTH axes.
        const meets = dx >= 0 && dy >= 0
        if (!meets) continue
        expect(dx, `rooms ${i}/${j} share only an edge in x`).toBeGreaterThan(0)
        expect(dy, `rooms ${i}/${j} share only an edge in y`).toBeGreaterThan(0)
      }
    }
  })
})

describe('no sightline escapes the floorplan', () => {
  // A ray stops exactly ON a wall; allow a hair for floating point.
  const EDGE_TOL = 1
  it('terminates every ray from every sample Operator on walkable floor', () => {
    const walls = prepareWalls(FLOORPLAN_WALLS)
    for (const operator of SAMPLE_OPERATORS) {
      const result = computePlanarSightline({ operator, walls, smokes: [] })
      // Vertex 0 is the fan origin; the rest are ray endpoints.
      const escaped = result.unblockedPolygon
        .slice(1)
        .filter((p) => !isWalkable(p, undefined, EDGE_TOL))
      expect(
        escaped.length,
        `${operator.id} leaked ${escaped.length} rays off the floorplan`,
      ).toBe(0)
    }
  })

  it('holds from arbitrary interior positions too', () => {
    const walls = prepareWalls(FLOORPLAN_WALLS)
    const probes = [
      { x: 500, y: 450 },
      { x: 250, y: 760 },
      { x: 700, y: 250 },
      { x: 620, y: 700 },
      { x: 470, y: 880 },
    ]
    for (const position of probes) {
      expect(isWalkable(position)).toBe(true)
      for (const aimDeg of [0, 72, 144, 216, 288]) {
        const result = computePlanarSightline({
          operator: {
            id: 'probe',
            position,
            plane: 'ground',
            aimAngle: degToRad(aimDeg),
            fovDeg: 70,
            range: 600,
          },
          walls,
          smokes: [],
        })
        const escaped = result.unblockedPolygon
          .slice(1)
          .filter((p) => !isWalkable(p, undefined, EDGE_TOL))
        expect(
          escaped.length,
          `ray leaked from ${position.x},${position.y} @ ${aimDeg}deg`,
        ).toBe(0)
      }
    }
  })
})

describe('ANGLE OPEN badge clearance', () => {
  /** Vertical half-extent of a caption drawn at `size`. */
  function capHalfHeight(size: number): number {
    return size * 0.72
  }

  it('clears every callout caption for an elevated Operator', () => {
    const elevated = SAMPLE_OPERATORS.filter((o) => o.plane === 'elevated')
    expect(elevated.length).toBeGreaterThan(0)

    for (const op of elevated) {
      const badgeY = op.position.y - ANGLE_OPEN_OFFSET
      const badgeTop = badgeY - capHalfHeight(ANGLE_OPEN_FONT)
      const badgeBottom = badgeY + capHalfHeight(ANGLE_OPEN_FONT) * 0.35

      for (const label of FLOOR_LABELS) {
        // Only captions that could sit under the badge horizontally matter.
        const halfW = (label.text.length * 15 * 0.62) / 2
        const overlapX = Math.abs(label.at.x - op.position.x) < halfW + 60
        if (!overlapX) continue

        const labelTop = label.at.y - capHalfHeight(15)
        const labelBottom = label.at.y + capHalfHeight(15) * 0.35
        const clear = badgeBottom < labelTop || badgeTop > labelBottom
        expect(
          clear,
          `ANGLE OPEN for ${op.id} collides with "${label.text}"`,
        ).toBe(true)
      }
    }
  })

  it('also clears the Operator ring itself', () => {
    // The ring is r=15; the badge must sit fully above it.
    expect(ANGLE_OPEN_OFFSET - capHalfHeight(ANGLE_OPEN_FONT)).toBeGreaterThan(15)
  })
})
