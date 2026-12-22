import { describe, expect, it } from 'vitest'

import {
  clampRayCount,
  computePlanarSightline,
  polygonArea,
  prepareWalls,
  rayCircleIntersect,
  raySegmentIntersect,
  smokeOccludesPlane,
} from '../raycast.ts'
import { computeReactionDistribution } from '../reactionModel.ts'
import type { ReactionSample } from '../reactionModel.ts'
import type {
  OperatorNode,
  SmokeCircle,
  WallSegment,
} from '../../types/tactics.ts'
import { degToRad } from '../../types/tactics.ts'

/** Helper: a wall that blocks both elevation planes. */
function wall(
  id: string,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): WallSegment {
  return {
    id,
    a: { x: ax, y: ay },
    b: { x: bx, y: by },
    blocks: ['ground', 'elevated'],
  }
}

const EAST = { x: 1, y: 0 }

describe('raySegmentIntersect', () => {
  it('returns null for a parallel ray without emitting NaN', () => {
    // Ray east along y=0; segment also east, offset to y=1. Never meet.
    const result = raySegmentIntersect(
      { x: 0, y: 0 },
      EAST,
      wall('parallel', 5, 1, 10, 1),
    )

    expect(result).toBeNull()
    expect(Number.isNaN(result as unknown as number)).toBe(false)
  })

  it('returns null for a collinear ray (degenerate denominator)', () => {
    const result = raySegmentIntersect(
      { x: 0, y: 0 },
      EAST,
      wall('collinear', 5, 0, 10, 0),
    )

    expect(result).toBeNull()
  })

  it('hits a segment endpoint accurately', () => {
    // Segment runs north from exactly (5, 0); the ray grazes its u=0 endpoint.
    const atStart = raySegmentIntersect(
      { x: 0, y: 0 },
      EAST,
      wall('endpoint-start', 5, 0, 5, 5),
    )
    expect(atStart).not.toBeNull()
    expect(atStart as number).toBeCloseTo(5, 10)

    // Same geometry with the endpoints swapped: now the hit is at u=1.
    const atEnd = raySegmentIntersect(
      { x: 0, y: 0 },
      EAST,
      wall('endpoint-end', 5, 5, 5, 0),
    )
    expect(atEnd).not.toBeNull()
    expect(atEnd as number).toBeCloseTo(5, 10)
  })

  it('returns null for a segment behind the ray origin', () => {
    const result = raySegmentIntersect(
      { x: 0, y: 0 },
      EAST,
      wall('behind', -5, -5, -5, 5),
    )
    expect(result).toBeNull()
  })

  it('normalizes a non-unit direction so t stays in map units', () => {
    const result = raySegmentIntersect(
      { x: 0, y: 0 },
      { x: 7, y: 0 },
      wall('scaled', 5, -5, 5, 5),
    )
    expect(result as number).toBeCloseTo(5, 10)
  })
})

describe('rayCircleIntersect', () => {
  it('clips at distance 0 when the ray origin is inside the circle', () => {
    const t = rayCircleIntersect({ x: 10, y: 10 }, EAST, { x: 10, y: 10 }, 5)

    expect(t).not.toBeNull()
    expect(t).toBe(0)
    expect(Number.isNaN(t as number)).toBe(false)
    expect(t as number).toBeGreaterThanOrEqual(0)
  })

  it('clips at 0 for an off-centre origin still inside the circle', () => {
    const t = rayCircleIntersect({ x: 12, y: 10 }, EAST, { x: 10, y: 10 }, 5)
    expect(t).toBe(0)
  })

  it('returns the near hit when approaching from outside', () => {
    // Circle centred at (10,0) r=2 -> near edge at x=8.
    const t = rayCircleIntersect({ x: 0, y: 0 }, EAST, { x: 10, y: 0 }, 2)
    expect(t as number).toBeCloseTo(8, 10)
  })

  it('returns null when the ray misses the circle entirely', () => {
    const t = rayCircleIntersect({ x: 0, y: 0 }, EAST, { x: 10, y: 50 }, 2)
    expect(t).toBeNull()
  })

  it('returns null when the circle sits behind the ray origin', () => {
    const t = rayCircleIntersect({ x: 0, y: 0 }, EAST, { x: -10, y: 0 }, 2)
    expect(t).toBeNull()
  })
})

describe('smokeOccludesPlane', () => {
  const groundSmoke: SmokeCircle = {
    id: 's-ground',
    center: { x: 0, y: 0 },
    radius: 5,
    plane: 'ground',
    locked: false,
  }

  it('does not let a ground smoke reach the elevated plane by default', () => {
    expect(smokeOccludesPlane(groundSmoke, 'ground')).toBe(true)
    expect(smokeOccludesPlane(groundSmoke, 'elevated')).toBe(false)
  })

  it('lets a ground smoke reach elevated only when explicitly flagged', () => {
    const tall: SmokeCircle = { ...groundSmoke, blocksElevated: true }
    expect(smokeOccludesPlane(tall, 'elevated')).toBe(true)
  })

  it('does not let an elevated smoke fill the ground plane beneath it', () => {
    const elevated: SmokeCircle = { ...groundSmoke, plane: 'elevated' }
    expect(smokeOccludesPlane(elevated, 'ground')).toBe(false)
    expect(smokeOccludesPlane(elevated, 'elevated')).toBe(true)
  })
})

