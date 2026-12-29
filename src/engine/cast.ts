/**
 * What one use of an ability does on the map: its path, where it ends, and the
 * area it covers.
 *
 * Flat-map estimate, like `reach.ts`. Pure module: no React, no DOM.
 */
import type { AbilityReach } from '../data/abilityReach.ts'
import { choices, isSky } from '../data/abilityReach.ts'
import type { Vec2 } from '../types/tactics.ts'
import type { ReachMap } from './reach.ts'
import type { SkyPlace } from './sky.ts'
import { popHeight, seenFromSky, skyAt } from './sky.ts'
import {
  angleTo, BOUNCES, bouncePath, distance, firstWall, onFloor, onOpenFloor, overBoxes, step, straightPath, throughWallPath, viewFrom,
  walkCached, walkPath,
} from './reach.ts'

export interface Zone {
  /** One shape, or many small ones. */
  readonly pieces: readonly (readonly Vec2[])[]
  /** `area` is filled, `flash` is what a flash can blind, `wall` is a line. */
  readonly look: 'area' | 'flash' | 'wall'
}

export interface Cast {
  readonly line: readonly Vec2[]
  /** Places where it touches a wall on the way. */
  readonly bounces: readonly Vec2[]
  /** Where it goes off, or null when it can't. */
  readonly end: Vec2 | null
  readonly flash: boolean
  readonly zones: readonly Zone[]
  /** Why it doesn't work here, in words for the user. */
  readonly problem: string | null
  /** Something the app can't tell, in words for the user. */
  readonly warning: string | null
}

/** One use: where from, where to, and what the player picked. */
export interface Use {
  readonly from: Vec2
  readonly to: Vec2
  /** Index into `choices(spec)`. */
  readonly choice: number
  /** How far the middle of a steered path is pushed sideways, in metres. */
  readonly bend: number
}

const FLASH_SEEN_M = 25
/** Part of a throw's remaining distance left after it hits a wall. Estimate. */
const THROW_KEPT = 0.4
const TURRET_HALF_ANGLE = (50 * Math.PI) / 180
/** A runner hitting a wall flatter than this slides along it. Estimate. */
const SLIDE_ANGLE = Math.PI / 4

const circle = (at: Vec2, radius: number): Vec2[] =>
  Array.from({ length: 48 }, (_, i) => step(at, (i / 24) * Math.PI, radius))

/** A strip `half` wide on each side of a line of points. */
function strip(points: readonly Vec2[], half: number): Vec2[] {
  const side = (turn: number) =>
    points.map((p, i) => {
      const along = angleTo(points[Math.max(0, i - 1)]!, points[Math.min(points.length - 1, i + 1)]!)
      return step(p, along + turn, half)
    })
  return [...side(-Math.PI / 2), ...side(Math.PI / 2).reverse()]
}

/** A curve from `from` to `to`, its middle pushed `bend` map units to the right. */
export function bentPath(from: Vec2, to: Vec2, bend: number): Vec2[] {
  if (bend === 0) return [from, to]
  const mid = step({ x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }, angleTo(from, to) + Math.PI / 2, 2 * bend)
  return Array.from({ length: 25 }, (_, i) => {
    const t = i / 24
    const u = 1 - t
    return {
      x: u * u * from.x + 2 * u * t * mid.x + t * t * to.x,
      y: u * u * from.y + 2 * u * t * mid.y + t * t * to.y,
    }
  })
}

/** The first `length` of a line of points, stopped at a wall when `map` is given. */
function cut(points: readonly Vec2[], length: number, map: ReachMap | null): Vec2[] {
  const kept = [points[0]!]
  let left = length
  for (const next of points.slice(1)) {
    const at = kept.at(-1)!
    const angle = angleTo(at, next)
    const wall = map === null ? null : firstWall(map, at, angle)
    const far = Math.min(distance(at, next), left)
    if (wall !== null && wall.d <= far) return [...kept, step(at, angle, Math.max(0, wall.d - 0.5))]
    kept.push(step(at, angle, far))
    left -= far
    if (left <= 0.01) break
  }
  return kept
}

/**
 * Along a curve, bouncing off the walls it meets. It pops on a timer, so a bounce
 * only turns it. Guides agree on the bounce; that it goes straight on after it is
 * our estimate.
 */
