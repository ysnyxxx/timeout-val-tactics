/**
 * TIMEOUT - unified tactical floorplan.
 *
 * ORIGINAL WORK. Every rectangle below is hand-authored in our own 1000x1000
 * space. Nothing is traced from, measured against, or derived from Riot map
 * art. The callout VOCABULARY (A Site, Heaven, Mid, B Site) is reused the way
 * a coach's whiteboard reuses it.
 *
 * WHY THIS FILE EXISTS
 * The previous map drew walls from one list and floor blocks from another, so
 * what a coach SAW and what the raycast actually occluded could drift apart.
 * Here the walkable area is the single source of truth: `FLOORPLAN_WALLS` is
 * COMPUTED from the silhouette's own boundary, so a wall exists exactly where
 * the floor visibly ends. Occlusion and artwork cannot disagree.
 */

import type { ElevationPlane, Vec2, WallSegment } from '../types/tactics.ts'

/** An axis-aligned area, in map units. */
export interface Rect {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

export function rect(x1: number, y1: number, x2: number, y2: number): Rect {
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 }
}

/**
 * The walkable silhouette, as overlapping rectangles.
 *
 * Neighbours deliberately OVERLAP rather than merely touching: a shared edge
 * would be read as a boundary by the wall builder and would wall off a
 * doorway that is visibly open.
 */
export const WALKABLE: readonly Rect[] = [
  rect(360, 70, 640, 170), // defender spawn
  rect(440, 160, 540, 245), // spawn -> mid
  rect(560, 150, 700, 250), // A link
  rect(600, 140, 880, 350), // A site
  rect(755, 340, 880, 555), // A main
  rect(615, 465, 880, 585), // A main -> right rotate (wide corner)
  rect(555, 545, 680, 860), // right rotate
  rect(360, 835, 640, 935), // attacker spawn
  rect(415, 235, 565, 330), // mid upper
  rect(415, 320, 565, 600), // mid
  rect(545, 235, 625, 330), // catwalk shelf
  rect(215, 370, 425, 545), // market
  rect(215, 535, 340, 730), // market -> B
  rect(105, 655, 405, 865), // B site
  rect(395, 755, 570, 862), // B main
]

/** Cover that blocks sight but sits inside the floor. */
export interface CoverBlock {
  readonly id: string
  readonly area: Rect
  /** `low` blocks the ground plane only; a raised observer sees over it. */
  readonly height: 'low' | 'full'
}

export const COVER: readonly CoverBlock[] = [
  { id: 'cv-a-1', area: rect(700, 230, 748, 278), height: 'low' },
  { id: 'cv-a-2', area: rect(772, 196, 820, 236), height: 'low' },
  { id: 'cv-a-main', area: rect(790, 400, 838, 446), height: 'low' },
  { id: 'cv-mid', area: rect(458, 428, 506, 476), height: 'low' },
  { id: 'cv-b-1', area: rect(212, 742, 260, 790), height: 'low' },
  { id: 'cv-b-2', area: rect(278, 698, 322, 738), height: 'low' },
  { id: 'cv-market', area: rect(248, 404, 292, 444), height: 'low' },
]

/** A named area painted onto the floor. */
export type ZoneKind = 'plant' | 'elevated' | 'spawn'

export interface FloorZone {
  readonly id: string
  readonly name: string
  readonly area: Rect
  readonly kind: ZoneKind
}

export const ZONES: readonly FloorZone[] = [
  { id: 'z-a-plant', name: 'A', area: rect(662, 196, 822, 312), kind: 'plant' },
  { id: 'z-b-plant', name: 'B', area: rect(158, 700, 330, 820), kind: 'plant' },
  { id: 'z-heaven', name: 'HEAVEN', area: rect(605, 148, 700, 248), kind: 'elevated' },
  { id: 'z-catwalk', name: 'CATWALK', area: rect(547, 250, 623, 326), kind: 'elevated' },
  { id: 'z-def-spawn', name: 'DEF SPAWN', area: rect(362, 72, 638, 168), kind: 'spawn' },
  { id: 'z-atk-spawn', name: 'ATK SPAWN', area: rect(362, 837, 638, 933), kind: 'spawn' },
]

/** Hand-placed callout captions. Positions are chosen to never collide. */
export interface FloorLabel {
  readonly id: string
  readonly text: string
  readonly at: Vec2
  readonly tone: 'area' | 'elevated' | 'plant' | 'spawn'
  readonly size?: number
}

/**
 * Captions are authored, not derived.
 *
 * Deriving them from zone centres is what previously stacked HEAVEN on top of
 * A SITE and MID on top of CATWALK. Placing them by hand costs a few lines and
 * guarantees clearance; `floorplan.test.ts` asserts the clearance holds.
 */
export const FLOOR_LABELS: readonly FloorLabel[] = [
  { id: 'l-def', text: 'DEF SPAWN', at: { x: 500, y: 122 }, tone: 'spawn' },
  { id: 'l-heaven', text: 'HEAVEN', at: { x: 652, y: 202 }, tone: 'elevated' },
  { id: 'l-a-site', text: 'A SITE', at: { x: 812, y: 168 }, tone: 'area' },
  { id: 'l-a-main', text: 'A MAIN', at: { x: 818, y: 528 }, tone: 'area' },
  { id: 'l-catwalk', text: 'CATWALK', at: { x: 585, y: 294 }, tone: 'elevated' },
  { id: 'l-mid', text: 'MID', at: { x: 488, y: 566 }, tone: 'area' },
  { id: 'l-market', text: 'MARKET', at: { x: 318, y: 498 }, tone: 'area' },
  { id: 'l-b-site', text: 'B SITE', at: { x: 252, y: 676 }, tone: 'area' },
  { id: 'l-b-main', text: 'B MAIN', at: { x: 482, y: 806 }, tone: 'area' },
  { id: 'l-atk', text: 'ATK SPAWN', at: { x: 500, y: 888 }, tone: 'spawn' },
]

