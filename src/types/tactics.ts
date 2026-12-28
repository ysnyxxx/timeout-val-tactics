/**
 * TIMEOUT — core tactical domain types.
 *
 * Pure type/constant module: no React, no DOM, no I/O.
 *
 * ANGLE UNIT CONVENTION
 *   Every bare angle field (`aimAngle`, `viewDirection`, `heading`) is in
 *   RADIANS, measured counter-clockwise from the +x axis. The only exception
 *   is `fovDeg`, whose name carries the `Deg` suffix precisely because it is
 *   the odd one out. Use `degToRad` / `radToDeg` at the boundaries.
 */

/**
 * Which horizontal slice of the map a thing lives on.
 *
 * Ascent is a 3D map but our engine is a 2D planar approximation, so we model
 * elevation as two discrete planes rather than a continuous Z. This is the
 * minimum needed to avoid claiming a ground-level smoke blocks a Heaven angle.
 */
export type ElevationPlane = 'ground' | 'elevated'

/** A point or direction in map space (same space as the SVG `viewBox`). */
export interface Vec2 {
  readonly x: number
  readonly y: number
}

/**
 * A static piece of map geometry that occludes line of sight.
 *
 * Authored by us from the map art — this is NOT GRID data.
 */
export interface WallSegment {
  readonly id: string
  /** First endpoint. */
  readonly a: Vec2
  /** Second endpoint. */
  readonly b: Vec2
  /**
   * Which planes this geometry occludes. Full-height walls block both planes;
   * an Ascent half-wall or box blocks `ground` only.
   */
  readonly blocks: readonly ElevationPlane[]
  /** Optional human callout for debugging / the wall-collision overlay. */
  readonly callout?: string
}

/**
 * A deployed smoke, modelled as a circle on one elevation plane.
 *
 * `plane` is load-bearing: see `smokeOccludesPlane` in the raycast engine.
 */
export interface SmokeCircle {
  readonly id: string
  readonly center: Vec2
  readonly radius: number
  readonly plane: ElevationPlane
  /** When true the coach has pinned this smoke; the canvas must not drag it. */
  readonly locked: boolean
  /**
   * Explicit opt-in for a `ground` smoke that is tall enough to also occlude
   * the `elevated` plane. Defaults to `false` — a ground smoke must NOT
   * silently block a Heaven angle.
   */
  readonly blocksElevated?: boolean
}

/**
 * An enemy Operator (sniper) whose sightline we clip.
 *
 * `position` + `plane` together say where the angle is held from.
 */
export interface OperatorNode {
  readonly id: string
  readonly position: Vec2
  readonly plane: ElevationPlane
  /** Radians, CCW from +x. See the angle-unit convention above. */
  readonly aimAngle: number
  /** Total cone width in DEGREES. */
  readonly fovDeg: number
  /** Maximum sightline length in map units. */
  readonly range: number
  readonly label?: string
}

/** Coarse movement state at the moment of a cast. Sourced from GRID. */
export type MovementKind =
  | 'stationary'
  | 'walking'
  | 'running'
  | 'jumping'
  | 'unknown'

/** How the caster was moving when the ability went out. Sourced from GRID. */
export interface MovementState {
  /** Map units per second at cast time. */
  readonly speed: number
  /** Radians CCW from +x, or `null` when stationary / unknown. */
  readonly heading: number | null
  readonly state: MovementKind
}

/** Abilities in MVP scope. Molt/Delay is deliberately cut. */
export type AbilityKind = 'smoke' | 'flash' | 'recon' | 'other'

/**
 * One historical ability cast, exactly as GRID/Riot can actually report it.
 *
 * ⚠️ There is intentionally NO landing-position field. GRID does not provide
 * exact ability landing locations — only where the player stood, where they
 * looked, and how they were moving. Adding a landing field would be
 * fabricated data. See `docs/schema-notes.md`.
 */
export interface HistoricalCastEvent {
  readonly id: string
  readonly roundId: string
  readonly ability: AbilityKind
  /** REAL GRID DATA — where the caster was standing. */
  readonly castPosition: Vec2
  /** REAL GRID DATA — radians CCW from +x. */
  readonly viewDirection: number
  /** REAL GRID DATA — movement at cast time. */
  readonly movement: MovementState
  /** Defaults to `ground` when the source has no elevation channel. */
  readonly plane?: ElevationPlane
  readonly playerId?: string
}

/** The three reactions the OP Profiler ranks. */
export type ReactionKind = 'retreat' | 'reposition' | 'repeek'

/** Below this total sample count an estimate is flagged as low-confidence. */
export const LOW_SAMPLE_THRESHOLD = 8

/** Below this total sample count we refuse to produce a number at all. */
export const INSUFFICIENT_DATA_THRESHOLD = 3

/**
 * One ranked reaction estimate.
 *
 * Honesty contract — enforced by `computeReactionDistribution`:
 *   - `sampleCount` (n) is ALWAYS populated.
 *   - `lowSample` is true when n < LOW_SAMPLE_THRESHOLD (8).
 *   - When n < INSUFFICIENT_DATA_THRESHOLD (3), `insufficientData` is true
 *     and `probability` is `null`. The UI must render an "insufficient data"
 *     state rather than a bar. We do not guess.
 */