function curvePath(map: ReachMap, points: readonly Vec2[], length: number): { line: readonly Vec2[]; hit: readonly Vec2[] } {
  const free = cut(points, length, null)
  const line = [free[0]!]
  let left = length
  for (const next of free.slice(1)) {
    const at = line.at(-1)!
    const angle = angleTo(at, next)
    const far = distance(at, next)
    if ((firstWall(map, at, angle)?.d ?? Infinity) <= far) {
      const after = straightPath(map, at, angle, left, Infinity)
      return { line: [...line, ...after.points.slice(1)], hit: after.hits }
    }
    line.push(next)
    left -= far
  }
  return { line, hit: [] }
}

/** Runs on, sliding along slanted walls, until a wall stops it. */
function slidePath(map: ReachMap, from: Vec2, angle: number, length: number): Vec2[] {
  const points = [from]
  let heading = angle
  let left = length
  for (let i = 0; i < 12 && left > 1; i++) {
    const at = points.at(-1)!
    const hit = firstWall(map, at, heading)
    if (hit === null || hit.d >= left) return [...points, step(at, heading, left)]
    points.push(step(at, heading, Math.max(0, hit.d - 0.5)))
    left -= hit.d
    const wall = angleTo(hit.wall.a, hit.wall.b)
    const off = Math.atan2(Math.sin(heading - wall), Math.cos(heading - wall))
    const along = Math.abs(off) < Math.PI / 2 ? wall : wall + Math.PI
    const slant = Math.abs(Math.atan2(Math.sin(heading - along), Math.cos(heading - along)))
    if (slant > SLIDE_ANGLE) break
    heading = along
  }
  return points
}

/** Skills whose path follows from the direction alone, so a pro spot can show it. */
const AIM_IS_ENOUGH = ['self', 'beam', 'lane', 'run', 'slide', 'bounce', 'through']

/** What a pro spot's ability does, when the match data is enough to tell. */
export function proUse(spec: AbilityReach, from: Vec2, angle: number | null, metre: number): Use | null {
  const known = AIM_IS_ENOUGH.includes(spec.mode) || spec.everyHit === true
  if (!known || (angle === null && spec.mode !== 'self')) return null
  const far = Math.max(1, spec.range) * metre
  const a = angle ?? 0
  return { from, to: { x: from.x + Math.cos(a) * far, y: from.y + Math.sin(a) * far }, choice: 0, bend: 0 }
}

/**
 * True when a pro spot can only show how big the skill is, not where it lands:
 * it covers an area, and `proUse` can't tell where.
 */
export const sizeOnly = (spec: AbilityReach, angle: number | null): boolean =>
  proUse(spec, { x: 0, y: 0 }, angle, 1) === null && spec.size >= 1 && spec.shape === undefined

const ON_FLOOR = 'On the floor here. The VALORANT wiki says it needs a wall, so test this spot in a custom game.'
const NO_FLOOR = 'There is no floor to land on there.'

/** Four walls from the middle, each stopped by the first real wall. */
function cross(map: ReachMap, spec: AbilityReach, at: Vec2, angle: number): Zone[] {
  const far = spec.size * map.metre
  return [1, 3, 5, 7].map((k) => {
    const a = angle + (k * Math.PI) / 4
    return { look: 'wall', pieces: [[at, step(at, a, Math.min(far, firstWall(map, at, a)?.d ?? far))]] }
  })
}

