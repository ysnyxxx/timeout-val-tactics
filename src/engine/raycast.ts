/**
 * TIMEOUT - planar line-of-sight engine.
 *
 * Pure TypeScript. ZERO React / DOM / I/O imports - this module must stay
 * unit-testable and reusable from a worker.
 *
 * SCOPE DISCLAIMER (read before naming anything in the UI)
 *
 * This is a *planar LOS (2D approx.)* solver, not a simulation of in-game
 * visibility. VALORANT is 3D: it has elevation, crouch, head-glitch angles,
 * smoke height and partial cover. We approximate with two discrete elevation
 * planes (ElevationPlane) and flat circles.
 *
 * Therefore the output metric is `planarLosBlockedPct`. Never label any
 * output of this module "exact" occlusion, in code, UI, README or video.
 */

import type {
  ElevationPlane,
  OperatorNode,
  SmokeCircle,
  Vec2,
  WallSegment,
} from '../types/tactics.ts'

/** Geometric tolerance, in map units. */
export const EPSILON = 1e-9

/** Default sweep resolution. */
export const DEFAULT_RAY_COUNT = 150

/** Hard floor on sweep resolution (quality). */
export const MIN_RAY_COUNT = 120

/** Hard ceiling on sweep resolution (frame budget while dragging). */
export const MAX_RAY_COUNT = 180

/** Clamp a requested ray count into the supported band. */
export function clampRayCount(requested: number = DEFAULT_RAY_COUNT): number {
  if (!Number.isFinite(requested)) return DEFAULT_RAY_COUNT
  return Math.min(MAX_RAY_COUNT, Math.max(MIN_RAY_COUNT, Math.round(requested)))
}

/**
 * Does `smoke` occlude a ray travelling on `plane`?
 *
 * This is the guard that stops us telling a coach that a ground-level smoke
 * has blocked a Heaven angle.
 */
export function smokeOccludesPlane(
  smoke: SmokeCircle,
  plane: ElevationPlane,
): boolean {
  if (smoke.plane === plane) return true
  // A ground smoke reaches the elevated plane only when explicitly flagged.
  if (plane === 'elevated') return smoke.blocksElevated === true
  // An elevated smoke does not fill the ground plane beneath it.
  return false
}

/**
 * Nearest intersection of a ray with a line segment.
 *
 * @param origin ray origin
 * @param dir    ray direction; need not be unit length (normalized internally)
 * @param seg    the segment
 * @returns distance along the ray in map units, or null for a miss.
 *
 * Edge cases handled explicitly:
 *   - parallel / collinear rays return null (never NaN from a 0 denominator)
 *   - endpoint hits are accepted via an epsilon-widened u range
 *   - intersections behind the origin return null
 *   - a zero-length direction returns null
 */
export function raySegmentIntersect(
  origin: Vec2,
  dir: Vec2,
  seg: Pick<WallSegment, 'a' | 'b'>,
): number | null {
  const len = Math.hypot(dir.x, dir.y)
  if (len < EPSILON) return null
  return raySegmentIntersectRaw(
    origin.x,
    origin.y,
    dir.x / len,
    dir.y / len,
    seg.a.x,
    seg.a.y,
    seg.b.x - seg.a.x,
    seg.b.y - seg.a.y,
  )
}

/**
 * Allocation-free core of raySegmentIntersect.
 * dx/dy MUST already be unit length. ex/ey is the segment edge vector.
 */
function raySegmentIntersectRaw(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  ax: number,
  ay: number,
  ex: number,
  ey: number,
): number | null {
  // Solve O + t*d = A + u*e via 2D cross products.
  const denom = dx * ey - dy * ex
  // Parallel or collinear: no single well-defined hit point. Bail before any
  // division so we can never emit NaN or Infinity.
  if (Math.abs(denom) < EPSILON) return null

  const diffX = ax - ox
  const diffY = ay - oy

  const t = (diffX * ey - diffY * ex) / denom
  const u = (diffX * dy - diffY * dx) / denom

  // Behind the ray origin.
  if (t < -EPSILON) return null
  // Outside the segment; epsilon-widened so exact endpoint hits count.
  if (u < -EPSILON || u > 1 + EPSILON) return null

  return t < 0 ? 0 : t
}