describe('clampRayCount', () => {
  it('defaults to 150 and clamps to the 120-180 band', () => {
    expect(clampRayCount()).toBe(150)
    expect(clampRayCount(10)).toBe(120)
    expect(clampRayCount(9999)).toBe(180)
    expect(clampRayCount(160)).toBe(160)
    expect(clampRayCount(Number.NaN)).toBe(150)
  })
})

describe('computePlanarSightline', () => {
  /** Operator holding an east-facing 60 deg angle from the origin. */
  function op(plane: 'ground' | 'elevated'): OperatorNode {
    return {
      id: 'op-1',
      position: { x: 0, y: 0 },
      plane,
      aimAngle: degToRad(0),
      fovDeg: 60,
      range: 100,
      label: plane === 'elevated' ? 'Heaven OP' : 'A Main OP',
    }
  }

  /** A smoke squarely inside that cone, 30 units out. */
  function smokeOnCone(plane: 'ground' | 'elevated'): SmokeCircle {
    return {
      id: 'smoke-1',
      center: { x: 30, y: 0 },
      radius: 10,
      plane,
      locked: false,
    }
  }

  it('reports 0% blocked and no warning with no smokes placed', () => {
    const result = computePlanarSightline({
      operator: op('ground'),
      walls: [],
      smokes: [],
    })

    expect(result.planarLosBlockedPct).toBe(0)
    expect(result.elevatedAngleUnblockedWarning).toBe(false)
    expect(result.rayCount).toBe(150)
    // Fan origin plus one vertex per ray.
    expect(result.polygon).toHaveLength(151)
    expect(result.unblockedPolygon).toHaveLength(151)
  })

  it('increases planarLosBlockedPct for a same-plane smoke', () => {
    const baseline = computePlanarSightline({
      operator: op('ground'),
      walls: [],
      smokes: [],
    })

    const smoked = computePlanarSightline({
      operator: op('ground'),
      walls: [],
      smokes: [smokeOnCone('ground')],
    })

    expect(smoked.planarLosBlockedPct).toBeGreaterThan(
      baseline.planarLosBlockedPct,
    )
    expect(smoked.planarLosBlockedPct).toBeGreaterThan(0)
    expect(smoked.planarLosBlockedPct).toBeLessThanOrEqual(100)
    // The occluded fan must be a strict subset of the baseline fan.
    expect(polygonArea(smoked.polygon)).toBeLessThan(
      polygonArea(smoked.unblockedPolygon),
    )
    expect(smoked.elevatedAngleUnblockedWarning).toBe(false)
  })

  it('does NOT let a ground smoke block an elevated angle, and warns', () => {
    const result = computePlanarSightline({
      operator: op('elevated'),
      walls: [],
      smokes: [smokeOnCone('ground')],
    })

    // This is the Heaven case: the smoke is visually on top of the angle but
    // physically below it. The angle must stay fully open.
    expect(result.planarLosBlockedPct).toBe(0)
    expect(result.elevatedAngleUnblockedWarning).toBe(true)
    expect(polygonArea(result.polygon)).toBeCloseTo(
      polygonArea(result.unblockedPolygon),
      10,
    )
  })

  it('does block an elevated angle when the smoke is flagged tall', () => {
    const result = computePlanarSightline({
      operator: op('elevated'),
      walls: [],
      smokes: [{ ...smokeOnCone('ground'), blocksElevated: true }],
    })

    expect(result.planarLosBlockedPct).toBeGreaterThan(0)
    // Nothing is being ignored any more, so there is nothing to warn about.
    expect(result.elevatedAngleUnblockedWarning).toBe(false)
  })

  it('reports ~100% blocked when the operator stands inside the smoke', () => {
    const result = computePlanarSightline({
      operator: op('ground'),
      walls: [],
      smokes: [
        {
          id: 'smoke-on-top',
          center: { x: 0, y: 0 },
          radius: 10,
          plane: 'ground',
          locked: false,
        },
      ],
    })

    expect(result.planarLosBlockedPct).toBeCloseTo(100, 6)
    expect(Number.isNaN(result.planarLosBlockedPct)).toBe(false)
  })

  it('honours half-height walls that block ground only', () => {
    const halfWall: WallSegment = {
      id: 'half',
      a: { x: 20, y: -40 },
      b: { x: 20, y: 40 },
      blocks: ['ground'],
      callout: 'A Site boxes',
    }

    const ground = computePlanarSightline({
      operator: op('ground'),
      walls: [halfWall],
      smokes: [],
    })
    const elevated = computePlanarSightline({
      operator: op('elevated'),
      walls: [halfWall],
      smokes: [],
    })

    // The ground observer is walled off at x=20; the Heaven observer sees over.
    expect(polygonArea(ground.unblockedPolygon)).toBeLessThan(
      polygonArea(elevated.unblockedPolygon),
    )
  })

  it('accepts precomputed walls and matches the raw-segment result', () => {
    const walls = [wall('w1', 40, -40, 40, 40)]
    const raw = computePlanarSightline({
      operator: op('ground'),
      walls,
      smokes: [smokeOnCone('ground')],
    })
    const pre = computePlanarSightline({
      operator: op('ground'),
      walls: prepareWalls(walls),
      smokes: [smokeOnCone('ground')],
    })

    expect(pre.planarLosBlockedPct).toBeCloseTo(raw.planarLosBlockedPct, 10)
  })
})

