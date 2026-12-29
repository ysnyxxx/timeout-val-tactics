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

export interface Wall {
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

export const step = (p: Vec2, angle: number, d: number): Vec2 => ({
  x: p.x + Math.cos(angle) * d,
  y: p.y + Math.sin(angle) * d,
})
export const distance = (a: Vec2, b: Vec2) => Math.hypot(b.x - a.x, b.y - a.y)
export const angleTo = (a: Vec2, b: Vec2) => Math.atan2(b.y - a.y, b.x - a.x)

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

/** `p`, or the closest floor within `most` of it, so a drop on a wall still counts. Null when there is none. */
export function nearestFloor(map: ReachMap, p: Vec2, most: number): Vec2 | null {
  if (onFloor(map, p)) return p
  for (let r = 3; r <= most; r += 3) {
    for (let i = 0; i < 16; i++) {
      const at = { x: p.x + Math.cos((i * Math.PI) / 8) * r, y: p.y + Math.sin((i * Math.PI) / 8) * r }
      if (onFloor(map, at)) return at
    }
  }
  return null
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

/**
 * Straight on over boxes, to the first real wall or the end of `length`. A full-height
 * line with floor on both sides is a box on the map; a real wall has no floor behind it.
 */
export function overBoxes(map: ReachMap, from: Vec2, angle: number, length: number): Vec2 {
  const dir = { x: Math.cos(angle), y: Math.sin(angle) }
  const side = 0.2 * map.metre
  let far = length
  for (const wall of map.walls) {
    const d = raySegmentIntersect(from, dir, wall)
    if (d === null || d <= 0.01 || d >= far) continue
    if (!onFloor(map, step(from, angle, d - side)) || !onFloor(map, step(from, angle, d + side))) far = d
  }
  return step(from, angle, far)
}

/** Everything in view of a point, as a polygon. A `half` angle gives a cone around `facing`. */
export function viewFrom(map: ReachMap, from: Vec2, metres: number, facing = 0, half = Math.PI): readonly Vec2[] {
  const range = metres * map.metre
  const rays = Math.ceil((RAYS * half) / Math.PI)
  const edge = Array.from({ length: rays + 1 }, (_, i) => {
    const angle = facing - half + (2 * half * i) / rays
    return step(from, angle, Math.min(range, firstWall(map, from, angle)?.d ?? range))
  })
  return half < Math.PI ? [from, ...edge] : edge.slice(1)
}

/* --- Creatures and drones: walking distance on a 1 m grid ----------------- */

interface Walk {
  readonly from: Vec2
  readonly cell: number
  readonly cells: ReadonlyMap<string, Vec2>
  /** The cell each cell was reached from. */
  readonly came: ReadonlyMap<string, string>
}

/** Cheap check that a wall is anywhere near the step from `p` to `q`. */
const touches = ({ a, b }: Wall, p: Vec2, q: Vec2) =>
  Math.max(a.x, b.x) >= Math.min(p.x, q.x) - 0.01 && Math.min(a.x, b.x) <= Math.max(p.x, q.x) + 0.01 &&
  Math.max(a.y, b.y) >= Math.min(p.y, q.y) - 0.01 && Math.min(a.y, b.y) <= Math.max(p.y, q.y) + 0.01

/** Every spot a creature can get to without walking further than its range. */
export function walkFrom(map: ReachMap, from: Vec2, metres: number): Walk {
  const cell = map.metre
  const cells = new Map<string, Vec2>([['0,0', from]])
  const came = new Map<string, string>()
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
          if (near.some((w) => touches(w, p, q) && (raySegmentIntersect(p, dir, w) ?? Infinity) <= length * cell)) continue
          cells.set(next, q)
        }
        best.set(next, total)
        came.set(next, key)
        const bucket = Math.round(total * 10)
        ;(buckets[bucket] ??= []).push([i + di, j + dj])
      }
    }
  }
  return { from, cell, cells, came }
}

/** The shortest way to the reachable cell closest to `to`. */
export function walkPath(walk: Walk, to: Vec2): readonly Vec2[] {
  let key = '0,0'
  for (const [k, p] of walk.cells) if (distance(p, to) < distance(walk.cells.get(key)!, to)) key = k
  const path: Vec2[] = []
  for (let at: string | undefined = key; at !== undefined && at !== '0,0'; at = walk.came.get(at)) path.unshift(walk.cells.get(at)!)
  return [walk.from, ...path]
}

/* --- Paths ------------------------------------------------------------------ */

export interface Flight {
  readonly points: readonly Vec2[]
  /** Where it goes off, or null when it can't. */
  readonly pop: Vec2 | null
}

/** A flash that bounces off walls, then pops. */
export interface Bounce {
  readonly metresPerSecond: number
  /** Longest time from throw to pop. */
  readonly fuse: number
  /** Time to pop after the first bounce, if that is sooner. */
  readonly afterBounce: number
  /** Fades without popping when it never touches a wall. */
  readonly needsWall?: boolean
}

