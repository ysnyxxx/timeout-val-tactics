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
  { id: 'ph-setup', at: 0, label: 'Setup — OP holds the angle', short: 'SETUP' },
  { id: 'ph-dart', at: 3, label: 'Recon Dart scans the site', short: 'DART' },
  { id: 'ph-smoke', at: 6, label: 'Smoke lands — sightline clips', short: 'SMOKE' },
  { id: 'ph-exec', at: 9, label: 'Team executes onto A', short: 'EXECUTE' },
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
 * Every keyframe sits inside the walkable silhouette - `roster.test.ts`
 * asserts it, so a path can never drift through a wall.
 */
export const ROSTER: readonly RosterPlayer[] = [
  // ---- Attack (cyan) -----------------------------------------------------
  {
    id: 'a-du', handle: 'ATK-1', team: 'attack', role: 'DU',
    path: [
      kf(0, 470, 890, 300), kf(3, 615, 760, 320), kf(6, 640, 560, 350),
      kf(9, 760, 520, 20), kf(12, 812, 400, 300),
    ],
  },
  {
    id: 'a-in', handle: 'ATK-2', team: 'attack', role: 'IN',
    path: [
      kf(0, 520, 900, 300), kf(3, 620, 800, 320), kf(6, 650, 590, 350),
      kf(9, 730, 525, 15), kf(12, 800, 430, 305),
    ],
  },
  {
    id: 'a-ct', handle: 'ATK-3', team: 'attack', role: 'CT',
    path: [
      kf(0, 430, 880, 310), kf(3, 590, 820, 330), kf(6, 615, 650, 350),
      kf(9, 700, 530, 10), kf(12, 790, 470, 320),
    ],
  },
  {
    id: 'a-se', handle: 'ATK-4', team: 'attack', role: 'SE',
    path: [
      kf(0, 560, 910, 290), kf(3, 640, 840, 300), kf(6, 660, 700, 330),
      kf(9, 670, 560, 0), kf(12, 740, 520, 350),
    ],
  },
  {
    id: 'a-op', handle: 'ATK-5', team: 'attack', role: 'OP',
    path: [
      kf(0, 400, 870, 300), kf(3, 580, 840, 310), kf(6, 600, 700, 340),
      kf(9, 620, 580, 5), kf(12, 640, 540, 10),
    ],
  },

  // ---- Defense (coral) ---------------------------------------------------
  // `d-op` is THE enemy Operator: the angle the sandbox raycasts against.
  {
    id: 'd-op', handle: 'DEF-1', team: 'defense', role: 'OP',
    path: [
      kf(0, 812, 500, 190), kf(3, 812, 498, 192), kf(6, 816, 492, 196),
      kf(9, 802, 478, 202), kf(12, 794, 462, 208),
    ],
  },
  {
    id: 'd-heaven', handle: 'DEF-2', team: 'defense', role: 'SE',
    path: [
      kf(0, 652, 200, 130), kf(3, 656, 206, 134), kf(6, 660, 212, 138),
      kf(9, 666, 218, 128), kf(12, 672, 222, 124),
    ],
  },
  {
    id: 'd-site', handle: 'DEF-3', team: 'defense', role: 'CT',
    path: [
      kf(0, 760, 282, 225), kf(3, 756, 288, 220), kf(6, 750, 296, 212),
      kf(9, 744, 304, 200), kf(12, 752, 312, 186),
    ],
  },
  {
    id: 'd-mid', handle: 'DEF-4', team: 'defense', role: 'IN',
    path: [
      kf(0, 490, 460, 95), kf(3, 492, 478, 90), kf(6, 498, 508, 70),
      kf(9, 520, 540, 35), kf(12, 548, 556, 20),
    ],
  },
  {
    id: 'd-b', handle: 'DEF-5', team: 'defense', role: 'DU',
    path: [
      kf(0, 250, 762, 20), kf(3, 258, 748, 15), kf(6, 276, 712, 350),
      kf(9, 300, 668, 340), kf(12, 318, 620, 335),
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
