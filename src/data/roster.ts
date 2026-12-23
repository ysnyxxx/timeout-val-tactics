/**
 * TIMEOUT - 5v5 roster and deterministic round playback.
 *
 * ORIGINAL TOKENS. Players are abstract circles carrying a two-letter ROLE
 * slug (DU / IN / CT / SE / OP). There are no Riot agent portraits, no agent
 * names, and no player likenesses - the handles are obvious placeholders.
 *
 * The timeline is a pure function of time: `samplePlayers(t)` returns the same
 * positions for the same `t`, whether that `t` came from pressing Play or from
 * dragging the scrubber. Nothing here holds state.
 */

import type { Vec2 } from '../types/tactics.ts'

export type Team = 'attack' | 'defense'

/** Two-letter role slug drawn inside the token. */
export type RoleSlug = 'DU' | 'IN' | 'CT' | 'SE' | 'OP'

/** One position + facing at a moment in the round. */
export interface Keyframe {
  readonly t: number
  readonly at: Vec2
  /** Facing in DEGREES here for authoring comfort; converted on sample. */
  readonly faceDeg: number
}

export interface RosterPlayer {
  readonly id: string
  readonly handle: string
  readonly team: Team
  readonly role: RoleSlug
  /** Sorted by `t`. */
  readonly path: readonly Keyframe[]
}

/** A sampled player at some scrub position. */
export interface PlayerSnapshot {
  readonly id: string
  readonly handle: string
  readonly team: Team
  readonly role: RoleSlug
  readonly at: Vec2
  /** Facing in RADIANS, matching the project-wide angle convention. */
  readonly facing: number
}

/** Total scrubbable length of the authored round, in seconds. */
export const ROUND_LENGTH = 12

/** A labelled moment on the scrubber. */
export interface RoundPhase {
  readonly id: string
  readonly at: number
  readonly label: string
  readonly short: string
}

export const ROUND_PHASES: readonly RoundPhase[] = [
  { id: 'ph-setup', at: 0, label: 'OP holds the angle', short: 'SETUP' },
  { id: 'ph-dart', at: 3, label: 'Dart scans the site', short: 'DART' },
  { id: 'ph-smoke', at: 6, label: 'Smoke blocks the OP', short: 'SMOKE' },
  { id: 'ph-exec', at: 9, label: 'Team hits A', short: 'EXECUTE' },
]

/** The phase covering a given timestamp. */
export function phaseAt(t: number): RoundPhase {
  let current = ROUND_PHASES[0]!
  for (const phase of ROUND_PHASES) {
    if (t >= phase.at) current = phase
  }
  return current
}

function kf(t: number, x: number, y: number, faceDeg: number): Keyframe {
  return { t, at: { x, y }, faceDeg }
}

/**
 * The authored round: five attackers executing A through A Main, into five
 * defenders anchored on the angle.
 *
 * Every keyframe sits inside the floor of the Ascent map - `roster.test.ts`
 * asserts it, so a path can never drift through a wall.
 */
export const ROSTER: readonly RosterPlayer[] = [
  // ---- Attack (cyan) -----------------------------------------------------
  {
    id: 'a-du', handle: 'ATK-1', team: 'attack', role: 'DU',
    path: [
      kf(0, 648, 744, 270), kf(1.9, 648, 648, 355), kf(3, 702, 642, 270), kf(6, 702, 558, 275),
      kf(7.9, 708, 492, 335), kf(9, 744, 474, 355), kf(10.5, 810, 468, 270), kf(12, 810, 402, 280),
    ],
  },
  {
    id: 'a-in', handle: 'ATK-2', team: 'attack', role: 'IN',
    path: [
      kf(0, 618, 768, 285), kf(2.2, 648, 648, 10), kf(2.8, 684, 654, 45), kf(3, 690, 660, 285),
      kf(6, 714, 582, 265), kf(8.8, 702, 486, 315), kf(9, 708, 480, 355), kf(12, 792, 474, 320),
    ],
  },
  {
    id: 'a-ct', handle: 'ATK-3', team: 'attack', role: 'CT',
    path: [
      kf(0, 558, 774, 335), kf(3, 648, 732, 270), kf(4.9, 648, 648, 335), kf(6, 690, 630, 280),
      kf(9, 702, 540, 275), kf(10.7, 708, 492, 350), kf(12, 744, 486, 0),
    ],
  },
  {
    id: 'a-se', handle: 'ATK-4', team: 'attack', role: 'SE',
    path: [
      kf(0, 522, 744, 10), kf(3, 612, 756, 300), kf(3.8, 636, 714, 280), kf(5, 648, 648, 5),
      kf(5.9, 696, 654, 45), kf(6, 702, 660, 285), kf(9, 720, 588, 260), kf(12, 702, 498, 300),
    ],
  },
  {
    id: 'a-op', handle: 'ATK-5', team: 'attack', role: 'OP',
    path: [
      kf(0, 468, 798, 355), kf(3, 588, 786, 305), kf(4.2, 636, 720, 280), kf(5.3, 648, 648, 0),
      kf(5.5, 666, 648, 70), kf(6, 678, 678, 280), kf(9, 690, 612, 280), kf(11.7, 708, 492, 0),
      kf(12, 720, 492, 0),
    ],
  },

  // ---- Defense (coral) ---------------------------------------------------
  // `d-op` is THE enemy Operator: the angle the sandbox raycasts against.
  {
    id: 'd-op', handle: 'DEF-1', team: 'defense', role: 'OP',
    path: [
      kf(0, 888, 480, 180), kf(3, 885, 480, 180), kf(6, 882, 486, 182), kf(9, 876, 486, 184),
      kf(12, 864, 480, 184),
    ],
  },
  {
    id: 'd-heaven', handle: 'DEF-2', team: 'defense', role: 'SE',
    path: [
      kf(0, 816, 258, 90), kf(3, 819, 258, 95), kf(6, 822, 264, 100), kf(9, 828, 264, 105),
      kf(12, 834, 264, 108),
    ],
  },
  {
    id: 'd-site', handle: 'DEF-3', team: 'defense', role: 'CT',
    path: [
      kf(0, 798, 330, 110), kf(3, 792, 336, 108), kf(6, 792, 348, 100), kf(9, 786, 354, 90),
      kf(12, 792, 366, 80),
    ],
  },
  {
    id: 'd-mid', handle: 'DEF-4', team: 'defense', role: 'IN',
    path: [
      kf(0, 486, 402, 90), kf(3, 486, 414, 90), kf(6, 486, 432, 80), kf(9, 504, 450, 60),
      kf(12, 522, 480, 45),
    ],
  },
  {
    id: 'd-b', handle: 'DEF-5', team: 'defense', role: 'DU',
    path: [
      kf(0, 204, 330, 20), kf(3, 210, 324, 20), kf(6, 228, 312, 25), kf(9, 246, 312, 30),
      kf(12, 240, 318, 35),
    ],
  },
]

