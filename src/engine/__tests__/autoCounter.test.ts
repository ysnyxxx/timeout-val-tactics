import { describe, expect, it } from 'vitest'

import {
  SOLVER_RAY_COUNT,
  minStandoffFor,
  solveAutoCounter,
  toPlaced,
} from '../autoCounter.ts'
import type { AutoCounterInput, Landmark } from '../autoCounter.ts'
import { computePlanarSightline, prepareWalls } from '../raycast.ts'
import type { ReactionSample } from '../reactionModel.ts'
import type {
  OperatorNode,
  PlacedUtility,
  UtilityKind,
  WallSegment,
} from '../../types/tactics.ts'
import { degToRad } from '../../types/tactics.ts'

const NO_WALLS: readonly WallSegment[] = []

function groundOp(): OperatorNode {
  return {
    id: 'op-ground',
    label: 'A Main OP',
    position: { x: 200, y: 500 },
    plane: 'ground',
    aimAngle: degToRad(0),
    fovDeg: 50,
    range: 420,
    }
}

function heavenOp(): OperatorNode {
  return {
    id: 'op-heaven',
    label: 'Heaven OP',
    position: { x: 200, y: 500 },
    plane: 'elevated',
    aimAngle: degToRad(0),
    fovDeg: 50,
    range: 420,
  }
}

function charges(overrides: Partial<Record<UtilityKind, number>> = {}) {
  return { smoke: 4, flash: 2, recon: 2, ...overrides }
}

/** A balanced sample set: n = 12, enough to clear both honesty thresholds. */
function samples(n = 12): ReactionSample[] {
  const cycle = ['retreat', 'reposition', 'repeek'] as const
  return Array.from({ length: n }, (_unused, i) => ({
    roundId: `r${i}`,
    reaction: cycle[i % cycle.length]!,
  }))
}

function baseInput(overrides: Partial<AutoCounterInput> = {}): AutoCounterInput {
  return {
    operators: [groundOp()],
    walls: NO_WALLS,
    existingUtilities: [],
    charges: charges(),
    samples: samples(),
    smokeRadius: 78,
    reconRadius: 120,
    ...overrides,
  }
}

describe('solveAutoCounter — core behaviour', () => {
  it('finds a smoke that measurably blocks a ground-level angle', () => {
    const result = solveAutoCounter(baseInput())

    expect(result.placements.length).toBeGreaterThan(0)
    const smoke = result.placements.find((p) => p.kind === 'smoke')
    expect(smoke).toBeDefined()
    expect(smoke!.occludes).toBe(true)

    expect(result.before.losBlockedPct).toBe(0)
    expect(result.after.losBlockedPct).toBeGreaterThan(0)
    expect(result.losBlockedDelta).toBeGreaterThan(0)
  })

  it('reports a before -> after delta that the raycast engine agrees with', () => {
    const result = solveAutoCounter(baseInput())
    const smoke = result.placements.find((p) => p.kind === 'smoke')!

    // Re-derive the "after" number independently through the public engine.
    const independent = computePlanarSightline({
      operator: groundOp(),
      walls: prepareWalls(NO_WALLS),
      smokes: [
        {
          id: 's',
          center: smoke.center,
          radius: smoke.radius,
          plane: smoke.plane,
          locked: false,
        },
      ],
      rayCount: SOLVER_RAY_COUNT,
    })

    expect(independent.planarLosBlockedPct).toBeCloseTo(
      result.perOperator[0]!.after,
      6,
    )
  })

  it('is deterministic for identical input', () => {
    const a = solveAutoCounter(baseInput())
    const b = solveAutoCounter(baseInput())
    expect(a.placements).toEqual(b.placements)
    expect(a.verdict).toBe(b.verdict)
    expect(a.losBlockedDelta).toBeCloseTo(b.losBlockedDelta, 12)
  })

  it('never exceeds the charges it was given', () => {
    const result = solveAutoCounter(
      baseInput({ charges: { smoke: 1, flash: 0, recon: 0 } }),
    )
    expect(result.placements.filter((p) => p.kind === 'smoke').length).toBeLessThanOrEqual(1)
    expect(result.placements.some((p) => p.kind === 'recon')).toBe(false)
    expect(result.placements.some((p) => p.kind === 'flash')).toBe(false)
  })

  it('places nothing when it has no charges at all', () => {
    const result = solveAutoCounter(
      baseInput({ charges: { smoke: 0, flash: 0, recon: 0 } }),
    )
    expect(result.placements).toHaveLength(0)
    expect(result.losBlockedDelta).toBe(0)
    expect(result.verdict.length).toBeGreaterThan(10)
  })
})

