/**
 * What an Operator can see on any map, and which smoke takes most of it away.
 *
 * Uses the same flat raycast as the sandbox, so every blocked % is an estimate.
 * The data says where a holder stands but not where they aim, so the aim is a
 * guess: the most open direction towards our side.
 */
import type { MapGeometry } from '../data/maps/types.ts'
import type { ElevationPlane, OperatorNode, SmokeCircle, Vec2, WallSegment } from '../types/tactics.ts'
import { minStandoffFor } from './autoCounter.ts'
import type { PreparedWalls } from './raycast.ts'
import { computePlanarSightline, polygonArea, prepareWalls } from './raycast.ts'
import { mapEdges, nearestFloor, onFloor, reachMap } from './reach.ts'

export const OP_FOV_DEG = 50
/** Metres. */
const OP_RANGE_M = 50
const PLANES: Readonly<Record<number, WallSegment['blocks']>> = { 1: ['ground'], 2: ['elevated'], 3: ['ground', 'elevated'] }

const kept = new WeakMap<MapGeometry, PreparedWalls>()

export function sightWalls(geometry: MapGeometry): PreparedWalls {
  const before = kept.get(geometry)
  if (before !== undefined) return before
  const at = (x: number, y: number): Vec2 => ({ x: x * geometry.scale + geometry.offset.x, y: y * geometry.scale + geometry.offset.y })
  const made = prepareWalls([
    ...geometry.walls.map(([x1, y1, x2, y2, planes], i) => ({ id: `wall-${i}`, a: at(x1!, y1!), b: at(x2!, y2!), blocks: PLANES[planes!]! })),
    ...mapEdges(geometry).map(({ a, b }, i) => ({ id: `edge-${i}`, a, b, blocks: PLANES[3]! })),
  ])
  kept.set(geometry, made)
  return made
}

const operator = (geometry: MapGeometry, position: Vec2, plane: ElevationPlane, aimAngle: number): OperatorNode => ({
  id: 'op', position, plane, aimAngle, fovDeg: OP_FOV_DEG, range: OP_RANGE_M * geometry.unitsPerMeter,
})

const TURNS = 48
/** The guess stays within this many radians of the way to our side. */
const MOST_OFF = 1.9

export function guessOperator(geometry: MapGeometry, at: Vec2, plane: ElevationPlane, towards: Vec2): OperatorNode {
  const position = nearestFloor(reachMap(geometry), at, 6 * geometry.unitsPerMeter) ?? at
  const walls = sightWalls(geometry)
  const way = Math.atan2(towards.y - position.y, towards.x - position.x)
  let best = operator(geometry, position, plane, way)
  let most = -1
  for (let i = 0; i < TURNS; i++) {
    const off = (i / (TURNS - 1) - 0.5) * 2 * MOST_OFF
    const op = operator(geometry, position, plane, way + off)
    const { unblockedPolygon } = computePlanarSightline({ operator: op, walls, smokes: [], rayCount: 120 })
    const score = polygonArea(unblockedPolygon) * (1 - 0.15 * Math.abs(off))
    if (score > most) {
      most = score
      best = op
    }
  }
  return best
}

export function makeSmoke(op: OperatorNode, center: Vec2, radius: number): SmokeCircle {
  // A smoke from the sky can be raised, so it is put at the height of the OP.
  return { id: 'smoke', center, radius, plane: op.plane, locked: false }
}

export function blockedPct(geometry: MapGeometry, op: OperatorNode, smoke: SmokeCircle | null): number {
  return computePlanarSightline({ operator: op, walls: sightWalls(geometry), smokes: smoke === null ? [] : [smoke] }).planarLosBlockedPct
}

export interface BestSmoke {
  readonly center: Vec2
  readonly pct: number
}

/** The smoke that hides most of the view, without just covering the OP's eyes. */
export function bestSmoke(geometry: MapGeometry, op: OperatorNode, radius: number): BestSmoke | null {
  const floor = reachMap(geometry)
  const half = (op.fovDeg * Math.PI) / 360
  const step = 1.5 * geometry.unitsPerMeter
  const search = (nearest: number): BestSmoke | null => {
    let best: BestSmoke | null = null
    for (let d = nearest; d <= Math.min(op.range, nearest + 20 * geometry.unitsPerMeter); d += step) {
      const across = Math.max(1, Math.round((d * half) / step))
      for (let i = -across; i <= across; i++) {
        const angle = op.aimAngle + (i / across) * half
        const center = { x: op.position.x + d * Math.cos(angle), y: op.position.y + d * Math.sin(angle) }
        if (!onFloor(floor, center)) continue
        const pct = blockedPct(geometry, op, makeSmoke(op, center, radius))
        // Nearer spots come first, so a tie keeps the one that is easier to use.
        if (best === null || pct > best.pct + 0.5) best = { center, pct }
      }
    }
    return best
  }
  const far = search(minStandoffFor(op, radius))
  // In a tight corner the view can end before that distance.
  return far !== null && far.pct >= 25 ? far : search(1.2 * radius) ?? far
}