/**
 * Nearest intersection of a ray with a circle.
 *
 * @param dir ray direction; need not be unit length (normalized internally)
 * @returns distance along the ray in map units, or null for a miss.
 *
 * A ray whose origin is inside (or exactly on) the circle clips at distance
 * 0 - the observer is already inside the smoke. Never returns a negative
 * t and never returns NaN.
 */
export function rayCircleIntersect(
  origin: Vec2,
  dir: Vec2,
  center: Vec2,
  radius: number,
): number | null {
  const len = Math.hypot(dir.x, dir.y)
  if (len < EPSILON) return null
  if (!(radius > 0)) return null
  return rayCircleIntersectRaw(
    origin.x,
    origin.y,
    dir.x / len,
    dir.y / len,
    center.x,
    center.y,
    radius,
  )
}

/** Allocation-free core of rayCircleIntersect. dx/dy MUST be unit. */
function rayCircleIntersectRaw(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  cx: number,
  cy: number,
  radius: number,
): number | null {
  const fx = ox - cx
  const fy = oy - cy

  // |f|^2 - r^2 <= 0  =>  origin is inside or on the circle.
  const c = fx * fx + fy * fy - radius * radius
  if (c <= 0) return 0

  // With a unit direction, a === 1, so the quadratic reduces cleanly.
  const b = 2 * (fx * dx + fy * dy)
  const disc = b * b - 4 * c
  if (disc < 0) return null

  const sq = Math.sqrt(disc)
  const tNear = (-b - sq) / 2
  if (tNear >= -EPSILON) return tNear < 0 ? 0 : tNear

  const tFar = (-b + sq) / 2
  if (tFar >= -EPSILON) return tFar < 0 ? 0 : tFar

  return null
}

/** A wall with its edge vector precomputed. */
interface PreparedWall {
  readonly ax: number
  readonly ay: number
  readonly ex: number
  readonly ey: number
}

/**
 * Static wall geometry, pre-bucketed by elevation plane.
 *
 * Build this ONCE per map (walls never move) and hand it to
 * computePlanarSightline every frame. Per frame we then touch only the
 * walls that can occlude the observer own plane.
 */
export interface PreparedWalls {
  readonly ground: readonly PreparedWall[]
  readonly elevated: readonly PreparedWall[]
}

function isPreparedWalls(
  walls: readonly WallSegment[] | PreparedWalls,
): walls is PreparedWalls {
  return !Array.isArray(walls)
}

/** Precompute edge vectors and bucket walls by the planes they occlude. */
export function prepareWalls(walls: readonly WallSegment[]): PreparedWalls {
  const ground: PreparedWall[] = []
  const elevated: PreparedWall[] = []

  for (const wall of walls) {
    const prepared: PreparedWall = {
      ax: wall.a.x,
      ay: wall.a.y,
      ex: wall.b.x - wall.a.x,
      ey: wall.b.y - wall.a.y,
    }
    if (wall.blocks.includes('ground')) ground.push(prepared)
    if (wall.blocks.includes('elevated')) elevated.push(prepared)
  }

  return { ground, elevated }
}

export interface SightlineInput {
  readonly operator: OperatorNode
  /** Raw segments, or the result of prepareWalls (preferred, per frame). */
  readonly walls: readonly WallSegment[] | PreparedWalls
  readonly smokes: readonly SmokeCircle[]
  /** Sweep resolution; clamped to [120, 180]. Defaults to 150. */
  readonly rayCount?: number
}