describe('solveAutoCounter — elevation honesty', () => {
  it('a GROUND smoke is never credited with blocking an elevated angle', () => {
    // Only a ground smoke is affordable, and the only target is on Heaven.
    const result = solveAutoCounter(
      baseInput({
        operators: [heavenOp()],
        charges: { smoke: 0, flash: 0, recon: 0 },
        existingUtilities: [
          {
            id: 'ground-smoke',
            kind: 'smoke',
            center: { x: 400, y: 500 },
            radius: 78,
            plane: 'ground',
            locked: false,
          },
        ],
      }),
    )

    expect(result.before.losBlockedPct).toBe(0)
    expect(result.after.losBlockedPct).toBe(0)
    expect(result.perOperator[0]!.openBecauseElevated).toBe(true)
    expect(result.verdict).toContain('elevated')
  })

  it('reaches an elevated angle only with an elevated-plane smoke', () => {
    const result = solveAutoCounter(baseInput({ operators: [heavenOp()] }))

    const smoke = result.placements.find((p) => p.kind === 'smoke')
    expect(smoke).toBeDefined()
    expect(smoke!.plane).toBe('elevated')
    expect(result.after.losBlockedPct).toBeGreaterThan(0)
    expect(result.perOperator[0]!.openBecauseElevated).toBe(false)
  })

  it('handles a mixed ground + elevated pair without cross-crediting', () => {
    const result = solveAutoCounter(
      baseInput({ operators: [groundOp(), heavenOp()] }),
    )

    const planes = result.placements.filter((p) => p.kind === 'smoke').map((p) => p.plane)
    expect(planes).toContain('ground')
    expect(planes).toContain('elevated')

    for (const delta of result.perOperator) {
      expect(delta.after).toBeGreaterThanOrEqual(delta.before)
    }
  })

  it('warns in the verdict when an elevated angle stays open', () => {
    const result = solveAutoCounter(
      baseInput({
        operators: [heavenOp()],
        charges: { smoke: 0, flash: 0, recon: 1 },
      }),
    )
    expect(result.verdict.toLowerCase()).toContain('elevated')
    // The dart is support, not occlusion - it must not inflate the number.
    const dart = result.placements.find((p) => p.kind === 'recon')
    expect(dart?.occludes).toBe(false)
    expect(result.after.losBlockedPct).toBe(0)
  })
})

describe('solveAutoCounter — support utility never inflates occlusion', () => {
  it('a Recon Dart leaves planarLosBlockedPct untouched', () => {
    const withDart = solveAutoCounter(
      baseInput({
        operators: [heavenOp()],
        charges: { smoke: 0, flash: 0, recon: 2 },
      }),
    )
    const withoutDart = solveAutoCounter(
      baseInput({
        operators: [heavenOp()],
        charges: { smoke: 0, flash: 0, recon: 0 },
      }),
    )

    expect(withDart.placements.some((p) => p.kind === 'recon')).toBe(true)
    expect(withDart.after.losBlockedPct).toBeCloseTo(
      withoutDart.after.losBlockedPct,
      10,
    )
  })

  it('falls back to a Flash when no dart is available', () => {
    const result = solveAutoCounter(
      baseInput({
        operators: [heavenOp()],
        charges: { smoke: 0, flash: 1, recon: 0 },
      }),
    )
    const flash = result.placements.find((p) => p.kind === 'flash')
    expect(flash).toBeDefined()
    expect(flash!.occludes).toBe(false)
  })
})

describe('solveAutoCounter — sample-size honesty', () => {
  it('withholds the re-peek delta when n < 3', () => {
    const result = solveAutoCounter(baseInput({ samples: samples(2) }))

    expect(result.before.rePeekPct).toBeNull()
    expect(result.after.rePeekPct).toBeNull()
    expect(result.rePeekDelta).toBeNull()
    expect(result.verdict).toContain('insufficient sample')
    // The geometry is still real even when the behavioural estimate is not.
    expect(result.losBlockedDelta).toBeGreaterThan(0)
  })

  it('reports a re-peek delta once the sample clears the floor', () => {
    const result = solveAutoCounter(baseInput({ samples: samples(12) }))

    expect(result.before.rePeekPct).not.toBeNull()
    expect(result.after.rePeekPct).not.toBeNull()
    expect(result.rePeekDelta).not.toBeNull()
    // Blocking more of the angle should not make a re-peek MORE likely.
    expect(result.rePeekDelta!).toBeLessThanOrEqual(0)
  })

  it('always carries the sample count on both sides of the delta', () => {
    const result = solveAutoCounter(baseInput({ samples: samples(5) }))
    expect(result.before.sampleCount).toBe(5)
    expect(result.after.sampleCount).toBe(5)
  })
})

describe('solveAutoCounter — verdict and landmarks', () => {
  const landmarks: readonly Landmark[] = [
    { name: 'A Main', position: { x: 420, y: 500 } },
    { name: 'B Site', position: { x: 900, y: 900 } },
  ]

  it('names the nearest landmark in the verdict', () => {
    const result = solveAutoCounter(baseInput({ landmarks }))
    const smoke = result.placements.find((p) => p.kind === 'smoke')!
    expect(smoke.nearestLandmark).toBe('A Main')
    expect(result.verdict).toContain('A Main')
  })

  it('produces a single readable line, not a paragraph', () => {
    const result = solveAutoCounter(baseInput({ landmarks }))
    expect(result.verdict.split('\n')).toHaveLength(1)
    expect(result.verdict.length).toBeLessThan(260)
    expect(result.verdict.endsWith('.')).toBe(true)
  })
})

