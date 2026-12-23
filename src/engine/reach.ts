/**
 * Where an ability can go from where the agent stands.
 *
 * Flat-map estimate: it knows full-height walls and distance, but not arcs over
 * roofs, ceilings or drops. Pure module: no React, no DOM.
 */
import type { MapGeometry } from '../data/maps/types.ts'
import type { AbilityReach } from '../data/abilityReach.ts'
import type { Vec2 } from '../types/tactics.ts'
import { raySegmentIntersect } from './raycast.ts'

interface Wall {
  readonly a: Vec2
  readonly b: Vec2
}

/** One map, ready for reach checks. Distances are in map units. */
export interface ReachMap {
  readonly metre: number
  /** Full-height walls only. Low cover can be thrown over. */
  readonly walls: readonly Wall[]
  /** Floor outlines; a point is on the floor when inside an odd number. */
  readonly rings: readonly (readonly Vec2[])[]
}

const FULL_HEIGHT = 3
const RAYS = 240

const step = (p: Vec2, angle: number, d: number): Vec2 => ({
  x: p.x + Math.cos(angle) * d,
  y: p.y + Math.sin(angle) * d,
})
const distance = (a: Vec2, b: Vec2) => Math.hypot(b.x - a.x, b.y - a.y)
const angleTo = (a: Vec2, b: Vec2) => Math.atan2(b.y - a.y, b.x - a.x)

/** Floor path (absolute M, L, H, V, C, Z) to outlines; curves become short lines. */
function parseRings(d: string, place: (x: number, y: number) => Vec2): Vec2[][] {
  const rings: Vec2[][] = []
  let x = 0
  let y = 0
  for (const [, cmd, body] of d.matchAll(/([MLHVCZ])([^MLHVCZ]*)/g)) {
    const n = (body!.match(/-?\d*\.?\d+(?:e-?\d+)?/g) ?? []).map(Number)
    const add = () => {
      rings.at(-1)!.push(place(x, y))
    }
    if (cmd === 'M') rings.push([])
    if (cmd === 'M' || cmd === 'L') {
      for (let i = 0; i < n.length; i += 2) {
        x = n[i]!
        y = n[i + 1]!
        add()
      }
    }
    if (cmd === 'H' || cmd === 'V') {
      for (const v of n) {
        if (cmd === 'H') x = v
        else y = v
        add()
      }
    }
    if (cmd === 'C') {
      for (let i = 0; i < n.length; i += 6) {
        const [x0, y0] = [x, y]
        const [x1, y1, x2, y2, x3, y3] = n.slice(i, i + 6) as [number, number, number, number, number, number]
        for (let k = 1; k <= 8; k++) {
          const t = k / 8
          const u = 1 - t
          x = u ** 3 * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t ** 3 * x3
          y = u ** 3 * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t ** 3 * y3
          add()
        }
      }
    }
  }
  return rings
}

const cache = { closed: new WeakMap<MapGeometry, ReachMap>(), open: new WeakMap<MapGeometry, ReachMap>() }

/**
 * The wall drawing leaves small gaps along the outside of some maps, so the
 * edge of the floor counts as a wall too. Not on a map with `openDrops`
 * (Abyss), where a throw can fly over the edge.
 */
export function reachMap(geometry: MapGeometry, openDrops = false): ReachMap {
  const kept = openDrops ? cache.open : cache.closed
  const known = kept.get(geometry)
  if (known !== undefined) return known
  const place = (x: number, y: number): Vec2 => ({
    x: x * geometry.scale + geometry.offset.x,
    y: y * geometry.scale + geometry.offset.y,
  })
  const drawn: ReachMap = {
    metre: geometry.unitsPerMeter,
    walls: geometry.walls
      .filter((w) => w[4] === FULL_HEIGHT)
      .map(([x1, y1, x2, y2]) => ({ a: place(x1!, y1!), b: place(x2!, y2!) })),
    rings: parseRings(geometry.floor, place),
  }
  const made = openDrops ? drawn : { ...drawn, walls: [...drawn.walls, ...floorEdges(drawn)] }
  kept.set(geometry, made)
  return made
}

export function onFloor(map: ReachMap, p: Vec2): boolean {
  let inside = false
  for (const ring of map.rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[i]!
      const b = ring[j]!
      if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside
    }
  }
  return inside
}