export function cast(
  map: ReachMap, ability: string, spec: AbilityReach, use: Use, places: readonly SkyPlace[] = [],
): Cast {
  const m = map.metre
  const { from, to } = use
  const angle = angleTo(from, to)
  const aimed = distance(from, to)
  const picked = choices(spec)[use.choice]
  const sky = isSky(spec, use.choice)

  const area = (at: Vec2): Zone[] =>
    spec.size === 0 ? [] : [{ look: 'area', pieces: [spec.blocked ? viewFrom(map, at, spec.size) : circle(at, spec.size * m)] }]
  const seen = (at: Vec2 | null, metres = FLASH_SEEN_M): Zone[] =>
    at === null ? [] : [{ look: 'flash', pieces: [viewFrom(map, at, metres)] }]
  const done = (line: readonly Vec2[], zones: readonly Zone[], more: Partial<Cast> = {}): Cast => ({
    line, zones, bounces: [], end: line.at(-1)!, flash: false, problem: null, warning: null, ...more,
  })

  if (sky) {
    const block = (problem: string) => done([from, to], [], { end: null, problem })
    const start = skyAt(map, places, from)
    const land = skyAt(map, places, to)
    if (start.roof === 'roof') return block(`${start.name} has a roof. You can't throw into the sky from here.`)
    if (land.roof === 'roof') return block(`${land.name} has a roof. A sky throw can't get in there.`)
    const unsure = [start, land].find((s) => s.roof === 'unsure')
    const warning = unsure === undefined ? null : `Not sure if there is a roof ${unsure.name === null ? 'here' : `near ${unsure.name}`}. Test it in a custom game.`
    if (spec.mode === 'bounce') {
      const height = popHeight(BOUNCES[ability]![0]!, aimed / m)
      const pieces = seenFromSky(map, places, to, height, spec.size || FLASH_SEEN_M)
      return done([from, to], [{ look: 'flash', pieces }], { flash: true, warning })
    }
    if (!onFloor(map, to)) return block(NO_FLOOR)
    return done([from, to], spec.shape === 'cross' ? cross(map, spec, to, angle) : area(to), { warning })
  }

  switch (spec.mode) {
    case 'self':
      return done([from], area(from))

    case 'map':
      if (spec.shape === 'divide') {
        const across = angle + Math.PI / 2 + (use.choice * Math.PI) / 4
        return done([from, to], [{ look: 'wall', pieces: [[step(to, across, 200 * m), step(to, across, -200 * m)]] }])
      }
      if (spec.shape === 'strip') {
        const turned = angle + (use.choice * Math.PI) / 4
        return done([from, to], [{ look: 'area', pieces: [strip([to, step(to, turned, spec.length! * m)], spec.size * m)] }])
      }
      return done([from, to], area(to))

    case 'fixed':
      return done([from, to], spec.size > 0 ? area(to) : seen(to))

    case 'sight':
      if (spec.shape === 'cone') return done([from, to], [{ look: 'area', pieces: [viewFrom(map, to, spec.size, angle, TURRET_HALF_ANGLE)] }])
      if (spec.shape === 'bar') {
        const across = angle + Math.PI / 2 + (use.choice * Math.PI) / 4
        const half = (spec.length! / 2) * m
        const arm = (a: number) => step(to, a, Math.min(half, firstWall(map, to, a)?.d ?? half))
        return done([from, to], [{ look: 'wall', pieces: [[arm(across), arm(across + Math.PI)]] }])
      }
      return done([from, to], area(to))

    case 'throw': {
      const { points, hits } = straightPath(map, from, angle, aimed, spec.sticks ? 0 : Infinity, THROW_KEPT)
      const end = points.at(-1)!
      if (!onFloor(map, end)) return done(points, [], { bounces: hits, end: null, problem: NO_FLOOR })
      if (spec.shape !== 'cross') return done(points, area(end), { bounces: hits })
      return done(points, cross(map, spec, end, angle), { bounces: hits })
    }

    case 'bolt': {
      const turns = spec.choice === 'bounces' ? use.choice : spec.bounces!
      const { points, hits } = straightPath(map, from, angle, spec.range * m, turns)
      if (spec.everyHit) return done(points, hits.flatMap(area), { bounces: hits })
      return done(points, area(points.at(-1)!), { bounces: hits.slice(0, turns) })
    }

    case 'beam': {
      if (spec.shape === 'cone') {
        const half = (spec.size * Math.PI) / 180
        const edge = Array.from({ length: 13 }, (_, i) => step(from, angle - half + (half * i) / 6, spec.range * m))
        return done([from, step(from, angle, spec.range * m)], [{ look: 'area', pieces: [[from, ...edge]] }])
      }
      const slow = picked === 'Slow'
      const start = (spec.start ?? 0) * m
      const longest = slow ? start + (spec.range * m - start) / 2 : spec.range * m
      const length = spec.shortest === undefined ? longest : Math.min(aimed, longest)
      const line = spec.bends && use.bend !== 0
        ? cut(bentPath(from, to, use.bend * m), longest, null)
        : [from, step(from, angle, length)]
      const near = start === 0 ? line : [step(from, angle, start), line.at(-1)!]
      if (spec.size < 1) return done([from], [{ look: 'wall', pieces: [line] }])
      return done(line, [{ look: 'area', pieces: [strip(near, spec.size * m)] }])
    }

    case 'lane': {
      // The walls go through a box when the throw passes over it, so only a real wall stops them.
      const end = overBoxes(map, from, angle, spec.range * m)
      const back = step(from, angle, -1.5 * m)
      const wall = (turn: number): Zone => ({
        look: 'wall', pieces: [[step(back, angle + turn, spec.size * m), step(end, angle + turn, spec.size * m)]],
      })
      return done([from, end], [wall(-Math.PI / 2), wall(Math.PI / 2)])
    }

    case 'steer': {
      const line = cut(bentPath(from, to, use.bend * m), spec.range * m, map)
      return done(line, spec.flash ? seen(line.at(-1)!) : area(line.at(-1)!), { flash: spec.flash ?? false })
    }

    case 'walk': {
      const line = walkPath(walkCached(map, from, spec.range), to)
      return done(line, area(line.at(-1)!))
    }

    case 'run': {
      const { points, hits } = straightPath(map, from, angle, spec.range * m, Infinity)
      return done(points, [], { bounces: hits })
    }

    case 'slide':
      return done(slidePath(map, from, angle, spec.range * m), [])

    case 'bounce': {
      const kinds = BOUNCES[ability]!
      const kind = kinds[Math.min(use.choice, kinds.length - 1)]!
      // A nearer pop is the same throw aimed higher, so it moves slower over the ground.
      const speed = spec.free ? Math.min(kind.metresPerSecond, aimed / m / kind.fuse) : kind.metresPerSecond
      const { points, pop } = bouncePath(map, from, angle, { ...kind, metresPerSecond: speed })
      return done(points, seen(pop, spec.size || undefined), {
        bounces: points.slice(1, -1), end: pop, flash: true,
        problem: pop === null ? 'It fades if it never touches a wall.' : null,
      })
    }

    case 'curve': {
      const turn = use.choice === 0 ? -1 : 1
      const path = [from, step(from, angle, 4 * m)]
      for (let i = 1; i <= 8; i++) path.push(step(path.at(-1)!, angle + (turn * i * Math.PI) / 16, 0.62 * m))
      const { line, hit } = curvePath(map, path, spec.range * m)
      return done(line, seen(line.at(-1)!), { flash: true, bounces: hit })
    }

    case 'through': {
      const { points, pop } = throughWallPath(map, from, angle, spec.range)
      const problem = pop === null ? 'No wall in reach, or the wall is too thick.' : null
      if (spec.length === undefined) return done(points, seen(pop), { bounces: points.slice(1, -1), end: pop, flash: true, problem })
      const zones: Zone[] = pop === null ? [] : [{ look: 'area', pieces: [strip([pop, step(pop, angle, spec.length * m)], spec.size * m)] }]
      return done(points, zones, { bounces: points.slice(1, -1), end: pop, problem })
    }

    case 'wall':
      return onWall(map, spec, use, done, seen)
  }
}

