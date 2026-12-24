/**
 * Throws that go up and over walls: where the sky is open, and what a flash
 * high in the air can blind.
 *
 * Pure module: no React, no DOM.
 */
import type { Roof } from '../data/roofs.ts'
import type { Vec2 } from '../types/tactics.ts'
import type { Bounce, ReachMap } from './reach.ts'
import { distance, firstWall, onFloor, step } from './reach.ts'
import { raySegmentIntersect } from './raycast.ts'

/** A named place and whether it has a roof. */
export interface SkyPlace {
  readonly name: string
  readonly at: Vec2
  readonly roof: Roof
}

/** A place's picture only tells about the area close around it. */
const PLACE_REACH_M = 14
/** Another place this much further away is too close to rule out. */
const CLEARLY_NEARER = 1.35

/** Is there a roof here? Unsure unless the closest named place settles it. */
export function skyAt(map: ReachMap, places: readonly SkyPlace[], p: Vec2): { readonly roof: Roof; readonly name: string | null } {
  let best: SkyPlace | null = null
  for (const place of places) {
    if (best === null || distance(place.at, p) < distance(best.at, p)) best = place
  }
  if (best === null) return { roof: 'unsure', name: null }
  const d = distance(best.at, p)
  const unsure = { roof: 'unsure', name: best.name } as const
  if (d > PLACE_REACH_M * map.metre) return unsure
  if (places.some((o) => o.roof !== best.roof && distance(o.at, p) < d * CLEARLY_NEARER)) return unsure
  const wall = firstWall(map, best.at, Math.atan2(p.y - best.at.y, p.x - best.at.x))
  return wall !== null && wall.d < d ? unsure : { roof: best.roof, name: best.name }
}

const GRAVITY = 2.94
const EYE = 1.6
/** Height of a full wall. Estimate: the maps don't store it. */
const WALL_HEIGHT = 5

/** How high a flash is when it pops, thrown to land `metres` away on time. */
export function popHeight(flash: Bounce, metres: number): number {
  const path = flash.metresPerSecond * flash.fuse
  const up = Math.sqrt(Math.max(0, path ** 2 - metres ** 2))
  return EYE + up - (GRAVITY * flash.fuse ** 2) / 2
}

const checked = new WeakMap<readonly SkyPlace[], Map<string, boolean>>()

/** Floor without a roof, remembered per half metre because dragging asks for the same spots again. */
function openFloor(map: ReachMap, places: readonly SkyPlace[], p: Vec2): boolean {
  let known = checked.get(places)
  if (known === undefined) checked.set(places, (known = new Map()))
  const cell = map.metre / 2
  const [i, j] = [Math.round(p.x / cell), Math.round(p.y / cell)]
  const key = `${i},${j}`
  let open = known.get(key)
  if (open === undefined) {
    const at = { x: i * cell, y: j * cell }
    open = onFloor(map, at) && skyAt(map, places, at).roof !== 'roof'
    known.set(key, open)
  }
  return open
}

/** Floor that a flash `height` metres up can blind: walls only hide a strip behind them. */
export function seenFromSky(
  map: ReachMap, places: readonly SkyPlace[], pop: Vec2, height: number, metres: number,
): readonly (readonly Vec2[])[] {
  const m = map.metre
  const shadow = height > WALL_HEIGHT ? (WALL_HEIGHT - EYE) / (height - WALL_HEIGHT) : Infinity
  const rays = 120
  const width = Math.PI / rays
  const pieces: Vec2[][] = []
  for (let i = 0; i < rays; i++) {
    const angle = (2 * Math.PI * i) / rays
    const dir = { x: Math.cos(angle), y: Math.sin(angle) }
    const walls = map.walls
      .map((w) => raySegmentIntersect(pop, dir, w))
      .filter((d): d is number => d !== null && d < metres * m)
    let from: number | null = null
    for (let r = 0; r <= metres; r++) {
      const at = step(pop, angle, r * m)
      const hidden =
        r === metres || walls.some((d) => d < r * m && r * m < d * (1 + shadow)) || !openFloor(map, places, at)
      if (!hidden) from ??= r
      else if (from !== null) {
        const near = Math.max(0, from - 0.5) * m
        const far = (r - 0.5) * m
        pieces.push([
          step(pop, angle - width, near), step(pop, angle - width, far),
          step(pop, angle + width, far), step(pop, angle + width, near),
        ])
        from = null
      }
    }
  }
  return pieces
}