/** The parts of the floor outline with floor on one side only. */
function floorEdges(map: ReachMap): Wall[] {
  const side = 0.2 * map.metre
  return map.rings.flatMap((ring) =>
    ring.flatMap((b, i) => {
      const a = ring.at(i - 1)!
      if (distance(a, b) < 0.01) return []
      const across = angleTo(a, b) + Math.PI / 2
      const outside = [0.1, 0.5, 0.9].every((t) => {
        const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
        return onFloor(map, step(p, across, side)) !== onFloor(map, step(p, across, -side))
      })
      return outside ? [{ a, b }] : []
    }),
  )
}

/** The outside edge of a map's floor. */
export function mapEdges(geometry: MapGeometry): readonly Wall[] {
  return floorEdges(reachMap(geometry, true))
}

/** Distance to the first full-height wall, and that wall. */
export function firstWall(map: ReachMap, from: Vec2, angle: number): { readonly d: number; readonly wall: Wall } | null {
  const dir = { x: Math.cos(angle), y: Math.sin(angle) }
  let best: { d: number; wall: Wall } | null = null
  for (const wall of map.walls) {
    const d = raySegmentIntersect(from, dir, wall)
    if (d !== null && d > 0.01 && (best === null || d < best.d)) best = { d, wall }
  }
  return best
}

/** Everything in view of a point, as a polygon. */
export function viewFrom(map: ReachMap, from: Vec2, metres: number): readonly Vec2[] {
  const range = metres * map.metre
  return Array.from({ length: RAYS }, (_, i) => {
    const angle = (i / RAYS) * 2 * Math.PI
    return step(from, angle, Math.min(range, firstWall(map, from, angle)?.d ?? range))
  })
}

/* --- Creatures and drones: walking distance on a 1 m grid ----------------- */

interface Walk {
  readonly from: Vec2
  readonly cell: number
  readonly cells: ReadonlyMap<string, Vec2>
}

/** Every spot a creature can get to without walking further than its range. */
export function walkFrom(map: ReachMap, from: Vec2, metres: number): Walk {
  const cell = map.metre
  const cells = new Map<string, Vec2>([['0,0', from]])
  const near = map.walls.filter(
    (w) => Math.min(distance(w.a, from), distance(w.b, from)) < (metres + 30) * map.metre,
  )
  const best = new Map<string, number>([['0,0', 0]])
  // Buckets of a tenth of a metre keep the search in distance order.
  const buckets: [number, number][][] = [[[0, 0]]]
  for (let b = 0; b < buckets.length; b++) {
    for (const [i, j] of buckets[b] ?? []) {
      const key = `${i},${j}`
      const done = best.get(key)!
      if (Math.round(done * 10) !== b) continue
      const p = { x: from.x + i * cell, y: from.y + j * cell }
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
        const length = Math.hypot(di, dj)
        const next = `${i + di},${j + dj}`
        const total = done + length
        if (total > metres || total >= (best.get(next) ?? Infinity) - 1e-6) continue
        const q = { x: p.x + di * cell, y: p.y + dj * cell }
        if (!cells.has(next)) {
          if (!onFloor(map, q)) continue
          const dir = { x: di / length, y: dj / length }
          if (near.some((w) => (raySegmentIntersect(p, dir, w) ?? Infinity) <= length * cell)) continue
          cells.set(next, q)
        }
        best.set(next, total)
        const bucket = Math.round(total * 10)
        ;(buckets[bucket] ??= []).push([i + di, j + dj])
      }
    }
  }
  return { from, cell, cells }
}

/* --- Flashes ---------------------------------------------------------------- */

export interface FlashPath {
  readonly points: readonly Vec2[]
  /** Where it pops, or null when it can't get there. */
  readonly pop: Vec2 | null
}

/** KAY/O and Yoru: bounces off walls, then pops soon after. */
export interface Bounce {
  /** Estimate; the game's throw speed isn't published. */
  readonly metresPerSecond: number
  /** Longest time from throw to pop. */
  readonly fuse: number
  /** Time to pop after the first bounce, if that is sooner. */
  readonly afterBounce: number
}

/** KAY/O times are from the VALORANT wiki: 1.6 s overhand, 0.8 s after a bounce. */
export const BOUNCES: Readonly<Record<string, Bounce>> = {
  'flash-drive': { metresPerSecond: 18, fuse: 1.6, afterBounce: 0.8 },
  blindside: { metresPerSecond: 15, fuse: 2, afterBounce: 0.6 },
}
const SPEED_KEPT = 0.6

