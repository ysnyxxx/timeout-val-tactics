import { describe, expect, it } from 'vitest'

import {
  CALLOUT_SCRIPTS,
  MAP_CALLOUTS,
  SAMPLE_OPERATORS,
  SAMPLE_TEAMS,
  SANDBOX_PRESETS,
  MAP_WALLS,
  isWalkable,
  resolveCallout,
} from '../sampleData.ts'
import { computeReactionDistribution } from '../../engine/reactionModel.ts'
import { computePlanarSightline, prepareWalls } from '../../engine/raycast.ts'
import type { Adjustment, LossReason, Side } from '../../types/tactics.ts'
import { INSUFFICIENT_DATA_THRESHOLD, degToRad } from '../../types/tactics.ts'

describe('map geometry', () => {
  it('has both full-height and half-height walls', () => {
    const full = MAP_WALLS.filter((w) => w.blocks.includes('elevated'))
    const half = MAP_WALLS.filter((w) => !w.blocks.includes('elevated'))
    expect(full.length).toBeGreaterThan(0)
    // Half-height geometry is what lets a Heaven observer see over cover.
    expect(half.length).toBeGreaterThan(0)
  })

  it('has no zero-length wall segments', () => {
    for (const w of MAP_WALLS) {
      const len = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y)
      expect(len).toBeGreaterThan(0)
    }
  })

  it('covers every site filter bucket with callouts', () => {
    for (const site of ['a', 'mid', 'b'] as const) {
      expect(MAP_CALLOUTS.some((c) => c.site === site)).toBe(true)
    }
  })

  it('includes at least one elevated callout and one elevated operator', () => {
    expect(MAP_CALLOUTS.some((c) => c.plane === 'elevated')).toBe(true)
    expect(SAMPLE_OPERATORS.some((o) => o.plane === 'elevated')).toBe(true)
  })
})

describe('sandbox presets', () => {
  it('provides exactly the three approved presets', () => {
    expect(SANDBOX_PRESETS.map((p) => p.name)).toEqual([
      'A Execute vs OP',
      'Mid Control',
      'B Default',
    ])
  })

  it('never places a cut utility kind', () => {
    for (const preset of SANDBOX_PRESETS) {
      for (const utility of preset.utilities) {
        expect(['smoke', 'flash', 'recon']).toContain(utility.kind)
      }
    }
  })

  it('gives every preset at least one operator to analyse', () => {
    for (const preset of SANDBOX_PRESETS) {
      expect(preset.operators.length).toBeGreaterThan(0)
    }
  })

  it('A Execute vs OP demonstrates the open elevated angle', () => {
    const preset = SANDBOX_PRESETS[0]!
    const heaven = preset.operators.find((o) => o.plane === 'elevated')
    expect(heaven).toBeDefined()

    const smokes = preset.utilities
      .filter((u) => u.kind === 'smoke')
      .map((u) => ({
        id: u.id,
        center: u.center,
        radius: u.radius,
        plane: u.plane,
        locked: u.locked,
      }))

    const result = computePlanarSightline({
      operator: heaven!,
      walls: prepareWalls(MAP_WALLS),
      smokes,
    })

    // Ground smokes must NOT clip the Heaven angle, and the UI must be told.
    expect(result.planarLosBlockedPct).toBe(0)
    expect(result.elevatedAngleUnblockedWarning).toBe(true)
  })
})

describe('sample teams', () => {
  it('labels both teams unmistakably as samples', () => {
    expect(SAMPLE_TEAMS).toHaveLength(2)
    for (const team of SAMPLE_TEAMS) {
      expect(team.name.startsWith('Sample Team')).toBe(true)
      for (const player of team.players) {
        expect(player.handle.startsWith('SMPL-')).toBe(true)
      }
    }
  })

  it('never carries a landing position on a cast event', () => {
    for (const team of SAMPLE_TEAMS) {
      for (const event of team.castEvents) {
        expect('landingPosition' in event).toBe(false)
        expect(event.castPosition).toBeDefined()
        expect(Number.isFinite(event.viewDirection)).toBe(true)
      }
    }
  })

  it('ships a deliberate n=2 player so the honest refusal state is visible', () => {
    const sparse = SAMPLE_TEAMS.flatMap((t) => t.players).find(
      (p) => p.reactions.length === 2,
    )
    expect(sparse).toBeDefined()
    expect(sparse!.handle).toBe('SMPL-B3')

    const results = computeReactionDistribution({
      samples: sparse!.reactions,
      planarLosBlockedPct: 70,
    })
    for (const result of results) {
      expect(result.insufficientData).toBe(true)
      expect(result.probability).toBeNull()
      expect(result.sampleCount).toBe(2)
    }
    expect(sparse!.reactions.length).toBeLessThan(INSUFFICIENT_DATA_THRESHOLD)
  })

  it('also ships low-sample players (3 <= n < 8) for the tagged state', () => {
    const lowSample = SAMPLE_TEAMS.flatMap((t) => t.players).filter(
      (p) => p.reactions.length >= 3 && p.reactions.length < 8,
    )
    expect(lowSample.length).toBeGreaterThan(0)
  })
})

