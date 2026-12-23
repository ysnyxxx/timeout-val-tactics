import { describe, expect, it } from 'vitest'

import {
  ENEMY_OP_ID,
  ROSTER,
  ROUND_LENGTH,
  ROUND_PHASES,
  formatClock,
  lerpAngle,
  phaseAt,
  phaseSegments,
  samplePlayer,
  samplePlayers,
  scrubPct,
} from '../roster.ts'
import { firstWall, reachMap } from '../../engine/reach.ts'
import { MAP_GEOMETRY, isWalkable } from '../sampleData.ts'

describe('roster shape', () => {
  it('fields a full 5v5', () => {
    expect(ROSTER).toHaveLength(10)
    expect(ROSTER.filter((p) => p.team === 'attack')).toHaveLength(5)
    expect(ROSTER.filter((p) => p.team === 'defense')).toHaveLength(5)
  })

  it('gives each side one of every role', () => {
    for (const team of ['attack', 'defense'] as const) {
      const roles = ROSTER.filter((p) => p.team === team).map((p) => p.role).sort()
      expect(roles).toEqual(['CT', 'DU', 'IN', 'OP', 'SE'])
    }
  })

  it('uses placeholder handles, never a real player or agent name', () => {
    for (const player of ROSTER) {
      expect(player.handle).toMatch(/^(ATK|DEF)-[1-5]$/)
    }
  })

  it('has a unique id per player and a findable enemy Operator', () => {
    expect(new Set(ROSTER.map((p) => p.id)).size).toBe(10)
    const op = ROSTER.find((p) => p.id === ENEMY_OP_ID)
    expect(op).toBeDefined()
    expect(op!.team).toBe('defense')
    expect(op!.role).toBe('OP')
  })

  it('keeps every keyframe sorted and inside the round', () => {
    for (const player of ROSTER) {
      expect(player.path.length).toBeGreaterThan(1)
      for (let i = 1; i < player.path.length; i++) {
        expect(player.path[i]!.t).toBeGreaterThan(player.path[i - 1]!.t)
      }
      expect(player.path[0]!.t).toBe(0)
      expect(player.path[player.path.length - 1]!.t).toBe(ROUND_LENGTH)
    }
  })
})

describe('paths stay on the floor', () => {
  it('never walks a keyframe through a wall', () => {
    for (const player of ROSTER) {
      for (const frame of player.path) {
        expect(
          isWalkable(frame.at),
          `${player.id} @ t=${frame.t} is off the floor`,
        ).toBe(true)
      }
    }
  })

  it('never crosses a full-height wall between keyframes', () => {
    const map = reachMap(MAP_GEOMETRY)
    for (const player of ROSTER) {
      player.path.slice(1).forEach((to, i) => {
        const from = player.path[i]!
        const dx = to.at.x - from.at.x
        const dy = to.at.y - from.at.y
        const wall = firstWall(map, from.at, Math.atan2(dy, dx))
        expect(wall?.d ?? Infinity, `${player.id} after t=${from.t}`).toBeGreaterThan(Math.hypot(dx, dy))
      })
    }
  })

  it('keeps every interpolated position walkable across the whole round', () => {
    for (let t = 0; t <= ROUND_LENGTH; t += 0.25) {
      for (const snapshot of samplePlayers(t)) {
        expect(
          isWalkable(snapshot.at),
          `${snapshot.id} @ t=${t.toFixed(2)} drifted off the floor`,
        ).toBe(true)
      }
    }
  })
})

describe('sampling is deterministic', () => {
  it('returns identical output for the same timestamp', () => {
    expect(samplePlayers(4.37)).toEqual(samplePlayers(4.37))
  })

  it('clamps before the start and after the end', () => {
    const player = ROSTER[0]!
    const first = player.path[0]!
    const last = player.path[player.path.length - 1]!
    expect(samplePlayer(player, -5).at).toEqual(first.at)
    expect(samplePlayer(player, 999).at).toEqual(last.at)
  })

  it('lands exactly on an authored keyframe at its own timestamp', () => {
    for (const player of ROSTER) {
      for (const frame of player.path) {
        const snap = samplePlayer(player, frame.t)
        expect(snap.at.x).toBeCloseTo(frame.at.x, 6)
        expect(snap.at.y).toBeCloseTo(frame.at.y, 6)
      }
    }
  })

  it('moves monotonically between two keyframes', () => {
    const player = ROSTER.find((p) => p.id === 'a-du')!
    const a = samplePlayer(player, 0.5).at
    const b = samplePlayer(player, 1.5).at
    const c = samplePlayer(player, 2.5).at
    expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeGreaterThan(0)
    expect(Math.hypot(c.x - b.x, c.y - b.y)).toBeGreaterThan(0)
  })

  it('always returns all ten players', () => {
    for (const t of [0, 1.1, 6, 11.9, 12]) {
      expect(samplePlayers(t)).toHaveLength(10)
    }
  })
})

