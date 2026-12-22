/**
 * TIMEOUT - Auto-Counter OP tactical solver.
 *
 * Pure TypeScript. ZERO React / DOM / I/O imports, and no dependency on
 * `src/data/` - map landmarks are passed in, so the engine stays reusable.
 *
 * WHAT THIS DOES
 * Given the enemy Operator(s) holding an angle, it searches a deterministic
 * grid of candidate smoke positions, scores each one with the SAME planar
 * raycast the UI uses, and returns the best placement plus the exact
 * before -> after delta.
 *
 * WHAT THIS DOES NOT DO
 * It does not invent occlusion. Only Smoke occludes line of sight; Flash and
 * Recon Dart are recommended as information/support plays and are explicitly
 * reported as such. A ground smoke can never close an elevated angle - when
 * one remains open the solver says so in the verdict rather than quietly
 * reporting a better number.
 *
 * Determinism: the candidate grid is generated in a fixed order and ties are
 * broken by (score, x, y), so the same input always yields the same plan.
 */

import type {
  ElevationPlane,
  OperatorNode,
  PlacedUtility,
  SmokeCircle,
  UtilityKind,
  Vec2,
  WallSegment,
} from '../types/tactics.ts'
import type { PreparedWalls } from './raycast.ts'
import { computePlanarSightline, prepareWalls } from './raycast.ts'
import type { ReactionSample } from './reactionModel.ts'
import { computeReactionDistribution } from './reactionModel.ts'

/** Coarse sweep spacing, in map units. */
export const COARSE_STEP = 52

/** How many refinement rounds to run around the best coarse candidate. */
export const REFINE_ROUNDS = 2

/** Rays used while searching. Lower than the UI would be, but still honest. */
export const SOLVER_RAY_COUNT = 120

/**
 * Floor on how close a planned smoke may sit to an Operator eye, as a
 * multiple of the smoke radius.
 *
 * See `minStandoffFor` for the rule that actually binds.
 */
export const DEFAULT_STANDOFF = 1.2

/**
 * The closest a smoke may be planned to this Operator.
 *
 * A smoke of radius r at distance d subtends asin(r / d) either side of the
 * eye. Let that exceed the cone half-angle and the smoke is simply pasted
 * over the lens: the solver scores a perfect block for dropping utility on
 * the shooter rather than cutting the angle downrange. Technically the model
 * agrees, but it is not a call a coach can make, and a flat 100% is a number
 * no one trusts.
 *
 * So we require d >= r / sin(halfFov): the smoke may exactly fill the angle,
 * never blanket it. That still allows a genuine full block when the geometry
 * earns it - it just has to be thrown at the choke, not at the player.
 */
export function minStandoffFor(operator: OperatorNode, radius: number): number {
  const halfFov = ((operator.fovDeg * Math.PI) / 180) / 2
  const sin = Math.sin(halfFov)
  const subtendLimit = sin > 1e-6 ? radius / sin : radius * DEFAULT_STANDOFF
  return Math.max(radius * DEFAULT_STANDOFF, subtendLimit)
}

/** A named map landmark, used only to phrase the verdict. */
export interface Landmark {
  readonly name: string
  readonly position: Vec2
  readonly plane?: ElevationPlane
}

export interface AutoCounterInput {
  /** Enemy Operators we are trying to take the angle away from. */
  readonly operators: readonly OperatorNode[]
  readonly walls: readonly WallSegment[] | PreparedWalls
  /** Utility already on the map; kept, and counted in the "before" baseline. */
  readonly existingUtilities: readonly PlacedUtility[]
  /** Remaining charges per utility kind. The solver never overspends. */
  readonly charges: Readonly<Record<UtilityKind, number>>
  /** Historical reactions backing the re-peek delta. */
  readonly samples: readonly ReactionSample[]
  /** Smoke radius to plan with. */
  readonly smokeRadius: number
  /** Recon radius to plan with. */
  readonly reconRadius?: number
  /** Landmarks used to name positions in the verdict. */
  readonly landmarks?: readonly Landmark[]
  /** Search bounds; defaults to the operators' reachable area. */
  readonly bounds?: Bounds
  readonly coarseStep?: number
  /**
   * Minimum distance between a planned smoke centre and an Operator eye,
   * as a multiple of the smoke radius. Defaults to `DEFAULT_STANDOFF`.
   */
  readonly standoffFactor?: number
}

export interface Bounds {
  readonly minX: number
  readonly minY: number
  readonly maxX: number
  readonly maxY: number
}