/** The enemy Operator the sandbox duel is built around. */
export const ENEMY_OP_ID = 'd-op'

/** Shortest-arc interpolation between two angles, in radians. */
export function lerpAngle(a: number, b: number, k: number): number {
  const twoPi = Math.PI * 2
  const delta = ((b - a) % twoPi + twoPi + Math.PI) % twoPi - Math.PI
  return a + delta * k
}

/** Sample one player's position and facing at time `t`. */
export function samplePlayer(player: RosterPlayer, t: number): PlayerSnapshot {
  const path = player.path
  const first = path[0]!
  const last = path[path.length - 1]!

  const base = {
    id: player.id,
    handle: player.handle,
    team: player.team,
    role: player.role,
  }

  if (t <= first.t) {
    return { ...base, at: first.at, facing: (first.faceDeg * Math.PI) / 180 }
  }
  if (t >= last.t) {
    return { ...base, at: last.at, facing: (last.faceDeg * Math.PI) / 180 }
  }

  for (let i = 0; i < path.length - 1; i++) {
    const from = path[i]!
    const to = path[i + 1]!
    if (t < from.t || t > to.t) continue

    const span = to.t - from.t
    const k = span <= 0 ? 0 : (t - from.t) / span
    // Smoothstep keeps tokens from snapping direction at each keyframe.
    const e = k * k * (3 - 2 * k)

    return {
      ...base,
      at: {
        x: from.at.x + (to.at.x - from.at.x) * e,
        y: from.at.y + (to.at.y - from.at.y) * e,
      },
      facing: lerpAngle(
        (from.faceDeg * Math.PI) / 180,
        (to.faceDeg * Math.PI) / 180,
        e,
      ),
    }
  }

  return { ...base, at: last.at, facing: (last.faceDeg * Math.PI) / 180 }
}

/**
 * Sample the whole roster at `t`.
 *
 * Pure and deterministic: pressing Play and dragging the scrubber to the same
 * timestamp produce identical output.
 */
export function samplePlayers(t: number): readonly PlayerSnapshot[] {
  return ROSTER.map((player) => samplePlayer(player, t))
}

/** Format a scrub position as `m:ss`. */
export function formatClock(t: number): string {
  const whole = Math.max(0, Math.floor(t))
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}

/** One coloured span of the scrubber track. */
export interface PhaseSegment {
  readonly phase: RoundPhase
  /** Width as a percentage of the whole round. */
  readonly pct: number
}

/**
 * Split the round into one track segment per phase.
 *
 * Pure so the scrubber's geometry is unit-testable: the segments must tile the
 * bar exactly, with no gap and no overflow, or the tick markers stop lining up
 * with the colours behind them.
 */
export function phaseSegments(): readonly PhaseSegment[] {
  return ROUND_PHASES.map((phase, i) => {
    const next = ROUND_PHASES[i + 1]?.at ?? ROUND_LENGTH
    return { phase, pct: ((next - phase.at) / ROUND_LENGTH) * 100 }
  })
}

/** Where a timestamp sits along the track, as a percentage. */
export function scrubPct(t: number): number {
  const clamped = Math.min(ROUND_LENGTH, Math.max(0, t))
  return (clamped / ROUND_LENGTH) * 100
}
