import { describe, expect, it } from 'vitest'

import {
  ELEVATED_Z_THRESHOLD,
  abilityFromSlot,
  adaptSupplement,
  buildTemplateMatchFile,
  movementKindFromSpeed,
  planeFromZ,
  validateMatchFile,
} from '../gridSchema.ts'
import type { RawAbilitySupplement } from '../gridSchema.ts'

function row(overrides: Partial<RawAbilitySupplement> = {}): RawAbilitySupplement {
  return {
    series_id: 's1',
    game_id: 'g1',
    grid_event_id: 'e1',
    in_grid: true,
    occurred_at: '2026-01-02T12:00:00.000Z',
    player_id: 'p1',
    ability: 'Smoke Orb',
    slot: 'Q',
    interpolated: {
      position: { x: 10, y: 20, z: 0 },
      view: { x: 0, y: 1, z: 0 },
      velocity: { x: 0, y: 0, z: 0 },
      weight: 0.5,
    },
    frame_before: 1,
    frame_after: 2,
    quality: 'high',
    charges_consumed: 1,
    ...overrides,
  }
}

describe('planeFromZ', () => {
  it('maps z onto the two-plane approximation at the documented threshold', () => {
    expect(planeFromZ(0)).toBe('ground')
    expect(planeFromZ(ELEVATED_Z_THRESHOLD - 1)).toBe('ground')
    expect(planeFromZ(ELEVATED_Z_THRESHOLD)).toBe('elevated')
    expect(planeFromZ(ELEVATED_Z_THRESHOLD + 500)).toBe('elevated')
  })
})

describe('abilityFromSlot', () => {
  it('normalizes free-text ability names onto the MVP set', () => {
    expect(abilityFromSlot('Smoke Orb', 'Q')).toBe('smoke')
    expect(abilityFromSlot('Blinding Light', 'E')).toBe('flash')
    expect(abilityFromSlot('Recon Bolt', 'E')).toBe('recon')
    expect(abilityFromSlot('Owl Drone', 'Q')).toBe('recon')
    expect(abilityFromSlot('Something Unmapped', 'X')).toBe('other')
  })
})

describe('movementKindFromSpeed', () => {
  it('buckets speed and survives non-finite input', () => {
    expect(movementKindFromSpeed(0)).toBe('stationary')
    expect(movementKindFromSpeed(100)).toBe('walking')
    expect(movementKindFromSpeed(300)).toBe('running')
    expect(movementKindFromSpeed(Number.NaN)).toBe('unknown')
  })
})

describe('validateMatchFile', () => {
  it('accepts the generated template unchanged', () => {
    const result = validateMatchFile(buildTemplateMatchFile())
    expect(result.ok).toBe(true)
    expect(result.accepted).toHaveLength(1)
    expect(result.issues).toHaveLength(0)
  })

  it('rejects a non-object payload', () => {
    expect(validateMatchFile(null).ok).toBe(false)
    expect(validateMatchFile('nope').ok).toBe(false)
    expect(validateMatchFile([]).ok).toBe(false)
  })

  it('rejects a file whose session_valid is false', () => {
    const result = validateMatchFile({
      ...buildTemplateMatchFile(),
      session_valid: false,
    })
    expect(result.ok).toBe(false)
    expect(result.issues.some((i) => i.path === '$.session_valid')).toBe(true)
  })

  it('filters out rolled-back rows where in_grid is false', () => {
    const result = validateMatchFile({
      ...buildTemplateMatchFile(),
      supplements: [row(), row({ grid_event_id: 'e2', in_grid: false })],
    })
    expect(result.ok).toBe(true)
    expect(result.accepted).toHaveLength(1)
    expect(result.filteredCount).toBe(1)
  })

  it('refuses any row carrying a fabricated landing position', () => {
    const result = validateMatchFile({
      ...buildTemplateMatchFile(),
      supplements: [{ ...row(), landingPosition: { x: 1, y: 2 } }],
    })
    expect(result.ok).toBe(false)
    expect(
      result.issues.some((i) => i.message.includes('Landing positions are not')),
    ).toBe(true)
  })

  it('reports missing interpolated geometry instead of crashing', () => {
    const result = validateMatchFile({
      ...buildTemplateMatchFile(),
      supplements: [{ ...row(), interpolated: undefined }],
    })
    expect(result.ok).toBe(false)
    expect(result.issues.some((i) => i.path.endsWith('.interpolated'))).toBe(true)
  })

  it('reports a supplements field that is not an array', () => {
    const result = validateMatchFile({ ...buildTemplateMatchFile(), supplements: {} })
    expect(result.ok).toBe(false)
    expect(result.accepted).toHaveLength(0)
  })
})

describe('adaptSupplement', () => {
  it('converts view vector to radians and never invents a landing point', () => {
    const event = adaptSupplement(row())
    // view (0,1) -> +y axis -> 90 degrees in radians.
    expect(event.viewDirection).toBeCloseTo(Math.PI / 2, 10)
    expect(event.castPosition).toEqual({ x: 10, y: 20 })
    expect(event.plane).toBe('ground')
    expect('landingPosition' in event).toBe(false)
  })

  it('reports a stationary caster with a null heading', () => {
    const event = adaptSupplement(row())
    expect(event.movement.speed).toBe(0)
    expect(event.movement.heading).toBeNull()
    expect(event.movement.state).toBe('stationary')
  })

  it('derives heading and speed from the velocity vector', () => {
    const event = adaptSupplement(
      row({
        interpolated: {
          position: { x: 0, y: 0, z: ELEVATED_Z_THRESHOLD },
          view: { x: 1, y: 0, z: 0 },
          velocity: { x: 150, y: 0, z: 0 },
          weight: 0.5,
        },
      }),
    )
    expect(event.movement.speed).toBeCloseTo(150, 10)
    expect(event.movement.heading).toBeCloseTo(0, 10)
    expect(event.movement.state).toBe('running')
    expect(event.plane).toBe('elevated')
  })
})