/** Per-operator before/after, so nothing is hidden behind an average. */
export interface OperatorDelta {
  readonly operatorId: string
  readonly label: string
  readonly plane: ElevationPlane
  readonly before: number
  readonly after: number
  /** True when this operator's angle is still open after the plan. */
  readonly stillOpen: boolean
  /** True when it is open specifically because it sits on a higher plane. */
  readonly openBecauseElevated: boolean
}

export interface SuggestedPlacement {
  readonly kind: UtilityKind
  readonly center: Vec2
  readonly radius: number
  readonly plane: ElevationPlane
  /** Why this one, in a few words - shown on the map chip. */
  readonly rationale: string
  /**
   * Whether this placement actually blocks line of sight. Only Smoke does.
   * Flash and Recon Dart are support plays and are labelled as such.
   */
  readonly occludes: boolean
  readonly nearestLandmark: string | null
}

export interface AutoCounterMetrics {
  /** Mean planar LOS blocked across the targeted operators, 0..100. */
  readonly losBlockedPct: number
  /** Re-peek probability 0..100, or null when the sample is too thin. */
  readonly rePeekPct: number | null
  readonly sampleCount: number
}

export interface AutoCounterResult {
  readonly placements: readonly SuggestedPlacement[]
  readonly before: AutoCounterMetrics
  readonly after: AutoCounterMetrics
  readonly losBlockedDelta: number
  /** After minus before, in percentage points; null when we refuse to guess. */
  readonly rePeekDelta: number | null
  readonly perOperator: readonly OperatorDelta[]
  /** One line a coach can read aloud. */
  readonly verdict: string
  readonly evaluatedCandidates: number
}

/** Only Smoke occludes. Flash blinds and Recon reveals; neither blocks LOS. */
function toOccluders(
  utilities: readonly PlacedUtility[],
  extra?: SmokeCircle,
): SmokeCircle[] {
  const out: SmokeCircle[] = utilities
    .filter((u) => u.kind === 'smoke')
    .map((u) => ({
      id: u.id,
      center: u.center,
      radius: u.radius,
      plane: u.plane,
      locked: u.locked,
      blocksElevated: u.blocksElevated,
    }))
  if (extra !== undefined) out.push(extra)
  return out
}

/** Mean blocked share across the operators we are countering. */
function meanBlocked(
  operators: readonly OperatorNode[],
  walls: PreparedWalls,
  smokes: readonly SmokeCircle[],
): number {
  if (operators.length === 0) return 0
  let total = 0
  for (const operator of operators) {
    total += computePlanarSightline({
      operator,
      walls,
      smokes,
      rayCount: SOLVER_RAY_COUNT,
    }).planarLosBlockedPct
  }
  return total / operators.length
}

/** Default search area: everywhere the operators could possibly see. */
function boundsForOperators(operators: readonly OperatorNode[]): Bounds {
  let minX = Number.POSITIVE_INFINITY
  let minY = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY

  for (const operator of operators) {
    minX = Math.min(minX, operator.position.x - operator.range)
    minY = Math.min(minY, operator.position.y - operator.range)
    maxX = Math.max(maxX, operator.position.x + operator.range)
    maxY = Math.max(maxY, operator.position.y + operator.range)
  }

  if (!Number.isFinite(minX)) return { minX: 0, minY: 0, maxX: 0, maxY: 0 }
  return { minX, minY, maxX, maxY }
}

/** Smallest absolute difference between two angles, in radians. */
function angleDelta(a: number, b: number): number {
  const twoPi = Math.PI * 2
  let diff = Math.abs(((a - b) % twoPi) + twoPi) % twoPi
  if (diff > Math.PI) diff = twoPi - diff
  return diff
}

/**
 * Cheap rejection test: can a smoke of `radius` at `point` possibly matter to
 * this operator at all?
 *
 * Skips anything out of range or outside the cone (widened by the angular size
 * of the smoke). This is what keeps a full-map sweep affordable - without it
 * we would run a 120-ray solve on candidates that cannot occlude anything.
 */
function couldMatter(
  operator: OperatorNode,
  point: Vec2,
  radius: number,
): boolean {
  const dx = point.x - operator.position.x
  const dy = point.y - operator.position.y
  const distance = Math.hypot(dx, dy)

  // Beyond the sightline entirely.
  if (distance > operator.range + radius) return false
  // Standing inside the smoke: always relevant.
  if (distance <= radius) return true

  const halfFov = ((operator.fovDeg * Math.PI) / 180) / 2
  // Angular half-width the smoke subtends from the operator's eye.
  const angularRadius = Math.asin(Math.min(1, radius / distance))
  const bearing = Math.atan2(dy, dx)

  return angleDelta(bearing, operator.aimAngle) <= halfFov + angularRadius
}