describe('resolveCallout', () => {
  const SIDES: readonly Side[] = ['attack', 'defense']
  const REASONS: readonly LossReason[] = [
    'picked-by-op',
    'aggro-push',
    'utility-stalled',
    'retake-failed',
  ]
  const ADJUSTMENTS: readonly Adjustment[] = [
    'fast-execute',
    'default-bait',
    'mid-split',
  ]

  it('returns a usable script for ALL 24 trigger combinations (no dead state)', () => {
    for (const side of SIDES) {
      for (const reason of REASONS) {
        for (const adjustment of ADJUSTMENTS) {
          const resolved = resolveCallout(side, reason, adjustment)
          expect(resolved.script.script.length).toBeGreaterThan(40)
          expect(resolved.script.checklist).toHaveLength(3)
          expect(resolved.script.utilityMarks).toHaveLength(2)
          expect(resolved.matchNote.length).toBeGreaterThan(0)
          expect(resolved.quality).not.toBe('fallback')
        }
      }
    }
  })

  it('reports an exact match when one is authored', () => {
    const resolved = resolveCallout('attack', 'picked-by-op', 'fast-execute')
    expect(resolved.quality).toBe('exact')
  })

  it('degrades honestly to a partial match rather than pretending', () => {
    const resolved = resolveCallout('attack', 'picked-by-op', 'mid-split')
    expect(resolved.quality).toBe('partial')
    expect(resolved.matchNote).toContain('Adjust it')
  })

  it('authors 8 scripts, each with exactly one warning mark', () => {
    expect(CALLOUT_SCRIPTS).toHaveLength(8)
    for (const script of CALLOUT_SCRIPTS) {
      expect(script.warningMark).toBeDefined()
      expect(script.warningLabel.length).toBeGreaterThan(10)
    }
  })
})

describe('everything sits on the floor', () => {
  it('places every sample Operator on walkable floor', () => {
    for (const op of SAMPLE_OPERATORS) {
      expect(isWalkable(op.position), `${op.id} is off the floor`).toBe(true)
    }
  })

  it('places every preset utility on walkable floor', () => {
    for (const preset of SANDBOX_PRESETS) {
      for (const u of preset.utilities) {
        expect(isWalkable(u.center), `${preset.id}/${u.id} is off the floor`).toBe(
          true,
        )
      }
    }
  })

  it('places every historical cast origin on walkable floor', () => {
    for (const team of SAMPLE_TEAMS) {
      for (const event of team.castEvents) {
        expect(
          isWalkable(event.castPosition),
          `${event.id} is off the floor`,
        ).toBe(true)
      }
    }
  })

  it('places every profiled favourite spot on walkable floor', () => {
    for (const team of SAMPLE_TEAMS) {
      for (const player of team.players) {
        for (const spot of player.favoriteSpots) {
          expect(isWalkable(spot), `${player.handle} spot is off the floor`).toBe(
            true,
          )
        }
      }
    }
  })

  it('keeps every Timeout callout mark on walkable floor', () => {
    for (const script of CALLOUT_SCRIPTS) {
      const points = [...script.routeArrow, ...script.utilityMarks, script.warningMark]
      for (const point of points) {
        expect(isWalkable(point), `${script.id} mark is off the floor`).toBe(true)
      }
    }
  })

  it('lets no sightline leave the floor', () => {
    const walls = prepareWalls(MAP_WALLS)
    const posts = [
      ...SAMPLE_OPERATORS,
      ...MAP_CALLOUTS.map((c) => ({ id: c.id, position: c.position, plane: 'ground' as const, range: 600 })),
    ].filter((p) => isWalkable(p.position))
    for (const post of posts) {
      for (const aimDeg of [0, 72, 144, 216, 288]) {
        const { unblockedPolygon } = computePlanarSightline({
          operator: { ...post, aimAngle: degToRad(aimDeg), fovDeg: 72 }, walls, smokes: [],
        })
        for (const p of unblockedPolygon.slice(1)) {
          // Rays stop exactly on a wall, so look one unit back along the ray.
          const d = Math.hypot(p.x - post.position.x, p.y - post.position.y)
          if (d < 2) continue
          const back = { x: p.x - (p.x - post.position.x) / d, y: p.y - (p.y - post.position.y) / d }
          expect(isWalkable(back), `${post.id} @ ${aimDeg}`).toBe(true)
        }
      }
    }
  })
})