describe('solveAutoCounter — search behaviour', () => {
  it('prunes candidates instead of brute-forcing the whole map', () => {
    const result = solveAutoCounter(baseInput())
    // A naive full sweep of the default bounds would be far larger; the cone
    // pre-filter must keep the evaluated set small enough to run per click.
    expect(result.evaluatedCandidates).toBeGreaterThan(0)
    expect(result.evaluatedCandidates).toBeLessThan(600)
  })

  it('respects explicit search bounds', () => {
    const result = solveAutoCounter(
      baseInput({ bounds: { minX: 300, minY: 460, maxX: 420, maxY: 540 } }),
    )
    const smoke = result.placements.find((p) => p.kind === 'smoke')
    expect(smoke).toBeDefined()
    expect(smoke!.center.x).toBeGreaterThanOrEqual(280)
    expect(smoke!.center.x).toBeLessThanOrEqual(440)
  })

  it('keeps existing utility rather than replacing it', () => {
    const existing: PlacedUtility[] = [
      {
        id: 'keep-me',
        kind: 'smoke',
        center: { x: 320, y: 500 },
        radius: 60,
        plane: 'ground',
        locked: true,
      },
    ]
    const result = solveAutoCounter(baseInput({ existingUtilities: existing }))
    // Existing occlusion is counted in the baseline, so "before" is non-zero.
    expect(result.before.losBlockedPct).toBeGreaterThan(0)
    expect(result.after.losBlockedPct).toBeGreaterThanOrEqual(
      result.before.losBlockedPct,
    )
  })

  it('works with real wall geometry present', () => {
    const walls: WallSegment[] = [
      {
        id: 'w1',
        a: { x: 450, y: 300 },
        b: { x: 450, y: 700 },
        blocks: ['ground', 'elevated'],
      },
    ]
    const result = solveAutoCounter(baseInput({ walls }))
    expect(Number.isFinite(result.after.losBlockedPct)).toBe(true)
    expect(result.after.losBlockedPct).toBeGreaterThanOrEqual(0)
    expect(result.after.losBlockedPct).toBeLessThanOrEqual(100)
  })
})

describe('solveAutoCounter — standoff', () => {
  it('never plans a smoke pasted over the shooter', () => {
    const result = solveAutoCounter(baseInput())
    const smoke = result.placements.find((p) => p.kind === 'smoke')!
    const op = groundOp()
    const distance = Math.hypot(
      smoke.center.x - op.position.x,
      smoke.center.y - op.position.y,
    )
    expect(distance).toBeGreaterThanOrEqual(minStandoffFor(op, smoke.radius) - 0.001)
  })

  it('therefore reports a believable block, not a 100% artifact', () => {
    const result = solveAutoCounter(baseInput())
    // A single smoke downrange cuts a lot of the cone, but not all of it.
    expect(result.after.losBlockedPct).toBeGreaterThan(10)
    expect(result.after.losBlockedPct).toBeLessThan(100)
  })

  it('honours an explicit standoff override', () => {
    const result = solveAutoCounter(baseInput({ standoffFactor: 3 }))
    const smoke = result.placements.find((p) => p.kind === 'smoke')!
    const op = groundOp()
    const distance = Math.hypot(
      smoke.center.x - op.position.x,
      smoke.center.y - op.position.y,
    )
    expect(distance).toBeGreaterThanOrEqual(smoke.radius * 3 - 0.001)
  })

  it('requires the smoke to fit inside the cone, not blanket it', () => {
    const op = groundOp()
    const radius = 78
    const d = minStandoffFor(op, radius)
    // At the floor the smoke subtends exactly the cone half-angle.
    const halfFov = (op.fovDeg * Math.PI) / 180 / 2
    expect(Math.asin(radius / d)).toBeCloseTo(halfFov, 6)
  })

  it('scales the floor with a narrower angle', () => {
    const wide = minStandoffFor({ ...groundOp(), fovDeg: 90 }, 78)
    const narrow = minStandoffFor({ ...groundOp(), fovDeg: 20 }, 78)
    // A narrow angle is filled from further away, so the floor is larger.
    expect(narrow).toBeGreaterThan(wide)
  })
})

describe('toPlaced', () => {
  it('converts a suggestion into a real, unlocked utility', () => {
    const result = solveAutoCounter(baseInput())
    const placed = toPlaced(result.placements[0]!, 'auto-1')
    expect(placed.id).toBe('auto-1')
    expect(placed.locked).toBe(false)
    expect(placed.radius).toBeGreaterThan(0)
  })
})
