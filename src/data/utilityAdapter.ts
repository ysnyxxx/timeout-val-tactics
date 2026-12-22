/**
 * Adapters from app-level sandbox state to engine inputs.
 *
 * Kept out of the component files so fast refresh stays clean, and out of
 * `src/engine/` so the engine keeps depending only on its own primitives.
 */

import type { PlacedUtility, SmokeCircle, Vec2 } from '../types/tactics.ts'

/**
 * Convert placed utility into engine occluders.
 *
 * ONLY smokes occlude. Flash and Recon Dart are drawn as coverage aids: a
 * flash blinds and a dart reveals, neither blocks line of sight, and
 * pretending otherwise would inflate the blocked percentage.
 */
export function toSmokeCircles(utilities: readonly PlacedUtility[]): SmokeCircle[] {
  return utilities
    .filter((u) => u.kind === 'smoke')
    .map((u) => ({
      id: u.id,
      center: u.center,
      radius: u.radius,
      plane: u.plane,
      locked: u.locked,
      blocksElevated: u.blocksElevated,
    }))
}

/** Serialize a polygon for an SVG `points` attribute. */
export function polygonPoints(points: readonly Vec2[]): string {
  return points.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ')
}