/** Skills that stick to a wall. */
function onWall(
  map: ReachMap, spec: AbilityReach, { from, to, choice }: Use,
  done: (line: readonly Vec2[], zones: readonly Zone[], more?: Partial<Cast>) => Cast,
  seen: (at: Vec2 | null) => Zone[],
): Cast {
  const m = map.metre
  const angle = angleTo(from, to)
  if (spec.floor && onOpenFloor(map, from, to)) {
    return done([from, to], [{ look: 'area', pieces: [viewFrom(map, to, spec.size)] }], { warning: ON_FLOOR })
  }
  const hit = firstWall(map, from, angle)
  if (hit === null || hit.d > spec.range * m) return done([from, to], [], { end: null, problem: 'No wall in reach.' })
  if (spec.choice === 'far-side') {
    if (choice === 0) return done([from, to], seen(to), { flash: true })
    const { points, pop } = throughWallPath(map, from, angle, spec.range)
    return done(points, seen(pop), {
      bounces: points.slice(1, -1), end: pop, flash: true, problem: pop === null ? 'The wall is too thick.' : null,
    })
  }
  // Straight out of the wall, on the agent's side.
  const wall = angleTo(hit.wall.a, hit.wall.b)
  const out = Math.sin(angle - wall) > 0 ? wall - Math.PI / 2 : wall + Math.PI / 2
  if (spec.shape === 'cone') return done([from, to], [{ look: 'area', pieces: [viewFrom(map, to, spec.size, out, Math.PI / 2)] }])
  if (spec.shape === 'box') {
    const deep = Math.min(spec.length! * m, firstWall(map, to, out)?.d ?? Infinity)
    return done([from, to], [{ look: 'area', pieces: [strip([to, step(to, out, deep)], spec.size * m)] }])
  }
  const across = firstWall(map, to, out)?.d ?? Infinity
  if (spec.shape === 'wire' && across > spec.size * m) {
    return done([from, to], [], { end: null, problem: `The other wall is more than ${spec.size} m away.` })
  }
  return done([from, to], [{ look: 'wall', pieces: [[to, step(to, out, Math.min(across, spec.size * m))]] }])
}