describe('angle interpolation', () => {
  it('takes the short way around the circle', () => {
    // 350deg -> 10deg should pass through 0, not sweep backwards.
    const a = (350 * Math.PI) / 180
    const b = (10 * Math.PI) / 180
    const mid = lerpAngle(a, b, 0.5)
    expect(Math.cos(mid)).toBeCloseTo(1, 6)
  })

  it('is the identity at the endpoints', () => {
    expect(lerpAngle(1.2, 2.4, 0)).toBeCloseTo(1.2, 9)
    expect(lerpAngle(1.2, 2.4, 1)).toBeCloseTo(2.4, 9)
  })
})

describe('phases', () => {
  it('names the four authored beats', () => {
    expect(ROUND_PHASES.map((p) => p.short)).toEqual([
      'SETUP',
      'DART',
      'SMOKE',
      'EXECUTE',
    ])
  })

  it('resolves a timestamp to the phase it falls in', () => {
    expect(phaseAt(0).short).toBe('SETUP')
    expect(phaseAt(2.9).short).toBe('SETUP')
    expect(phaseAt(3).short).toBe('DART')
    expect(phaseAt(6.5).short).toBe('SMOKE')
    expect(phaseAt(12).short).toBe('EXECUTE')
  })
})

describe('formatClock', () => {
  it('renders m:ss', () => {
    expect(formatClock(0)).toBe('0:00')
    expect(formatClock(9.7)).toBe('0:09')
    expect(formatClock(65)).toBe('1:05')
  })
})

describe('scrubber geometry', () => {
  it('tiles the track exactly, with no gap or overflow', () => {
    const total = phaseSegments().reduce((sum, s) => sum + s.pct, 0)
    expect(total).toBeCloseTo(100, 9)
  })

  it('gives one segment per authored phase, all positive', () => {
    const segments = phaseSegments()
    expect(segments).toHaveLength(ROUND_PHASES.length)
    for (const segment of segments) expect(segment.pct).toBeGreaterThan(0)
  })

  it('lines each tick up with the start of its own segment', () => {
    let cursor = 0
    for (const segment of phaseSegments()) {
      expect(scrubPct(segment.phase.at)).toBeCloseTo(cursor, 9)
      cursor += segment.pct
    }
    expect(cursor).toBeCloseTo(100, 9)
  })

  it('clamps the playhead to the track', () => {
    expect(scrubPct(-10)).toBe(0)
    expect(scrubPct(0)).toBe(0)
    expect(scrubPct(ROUND_LENGTH)).toBe(100)
    expect(scrubPct(ROUND_LENGTH + 50)).toBe(100)
    expect(scrubPct(ROUND_LENGTH / 2)).toBeCloseTo(50, 9)
  })
})

describe('the scrubbed Operator drives a real angle', () => {
  it('moves and re-aims the enemy Operator across the round', () => {
    const start = samplePlayers(0).find((p) => p.id === ENEMY_OP_ID)!
    const end = samplePlayers(ROUND_LENGTH).find((p) => p.id === ENEMY_OP_ID)!
    expect(Math.hypot(end.at.x - start.at.x, end.at.y - start.at.y)).toBeGreaterThan(5)
    expect(Math.abs(end.facing - start.facing)).toBeGreaterThan(0.01)
  })

  it('keeps the Operator on walkable floor the whole way', () => {
    for (let t = 0; t <= ROUND_LENGTH; t += 0.5) {
      const op = samplePlayers(t).find((p) => p.id === ENEMY_OP_ID)!
      expect(isWalkable(op.at)).toBe(true)
    }
  })
})