/** One span of a boundary line that survived subtraction. */
interface Span {
  readonly from: number
  readonly to: number
}

/** Remove `cuts` from `[from, to]`, returning what is left. */
function subtractSpans(from: number, to: number, cuts: readonly Span[]): Span[] {
  let open: Span[] = [{ from, to }]
  for (const cut of cuts) {
    const next: Span[] = []
    for (const span of open) {
      if (cut.to <= span.from || cut.from >= span.to) {
        next.push(span)
        continue
      }
      if (cut.from > span.from) next.push({ from: span.from, to: cut.from })
      if (cut.to < span.to) next.push({ from: cut.to, to: span.to })
    }
    open = next
  }
  return open.filter((s) => s.to - s.from > 0.5)
}

/**
 * Build the wall segments that bound the walkable silhouette.
 *
 * A point on a rectangle's edge is on the union boundary unless some OTHER
 * rectangle contains it in its interior - that is exactly the case where two
 * rooms overlap and the edge is really an open doorway. Subtracting those
 * spans leaves the outline a coach can actually see.
 */
export function buildFloorplanWalls(areas: readonly Rect[] = WALKABLE): WallSegment[] {
  const walls: WallSegment[] = []
  const both: readonly ElevationPlane[] = ['ground', 'elevated']

  areas.forEach((r, index) => {
    const right = r.x + r.w
    const bottom = r.y + r.h

    // Horizontal edges (top, then bottom).
    for (const [edgeY, tag] of [
      [r.y, 'n'],
      [bottom, 's'],
    ] as const) {
      const cuts: Span[] = []
      for (const s of areas) {
        if (s === r) continue
        if (!(s.y < edgeY && edgeY < s.y + s.h)) continue
        cuts.push({ from: Math.max(r.x, s.x), to: Math.min(right, s.x + s.w) })
      }
      for (const span of subtractSpans(r.x, right, cuts)) {
        walls.push({
          id: `fp-${index}-${tag}-${span.from}`,
          a: { x: span.from, y: edgeY },
          b: { x: span.to, y: edgeY },
          blocks: both,
        })
      }
    }

    // Vertical edges (left, then right).
    for (const [edgeX, tag] of [
      [r.x, 'w'],
      [right, 'e'],
    ] as const) {
      const cuts: Span[] = []
      for (const s of areas) {
        if (s === r) continue
        if (!(s.x < edgeX && edgeX < s.x + s.w)) continue
        cuts.push({ from: Math.max(r.y, s.y), to: Math.min(bottom, s.y + s.h) })
      }
      for (const span of subtractSpans(r.y, bottom, cuts)) {
        walls.push({
          id: `fp-${index}-${tag}-${span.from}`,
          a: { x: edgeX, y: span.from },
          b: { x: edgeX, y: span.to },
          blocks: both,
        })
      }
    }
  })

  return walls
}

/** Cover blocks contribute their four edges as occluders. */
export function buildCoverWalls(cover: readonly CoverBlock[] = COVER): WallSegment[] {
  const walls: WallSegment[] = []
  for (const block of cover) {
    const { x, y, w, h } = block.area
    // A low crate blocks the ground plane only - a raised observer sees over.
    const blocks: readonly ElevationPlane[] =
      block.height === 'low' ? ['ground'] : ['ground', 'elevated']
    const corners: readonly [Vec2, Vec2][] = [
      [{ x, y }, { x: x + w, y }],
      [{ x: x + w, y }, { x: x + w, y: y + h }],
      [{ x: x + w, y: y + h }, { x, y: y + h }],
      [{ x, y: y + h }, { x, y }],
    ]
    corners.forEach(([a, b], i) => {
      walls.push({ id: `${block.id}-${i}`, a, b, blocks, callout: block.id })
    })
  }
  return walls
}

/**
 * Every occluder on the map: the floorplan outline plus cover.
 *
 * This is what both the renderer and the raycast engine consume.
 */
export const FLOORPLAN_WALLS: readonly WallSegment[] = [
  ...buildFloorplanWalls(),
  ...buildCoverWalls(),
]

/**
 * Is a point inside the walkable silhouette?
 *
 * `tolerance` inflates each room by that many units. A raycast endpoint
 * lands exactly ON a wall line, where floating-point rounding can place it
 * a fraction outside; a small tolerance treats that as still on the floor,
 * which is what it physically is.
 */
export function isWalkable(
  point: Vec2,
  areas: readonly Rect[] = WALKABLE,
  tolerance = 0,
): boolean {
  return areas.some(
    (r) =>
      point.x >= r.x - tolerance &&
      point.x <= r.x + r.w + tolerance &&
      point.y >= r.y - tolerance &&
      point.y <= r.y + r.h + tolerance,
  )
}

/**
 * How far above an Operator the "ANGLE OPEN" badge is drawn, in map units.
 *
 * It has to clear two things: the Operator's own ring, and the callout caption
 * of whatever area the Operator is standing in. On the Heaven shelf those sit
 * almost on top of each other, which is why the badge needs this much lift.
 * `floorplan.test.ts` asserts the clearance against every caption.
 */
export const ANGLE_OPEN_OFFSET = 38

/** Font size of that badge, used for its clearance box. */
export const ANGLE_OPEN_FONT = 16
