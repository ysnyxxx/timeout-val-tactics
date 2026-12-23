import type { MapCallout, Vec2 } from '../../types/tactics.ts'

export type LabelPlace = Pick<MapCallout, 'id' | 'name' | 'position' | 'plane'>
/** Which side of its marker a tag sits on. */
export type TagSide = 'right' | 'left' | 'above' | 'below'

export interface Rect {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

export interface PlaceTag {
  readonly id: string
  readonly text: string
  readonly at: Vec2
  readonly side: TagSide
  readonly box: Rect
}

/** From the middle of a marker to the edge of its tag. */
const TAG_GAP = 16
const MARKER = 8

/** A, B or C for a plant site, otherwise null. */
export function siteLetter(name: string): string | null {
  return /^([ABC]) Site$/.exec(name)?.[1] ?? null
}

export function isSpawn(name: string): boolean {
  return /spawn$/i.test(name)
}

export function pinBox({ x, y }: Vec2): Rect {
  return { x: x - 18, y: y - 48, w: 36, h: 52 }
}

export function spawnBox({ x, y }: Vec2, name: string, fontSize: number): Rect {
  const w = name.length * fontSize * 1.15
  return { x: x - w / 2, y: y - fontSize, w, h: fontSize * 2 }
}

function overlap(a: Rect, b: Rect): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
  return w > 0 && h > 0 ? w * h : 0
}

/** How much of a box is off the 1000x1000 map. */
function outside(r: Rect): number {
  return r.w * r.h - overlap(r, { x: 0, y: 0, w: 1000, h: 1000 })
}

/**
 * Put each place name in a tag beside its marker, on the side where it covers
 * the least of the other names, markers and site pins, and stays on the map.
 */
export function layoutTags(places: readonly LabelPlace[], fontSize: number): readonly PlaceTag[] {
  const named = places.filter((p) => siteLetter(p.name) === null && !isSpawn(p.name))
  const taken: Rect[] = places.map(({ name, position }) => {
    if (siteLetter(name) !== null) return pinBox(position)
    if (isSpawn(name)) return spawnBox(position, name, fontSize)
    return { x: position.x - MARKER, y: position.y - MARKER, w: MARKER * 2, h: MARKER * 2 }
  })

  return named.map(({ id, name, position, plane }) => {
    const text = `${name.toUpperCase()}${plane === 'elevated' ? ' \u2191' : ''}`
    const w = text.length * fontSize * 0.7 + fontSize
    const h = fontSize * 1.7
    const boxes: Record<TagSide, Rect> = {
      right: { x: position.x + TAG_GAP, y: position.y - h / 2, w, h },
      left: { x: position.x - TAG_GAP - w, y: position.y - h / 2, w, h },
      above: { x: position.x - w / 2, y: position.y - TAG_GAP - h, w, h },
      below: { x: position.x - w / 2, y: position.y + TAG_GAP, w, h },
    }
    // Names read best pointing in from the outside of the map.
    const order: readonly TagSide[] = position.x >= 500
      ? ['right', 'left', 'above', 'below']
      : ['left', 'right', 'above', 'below']
    const cost = (side: TagSide) => taken.reduce((sum, r) => sum + overlap(boxes[side], r), outside(boxes[side]))
    const side = order.reduce((best, next) => (cost(next) < cost(best) ? next : best))
    taken.push(boxes[side])
    return { id, text, at: position, side, box: boxes[side] }
  })
}