export function bouncePath(map: ReachMap, from: Vec2, angle: number, bounce: Bounce): FlashPath {
  const points = [from]
  let at = from
  let heading = angle
  let speed = bounce.metresPerSecond * map.metre
  let time = bounce.fuse
  for (let hits = 0; hits < 6 && time > 0; hits++) {
    const hit = firstWall(map, at, heading)
    const far = speed * time
    if (hit === null || hit.d >= far) {
      at = step(at, heading, far)
      points.push(at)
      break
    }
    const wallAngle = angleTo(hit.wall.a, hit.wall.b)
    // Stop just short of the wall, so the next leg starts on the right side of it.
    at = step(at, heading, Math.max(0, hit.d - 0.5))
    points.push(at)
    time -= hit.d / speed
    if (hits === 0) time = Math.min(time, bounce.afterBounce)
    heading = 2 * wallAngle - heading
    speed *= SPEED_KEPT
  }
  return { points, pop: at }
}

const MAX_WALL_M = 10

/** Breach: straight to the wall, through up to 10 m of it, and out the other side. */
export function throughWallPath(map: ReachMap, from: Vec2, angle: number, metres: number): FlashPath {
  const hit = firstWall(map, from, angle)
  if (hit === null || hit.d > metres * map.metre) {
    const reached = step(from, angle, Math.min(metres * map.metre, hit?.d ?? Infinity))
    return { points: [from, reached], pop: null }
  }
  const front = step(from, angle, hit.d)
  for (let m = 0.4; m <= MAX_WALL_M; m += 0.2) {
    const back = step(front, angle, m * map.metre)
    if (onFloor(map, step(back, angle, -0.3 * map.metre)) && onFloor(map, back) && isOpen(map, back)) return { points: [from, front, back], pop: back }
  }
  return { points: [from, front], pop: null }
}

/** False inside a box or pillar, which the floor drawing doesn't cut out. */
function isOpen(map: ReachMap, p: Vec2): boolean {
  for (let i = 0; i < 12; i++) {
    const hit = firstWall(map, p, (i / 12) * 2 * Math.PI)
    if (hit === null || hit.d > 4 * map.metre) return true
  }
  return false
}

/* --- Keeping a target within reach ------------------------------------------- */

export function flashPath(map: ReachMap, ability: string, spec: AbilityReach, from: Vec2, angle: number): FlashPath | null {
  if (spec.mode === 'through') return throughWallPath(map, from, angle, spec.range)
  const bounce = BOUNCES[ability]
  return spec.mode === 'bounce' && bounce !== undefined ? bouncePath(map, from, angle, bounce) : null
}

/** The closest place to `to` that the ability can really reach. */
export function clampTarget(map: ReachMap, spec: AbilityReach, from: Vec2, to: Vec2): Vec2 {
  const angle = angleTo(from, to)
  const wanted = Math.min(distance(from, to), spec.range * map.metre)
  switch (spec.mode) {
    case 'self':
      return from
    case 'bounce':
    case 'through':
    case 'beam':
      // Only the direction matters; keep the handle at a steady distance.
      return step(from, angle, Math.max(wanted, 6 * map.metre))
    case 'sight': {
      const hit = firstWall(map, from, angle)
      return step(from, angle, hit === null ? wanted : Math.min(wanted, Math.max(0, hit.d - 1)))
    }
    case 'map': {
      for (let d = wanted; d > 0; d -= 0.25 * map.metre) {
        const p = step(from, angle, d)
        if (onFloor(map, p)) return p
      }
      return from
    }
    case 'walk': {
      let best = from
      for (const p of walkCached(map, from, spec.range).cells.values()) {
        if (distance(p, to) < distance(best, to)) best = p
      }
      return best
    }
  }
}

let lastWalk: { map: ReachMap; metres: number; walk: Walk } | null = null

/** Dragging a target asks for the same area many times. */
export function walkCached(map: ReachMap, from: Vec2, metres: number): Walk {
  if (
    lastWalk === null || lastWalk.map !== map || lastWalk.metres !== metres ||
    lastWalk.walk.from.x !== from.x || lastWalk.walk.from.y !== from.y
  ) {
    lastWalk = { map, metres, walk: walkFrom(map, from, metres) }
  }
  return lastWalk.walk
}