describe('computeReactionDistribution', () => {
  function samples(count: number): ReactionSample[] {
    const cycle: ReactionSample['reaction'][] = [
      'retreat',
      'reposition',
      'repeek',
    ]
    return Array.from({ length: count }, (_unused, i) => ({
      roundId: `r${i}`,
      reaction: cycle[i % cycle.length]!,
    }))
  }

  it('refuses to estimate when n < 3 (insufficientData)', () => {
    for (const n of [0, 1, 2]) {
      const results = computeReactionDistribution({
        samples: samples(n),
        planarLosBlockedPct: 70,
      })

      expect(results).toHaveLength(3)
      for (const r of results) {
        expect(r.insufficientData).toBe(true)
        expect(r.probability).toBeNull()
        expect(r.sampleCount).toBe(n)
        // Below the floor is also below the low-sample threshold.
        expect(r.lowSample).toBe(true)
        expect(r.evidenceNote.length).toBeGreaterThan(0)
      }
    }
  })

  it('flags lowSample but still estimates when 3 <= n < 8', () => {
    for (const n of [3, 5, 7]) {
      const results = computeReactionDistribution({
        samples: samples(n),
        planarLosBlockedPct: 50,
      })

      for (const r of results) {
        expect(r.insufficientData).toBe(false)
        expect(r.lowSample).toBe(true)
        expect(r.probability).not.toBeNull()
        expect(r.sampleCount).toBe(n)
        expect(r.evidenceNote).toContain('LOW SAMPLE')
      }
    }
  })

  it('clears lowSample at n >= 8', () => {
    const results = computeReactionDistribution({
      samples: samples(9),
      planarLosBlockedPct: 20,
    })

    for (const r of results) {
      expect(r.lowSample).toBe(false)
      expect(r.insufficientData).toBe(false)
      expect(r.evidenceNote).not.toContain('LOW SAMPLE')
    }
  })

  it('always reports n and the raw observed count', () => {
    const results = computeReactionDistribution({
      samples: samples(9),
      planarLosBlockedPct: 0,
    })

    const totalObserved = results.reduce((sum, r) => sum + r.observedCount, 0)
    expect(totalObserved).toBe(9)
    for (const r of results) expect(r.sampleCount).toBe(9)
  })

  it('produces probabilities that sum to 1 and are ranked descending', () => {
    const results = computeReactionDistribution({
      samples: samples(12),
      planarLosBlockedPct: 65,
    })

    const sum = results.reduce((acc, r) => acc + (r.probability ?? 0), 0)
    expect(sum).toBeCloseTo(1, 10)

    for (let i = 1; i < results.length; i++) {
      expect(results[i - 1]!.probability ?? 0).toBeGreaterThanOrEqual(
        results[i]!.probability ?? 0,
      )
    }
  })

  it('shifts weight from re-peek to retreat as blocked share rises', () => {
    const open = computeReactionDistribution({
      samples: samples(12),
      planarLosBlockedPct: 0,
    })
    const smoked = computeReactionDistribution({
      samples: samples(12),
      planarLosBlockedPct: 100,
    })

    const repeekOpen = open.find((r) => r.reaction === 'repeek')!
    const repeekSmoked = smoked.find((r) => r.reaction === 'repeek')!
    const retreatOpen = open.find((r) => r.reaction === 'retreat')!
    const retreatSmoked = smoked.find((r) => r.reaction === 'retreat')!

    expect(repeekSmoked.probability!).toBeLessThan(repeekOpen.probability!)
    expect(retreatSmoked.probability!).toBeGreaterThan(retreatOpen.probability!)
  })

  it('is deterministic for identical input', () => {
    const input = { samples: samples(10), planarLosBlockedPct: 42.5 }
    expect(computeReactionDistribution(input)).toEqual(
      computeReactionDistribution(input),
    )
  })

  it('clamps an out-of-range blocked share instead of producing NaN', () => {
    for (const pct of [-50, 250, Number.NaN]) {
      const results = computeReactionDistribution({
        samples: samples(9),
        planarLosBlockedPct: pct,
      })
      for (const r of results) {
        expect(Number.isNaN(r.probability ?? 0)).toBe(false)
        expect(r.probability!).toBeGreaterThanOrEqual(0)
        expect(r.probability!).toBeLessThanOrEqual(1)
      }
    }
  })
})