/** Speeds and times are from the VALORANT wiki. */
export const BOUNCES: Readonly<Record<string, readonly Bounce[]>> = {
  'flash-drive': [
    { metresPerSecond: 18, fuse: 1.6, afterBounce: 0.8 },
    { metresPerSecond: 6.3, fuse: 1, afterBounce: 1 },
  ],
  blindside: [{ metresPerSecond: 29, fuse: 2, afterBounce: 0.6, needsWall: true }],
  // The wiki gives 3 s in the air at most, but not how many bounces set it off.
  flashbulb: [{ metresPerSecond: 18, fuse: 3, afterBounce: 1 }],
  dizzy: [{ metresPerSecond: 18, fuse: 0.65, afterBounce: 0.65 }],
}
/** Speed left after a bounce. Estimate: the wiki doesn't give it. */
const SPEED_KEPT = 0.6

/** One step along a path: to the wall ahead and the direction after it, or to the end. */
function advance(map: ReachMap, at: Vec2, heading: number, far: number) {
  const hit = firstWall(map, at, heading)
  if (hit === null || hit.d >= far) return { at: step(at, heading, far), used: far, heading: null }
  // Stop just short of the wall, so the next leg starts on the right side of it.
  return {
    at: step(at, heading, Math.max(0, hit.d - 0.5)),
    used: hit.d,
    heading: 2 * angleTo(hit.wall.a, hit.wall.b) - heading,
  }
}

export function bouncePath(map: ReachMap, from: Vec2, angle: number, bounce: Bounce): Flight {
  const points = [from]
  let at = from
  let heading = angle
  let speed = bounce.metresPerSecond * map.metre
  let time = bounce.fuse
  for (let hits = 0; hits < 6 && time > 0; hits++) {
    const next = advance(map, at, heading, speed * time)
    at = next.at
    points.push(at)
    if (next.heading === null) return { points, pop: hits === 0 && bounce.needsWall ? null : at }
    time -= next.used / speed
    if (hits === 0) time = Math.min(time, bounce.afterBounce)
    heading = next.heading
    speed *= SPEED_KEPT
  }
  return { points, pop: at }
}

/**
 * Straight on for `length` map units, turning at walls. After `bounces` walls
 * it stops at the next one. `kept` is the part of the remaining length left
 * after a bounce.
 */
export function straightPath(
  map: ReachMap, from: Vec2, angle: number, length: number, bounces: number, kept = 1,
): { readonly points: readonly Vec2[]; readonly hits: readonly Vec2[] } {
  const points = [from]
  const hits: Vec2[] = []
  let at = from
  let heading = angle
  let left = length
  while (left > 0.5) {
    const next = advance(map, at, heading, left)
    at = next.at
    points.push(at)
    if (next.heading === null) break
    hits.push(at)
    if (hits.length > bounces) break
    left = (left - next.used) * kept
    heading = next.heading
  }
  return { points, hits }
}

const MAX_WALL_M = 10

/** Straight to the wall, through up to 10 m of it, and out the other side. */
export function throughWallPath(map: ReachMap, from: Vec2, angle: number, metres: number): Flight {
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

/** The closest place to `to` that the ability can really reach. */
export function clampTarget(map: ReachMap, spec: AbilityReach, from: Vec2, to: Vec2): Vec2 {
  const angle = angleTo(from, to)
  const wanted = Math.min(distance(from, to), spec.range * map.metre)
  const least = (metres: number) => step(from, angle, Math.max(wanted, metres * map.metre))
  switch (spec.mode) {
    case 'self':
      return from
    case 'throw':
    case 'steer':
      return least(1)
    case 'bolt':
    case 'lane':
    case 'run':
    case 'slide':
    case 'curve':
    case 'through':
      // Only the direction matters; keep the handle at a steady distance.
      return least(6)
    case 'bounce':
      return least(spec.free ? 1 : 6)
    case 'beam':
      return least(spec.shortest === undefined ? 6 : (spec.start ?? 0) + spec.shortest)
    case 'wall':
      if (spec.floor && onOpenFloor(map, from, step(from, angle, wanted))) return step(from, angle, wanted)
      return nearestWall(map, spec, from, angle) ?? least(Math.min(6, spec.range))
    case 'fixed': {
      for (let d = spec.range; d > 0; d -= 0.25) {
        const p = step(from, angle, d * map.metre)
        if (onFloor(map, p) && isOpen(map, p)) return p
      }
      return from
    }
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

/** This close to a wall, in metres, a skill snaps to the wall. */
const SNAP_M = 1.5

/** The place is in view and not at a wall, so a skill there is on the floor. */
export function onOpenFloor(map: ReachMap, from: Vec2, to: Vec2): boolean {
  const hit = firstWall(map, from, angleTo(from, to))
  return (hit === null || hit.d - distance(from, to) > SNAP_M * map.metre) && onFloor(map, to)
}

/** The wall spot closest to the aimed direction, or null with no wall in range. */
function nearestWall(map: ReachMap, spec: AbilityReach, from: Vec2, angle: number): Vec2 | null {
  for (let turn = 0; turn <= Math.PI; turn += 0.05) {
    for (const a of [angle + turn, angle - turn]) {
      const hit = firstWall(map, from, a)
      if (hit !== null && hit.d <= spec.range * map.metre) return step(from, a, Math.max(0, hit.d - 0.5))
    }
  }
  return null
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