export interface SightlineResult {
  /** Visibility fan WITH smoke occlusion applied. Fan origin is vertex 0. */
  readonly polygon: readonly Vec2[]
  /** Visibility fan with walls + range only - the "before" baseline. */
  readonly unblockedPolygon: readonly Vec2[]
  /**
   * Share of the baseline visible area removed by smokes, 0..100.
   *
   * 2D planar approximation. NOT exact in-game occlusion.
   */
  readonly planarLosBlockedPct: number
  /**
   * True when this observer holds an elevated angle and smokes are present
   * that do not reach that plane - i.e. the coach may believe the angle is
   * smoked off when it is not. The UI must surface this.
   */
  readonly elevatedAngleUnblockedWarning: boolean
  /** The clamped ray count actually used. */
  readonly rayCount: number
}

/**
 * Sweep the operator cone and return the planar visibility fan, the
 * unoccluded baseline fan, and the blocked share between them.
 *
 * Smokes are applied ONLY where smokeOccludesPlane allows, so a ground
 * smoke cannot clip an elevated Heaven angle unless explicitly flagged.
 */
export function computePlanarSightline(input: SightlineInput): SightlineResult {
  const { operator, smokes } = input
  const rayCount = clampRayCount(input.rayCount)
  const plane = operator.plane

  const prepared = isPreparedWalls(input.walls)
    ? input.walls
    : prepareWalls(input.walls)
  const relevantWalls = plane === 'ground' ? prepared.ground : prepared.elevated

  // Only smokes that actually reach this observer plane may occlude.
  const occludingSmokes = smokes.filter((smoke) =>
    smokeOccludesPlane(smoke, plane),
  )
  // Smokes the coach can see on screen but which do NOT affect this angle.
  const ignoredSmokeCount = smokes.length - occludingSmokes.length

  const ox = operator.position.x
  const oy = operator.position.y
  const range = Math.max(operator.range, 0)

  const fov = (operator.fovDeg * Math.PI) / 180
  const start = operator.aimAngle - fov / 2
  // rayCount >= 2 after clamping, so this never divides by zero.
  const step = fov / (rayCount - 1)

  const origin: Vec2 = { x: ox, y: oy }
  const polygon: Vec2[] = [origin]
  const unblockedPolygon: Vec2[] = [origin]

  for (let i = 0; i < rayCount; i++) {
    const angle = start + step * i
    const dx = Math.cos(angle)
    const dy = Math.sin(angle)

    // 1. Walls + range give the baseline "before" distance.
    let baseline = range
    for (const wall of relevantWalls) {
      const t = raySegmentIntersectRaw(
        ox,
        oy,
        dx,
        dy,
        wall.ax,
        wall.ay,
        wall.ex,
        wall.ey,
      )
      if (t !== null && t < baseline) baseline = t
    }

    // 2. Smokes shorten it further - never lengthen it.
    let occluded = baseline
    for (const smoke of occludingSmokes) {
      const t = rayCircleIntersectRaw(
        ox,
        oy,
        dx,
        dy,
        smoke.center.x,
        smoke.center.y,
        smoke.radius,
      )
      if (t !== null && t < occluded) occluded = t
    }

    unblockedPolygon.push({ x: ox + dx * baseline, y: oy + dy * baseline })
    polygon.push({ x: ox + dx * occluded, y: oy + dy * occluded })
  }

  const baselineArea = polygonArea(unblockedPolygon)
  const occludedArea = polygonArea(polygon)

  let planarLosBlockedPct = 0
  if (baselineArea > EPSILON) {
    const blocked = (1 - occludedArea / baselineArea) * 100
    planarLosBlockedPct = Math.min(100, Math.max(0, blocked))
  }

  return {
    polygon,
    unblockedPolygon,
    planarLosBlockedPct,
    elevatedAngleUnblockedWarning: plane === 'elevated' && ignoredSmokeCount > 0,
    rayCount,
  }
}

/** Absolute shoelace area of a closed polygon. */
export function polygonArea(points: readonly Vec2[]): number {
  const n = points.length
  if (n < 3) return 0

  let sum = 0
  for (let i = 0; i < n; i++) {
    const p = points[i]!
    const q = points[(i + 1) % n]!
    sum += p.x * q.y - q.x * p.y
  }
  return Math.abs(sum) / 2
}