function nearestLandmarkName(
  point: Vec2,
  landmarks: readonly Landmark[] | undefined,
): string | null {
  if (landmarks === undefined || landmarks.length === 0) return null
  let best: Landmark | null = null
  let bestDistance = Number.POSITIVE_INFINITY
  for (const landmark of landmarks) {
    const distance = Math.hypot(
      landmark.position.x - point.x,
      landmark.position.y - point.y,
    )
    if (distance < bestDistance) {
      bestDistance = distance
      best = landmark
    }
  }
  return best === null ? null : best.name
}

/** Re-peek probability as a percentage, or null when we refuse to estimate. */
function rePeekPctFor(
  samples: readonly ReactionSample[],
  blockedPct: number,
): number | null {
  const results = computeReactionDistribution({
    samples,
    planarLosBlockedPct: blockedPct,
  })
  const repeek = results.find((r) => r.reaction === 'repeek')
  if (repeek === undefined || repeek.probability === null) return null
  return repeek.probability * 100
}

interface SmokeSearchResult {
  readonly center: Vec2
  readonly score: number
}

/**
 * Sweep a grid for the smoke position that blocks the most of `targets`.
 *
 * Coarse pass over the whole bounds, then `REFINE_ROUNDS` local passes at
 * halving step around the winner. Ties keep the first candidate in iteration
 * order, which makes the result stable across runs.
 */
function searchBestSmoke(
  targets: readonly OperatorNode[],
  plane: ElevationPlane,
  walls: PreparedWalls,
  baseUtilities: readonly PlacedUtility[],
  radius: number,
  bounds: Bounds,
  coarseStep: number,
  minStandoff: (operator: OperatorNode) => number,
  counter: { evaluated: number },
): SmokeSearchResult | null {
  if (targets.length === 0) return null

  let best: SmokeSearchResult | null = null

  const evaluate = (center: Vec2) => {
    // Skip anything that cannot touch a single target's cone.
    if (!targets.some((op) => couldMatter(op, center, radius))) return
    // Never plan a smoke pasted over the shooter - see minStandoffFor.
    if (
      targets.some(
        (op) =>
          Math.hypot(center.x - op.position.x, center.y - op.position.y) <
          minStandoff(op),
      )
    ) {
      return
    }

    const candidate: SmokeCircle = {
      id: '__candidate__',
      center,
      radius,
      plane,
      locked: false,
    }
    counter.evaluated += 1
    const score = meanBlocked(targets, walls, toOccluders(baseUtilities, candidate))
    if (best === null || score > best.score) best = { center, score }
  }

  // Coarse sweep, fixed iteration order.
  for (let y = bounds.minY; y <= bounds.maxY; y += coarseStep) {
    for (let x = bounds.minX; x <= bounds.maxX; x += coarseStep) {
      evaluate({ x, y })
    }
  }

  if (best === null) return null

  // Local refinement around the winner.
  let step = coarseStep / 2
  for (let round = 0; round < REFINE_ROUNDS; round++) {
    const anchor: SmokeSearchResult = best
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue
        // Clamp to bounds - refinement must not wander outside the area
        // the caller explicitly asked us to search.
        evaluate({
          x: Math.min(bounds.maxX, Math.max(bounds.minX, anchor.center.x + dx * step)),
          y: Math.min(bounds.maxY, Math.max(bounds.minY, anchor.center.y + dy * step)),
        })
      }
    }
    step /= 2
  }

  return best
}

/**
 * Pick a Recon Dart position that scans a still-open angle.
 *
 * Placed on the operator's own aim line, partway out, so the pulse covers the
 * ground they are holding. This reveals - it does not block.
 */
function reconSpotFor(operator: OperatorNode, reconRadius: number): Vec2 {
  const reach = Math.min(operator.range * 0.55, operator.range - reconRadius * 0.5)
  const distance = Math.max(reconRadius, reach)
  return {
    x: operator.position.x + Math.cos(operator.aimAngle) * distance,
    y: operator.position.y + Math.sin(operator.aimAngle) * distance,
  }
}