export interface PredictionResult {
  readonly reaction: ReactionKind
  /** 0..1, or `null` when we refuse to estimate. */
  readonly probability: number | null
  /** Total sample size n backing this estimate. */
  readonly sampleCount: number
  /** n < 8 — show the estimate, but visibly tag it. */
  readonly lowSample: boolean
  /** n < 3 — show no number at all. */
  readonly insufficientData: boolean
  /** Raw observations of THIS reaction within the n samples. */
  readonly observedCount: number
  /** Plain-language provenance for the Evidence drawer. */
  readonly evidenceNote: string
}

/** Degrees → radians. */
export function degToRad(deg: number): number {
  return (deg * Math.PI) / 180
}

/** Radians → degrees. */
export function radToDeg(rad: number): number {
  return (rad * 180) / Math.PI
}

/* ===========================================================================
 * Sprint 2 - application / scenario types
 * ======================================================================== */

/** Which side our team is playing. */
/** The screens in the top bar. */
export type Workspace = 'scout' | 'counter' | 'sandbox' | 'tactics' | 'teams'

export type Side = 'attack' | 'defense'

/** Site filter in the top bar. */
export type SiteFilter = 'all' | 'a' | 'mid' | 'b'

/** Placeable utility in MVP scope. Molt/Delay is deliberately CUT. */
export type UtilityKind = 'smoke' | 'flash' | 'recon'

/** A utility the coach has placed on the sandbox canvas. */
export interface PlacedUtility {
  readonly id: string
  readonly kind: UtilityKind
  readonly center: Vec2
  readonly radius: number
  readonly plane: ElevationPlane
  readonly locked: boolean
  /** Ground utility explicitly tall enough to also occlude the elevated plane. */
  readonly blocksElevated?: boolean
}

/** Canvas layer visibility toggles. */
export interface LayerToggles {
  readonly opSightlines: boolean
  readonly castOrigin: boolean
  readonly wallCollision: boolean
  readonly calloutNames: boolean
}

/** A named map region, used by the site filter and callout labels. */
export interface MapCallout {
  readonly id: string
  readonly name: string
  readonly position: Vec2
  readonly plane: ElevationPlane
  readonly site: Exclude<SiteFilter, 'all'>
}

/** A curated starting setup for the sandbox. */
export interface SandboxPreset {
  readonly id: string
  readonly name: string
  readonly description: string
  readonly side: Side
  readonly site: Exclude<SiteFilter, 'all'>
  readonly utilities: readonly PlacedUtility[]
  readonly operators: readonly OperatorNode[]
}

/** An opponent profile backed by synthetic sample data. */
export interface SampleTeam {
  readonly id: string
  readonly name: string
  readonly playstyle: string
  readonly players: readonly SamplePlayer[]
  readonly castEvents: readonly HistoricalCastEvent[]
}

/** One profiled opponent player. */
export interface SamplePlayer {
  readonly id: string
  readonly handle: string
  readonly role: string
  /** Share of rounds this player bought an Operator, 0..1. */
  readonly opBuyRate: number
  /** Rounds observed backing `opBuyRate`. */
  readonly opBuyRounds: number
  /** Favourite holding spots, ranked 1-3. */
  readonly favoriteSpots: readonly Vec2[]
  /** Historical reactions used by the reaction model. */
  readonly reactions: readonly { readonly roundId: string; readonly reaction: ReactionKind }[]
}

/** Why the previous round was lost - step 2 of the Timeout trigger bar. */
export type LossReason =
  | 'picked-by-op'
  | 'aggro-push'
  | 'utility-stalled'
  | 'retake-failed'

/** The adjustment the coach wants - step 3 of the Timeout trigger bar. */
export type Adjustment = 'fast-execute' | 'default-bait' | 'mid-split'

/** A 10-second spoken IGL script for the Timeout HUD. */
export interface CalloutScript {
  readonly id: string
  readonly side: Side
  readonly lossReason: LossReason
  readonly adjustment: Adjustment
  /** The line the coach reads aloud. */
  readonly script: string
  /** Three short execution checks shown under the script. */
  readonly checklist: readonly [string, string, string]
  /** Bold route arrow drawn on the minimal Timeout map. */
  readonly routeArrow: readonly [Vec2, Vec2]
  /** Exactly two numbered utility circles. */
  readonly utilityMarks: readonly [Vec2, Vec2]
  /** The single red warning X. */
  readonly warningMark: Vec2
  /** What the warning X means, in words (never colour alone). */
  readonly warningLabel: string
  /**
   * Caption under each numbered circle, e.g. "1 · DART".
   * Kept to 11 characters or fewer so it can never exceed the crop's
   * `labelHalfWidth` and clip at the map edge.
   */
  readonly utilityLabels: readonly [string, string]
  /** Short caption under the warning X, e.g. "✕ HEAVEN OP". */
  readonly warningLabelShort: string
  /** Badge shown top-left of the Timeout map, e.g. "ASCENT · A SITE". */
  readonly siteLabel: string
}