/** Compose the one-line verdict from facts the solver actually established. */
function buildVerdict(
  placements: readonly SuggestedPlacement[],
  perOperator: readonly OperatorDelta[],
  losBlockedDelta: number,
  rePeekDelta: number | null,
): string {
  const parts: string[] = []
  const smoke = placements.find((p) => p.occludes)

  if (smoke !== undefined && losBlockedDelta > 0.5) {
    const where = smoke.nearestLandmark === null ? 'the angle' : smoke.nearestLandmark
    parts.push(
      `Smoke at ${where} blocks ${losBlockedDelta.toFixed(0)} more points of LOS`,
    )
  } else if (smoke !== undefined) {
    parts.push('Best smoke found barely changes this angle')
  } else if (placements.length === 0) {
    parts.push('No placement found that changes this angle')
  }

  // An elevated angle that stays open is the single most important thing we
  // can tell a coach, so it is reported whether or not we placed anything.
  const openElevated = perOperator.filter(
    (o) => o.stillOpen && o.plane === 'elevated',
  )
  const openGround = perOperator.filter(
    (o) => o.stillOpen && o.plane === 'ground',
  )

  if (openElevated.length > 0) {
    const names = openElevated.map((o) => o.label).join(', ')
    // The engine's own warning flag means: smokes are present but sit on the
    // wrong plane. Without it, the angle is simply high and unsmoked.
    const groundSmokeTried = openElevated.some((o) => o.openBecauseElevated)
    parts.push(
      groundSmokeTried
        ? `${names} stays open - a ground smoke cannot reach an elevated angle`
        : `${names} stays open - this is an elevated angle, only an elevated smoke closes it`,
    )
  }

  if (openGround.length > 0) {
    parts.push(`${openGround.map((o) => o.label).join(', ')} is still open`)
  }

  const support = placements.filter((p) => !p.occludes)
  if (support.length > 0) {
    const kinds = support.map((p) => (p.kind === 'recon' ? 'dart' : 'flash'))
    parts.push(`add ${kinds.join(' + ')} to contest it`)
  }

  if (rePeekDelta !== null && Math.abs(rePeekDelta) >= 1) {
    parts.push(
      `re-peek ${rePeekDelta > 0 ? 'up' : 'down'} ${Math.abs(rePeekDelta).toFixed(0)} pts`,
    )
  } else if (rePeekDelta === null) {
    parts.push('re-peek estimate withheld - insufficient sample')
  }

  if (parts.length === 0) return 'Angle already fully covered - no change needed.'
  return `${parts.join('; ')}.`
}

/**
 * Run the Auto-Counter solver.
 *
 * Returns the suggested placements plus the honest before -> after delta. The
 * numbers come from the same `computePlanarSightline` and
 * `computeReactionDistribution` the rest of the app uses, so the panel and the
 * solver can never disagree.
 */
export function solveAutoCounter(input: AutoCounterInput): AutoCounterResult {
  const walls = Array.isArray(input.walls)
    ? prepareWalls(input.walls)
    : (input.walls as PreparedWalls)

  const operators = input.operators
  const bounds = input.bounds ?? boundsForOperators(operators)
  const coarseStep = Math.max(8, input.coarseStep ?? COARSE_STEP)
  const smokeRadius = input.smokeRadius
  const reconRadius = input.reconRadius ?? smokeRadius * 1.5
  const standoffFactor = input.standoffFactor
  const minStandoff = (operator: OperatorNode) =>
    standoffFactor === undefined
      ? minStandoffFor(operator, smokeRadius)
      : smokeRadius * standoffFactor
  const counter = { evaluated: 0 }

  const beforeBlocked = meanBlocked(operators, walls, toOccluders(input.existingUtilities))
  const beforeRePeek = rePeekPctFor(input.samples, beforeBlocked)

  const placements: SuggestedPlacement[] = []
  let working: PlacedUtility[] = [...input.existingUtilities]
  let smokeBudget = Math.max(0, input.charges.smoke ?? 0)

  const groundTargets = operators.filter((o) => o.plane === 'ground')
  const elevatedTargets = operators.filter((o) => o.plane === 'elevated')

  // 1. Best ground smoke against the ground-plane angles.
  if (smokeBudget > 0 && groundTargets.length > 0) {
    const found = searchBestSmoke(
      groundTargets, 'ground', walls, working, smokeRadius, bounds, coarseStep, minStandoff, counter,
    )
    if (found !== null && found.score > 0.5) {
      const placement: SuggestedPlacement = {
        kind: 'smoke',
        center: found.center,
        radius: smokeRadius,
        plane: 'ground',
        rationale: 'Cuts the ground-level sightline',
        occludes: true,
        nearestLandmark: nearestLandmarkName(found.center, input.landmarks),
      }
      placements.push(placement)
      working = [...working, toPlaced(placement, 'auto-smoke-ground')]
      smokeBudget -= 1
    }
  }

  // 2. Elevated angles need a smoke that actually reaches that plane.
  if (smokeBudget > 0 && elevatedTargets.length > 0) {
    const found = searchBestSmoke(
      elevatedTargets, 'elevated', walls, working, smokeRadius, bounds, coarseStep, minStandoff, counter,
    )
    if (found !== null && found.score > 0.5) {
      const placement: SuggestedPlacement = {
        kind: 'smoke',
        center: found.center,
        radius: smokeRadius,
        plane: 'elevated',
        rationale: 'Elevated smoke - the only kind that closes a high angle',
        occludes: true,
        nearestLandmark: nearestLandmarkName(found.center, input.landmarks),
      }
      placements.push(placement)
      working = [...working, toPlaced(placement, 'auto-smoke-elevated')]
      // The elevated smoke is the last one we plan; step 3 spends only
      // recon/flash charges, so the budget is not decremented again.
    }
  }

  // 3. Anything still open gets support utility - clearly marked as NOT
  //    occlusion, so the blocked percentage is never inflated by it.
  const afterSmokes = toOccluders(working)
  const stillOpenOperators = operators.filter((operator) => {
    const result = computePlanarSightline({
      operator,
      walls,
      smokes: afterSmokes,
      rayCount: SOLVER_RAY_COUNT,
    })
    return result.planarLosBlockedPct < 50
  })

  if (stillOpenOperators.length > 0) {
    const target = stillOpenOperators[0]!
    if ((input.charges.recon ?? 0) > 0) {
      const center = reconSpotFor(target, reconRadius)
      const placement: SuggestedPlacement = {
        kind: 'recon',
        center,
        radius: reconRadius,
        plane: target.plane,
        rationale: `Scans the angle ${target.label ?? 'the Operator'} still holds`,
        occludes: false,
        nearestLandmark: nearestLandmarkName(center, input.landmarks),
      }
      placements.push(placement)
      working = [...working, toPlaced(placement, 'auto-recon')]
    } else if ((input.charges.flash ?? 0) > 0) {
      const center = reconSpotFor(target, reconRadius)
      const placement: SuggestedPlacement = {
        kind: 'flash',
        center,
        radius: reconRadius * 0.8,
        plane: target.plane,
        rationale: `Forces ${target.label ?? 'the Operator'} off the angle`,
        occludes: false,
        nearestLandmark: nearestLandmarkName(center, input.landmarks),
      }
      placements.push(placement)
      working = [...working, toPlaced(placement, 'auto-flash')]
    }
  }

  // --- Measure the result with the same solver the UI uses. ---
  const finalSmokes = toOccluders(working)
  const afterBlocked = meanBlocked(operators, walls, finalSmokes)
  const afterRePeek = rePeekPctFor(input.samples, afterBlocked)

  const perOperator: OperatorDelta[] = operators.map((operator) => {
    const beforeResult = computePlanarSightline({
      operator,
      walls,
      smokes: toOccluders(input.existingUtilities),
      rayCount: SOLVER_RAY_COUNT,
    })
    const afterResult = computePlanarSightline({
      operator,
      walls,
      smokes: finalSmokes,
      rayCount: SOLVER_RAY_COUNT,
    })
    const stillOpen = afterResult.planarLosBlockedPct < 50
    return {
      operatorId: operator.id,
      label: operator.label ?? operator.id,
      plane: operator.plane,
      before: beforeResult.planarLosBlockedPct,
      after: afterResult.planarLosBlockedPct,
      stillOpen,
      // The warning flag is the engine's own answer to "is this open because
      // the smoke is on the wrong plane?" - we never infer it ourselves.
      openBecauseElevated: stillOpen && afterResult.elevatedAngleUnblockedWarning,
    }
  })

  const losBlockedDelta = afterBlocked - beforeBlocked
  const rePeekDelta =
    beforeRePeek === null || afterRePeek === null ? null : afterRePeek - beforeRePeek

  return {
    placements,
    before: {
      losBlockedPct: beforeBlocked,
      rePeekPct: beforeRePeek,
      sampleCount: input.samples.length,
    },
    after: {
      losBlockedPct: afterBlocked,
      rePeekPct: afterRePeek,
      sampleCount: input.samples.length,
    },
    losBlockedDelta,
    rePeekDelta,
    perOperator,
    verdict: buildVerdict(placements, perOperator, losBlockedDelta, rePeekDelta),
    evaluatedCandidates: counter.evaluated,
  }
}

/** Turn a suggestion into a real placeable utility. */
export function toPlaced(
  placement: SuggestedPlacement,
  id: string,
): PlacedUtility {
  return {
    id,
    kind: placement.kind,
    center: placement.center,
    radius: placement.radius,
    plane: placement.plane,
    locked: false,
  }
}
