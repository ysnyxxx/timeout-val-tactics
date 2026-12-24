/**
 * TIMEOUT - collision-free caption placement for the Timeout minimal map.
 *
 * WHY THIS EXISTS
 * Every caption used to hang directly below its own mark. On the B Site
 * retake callout that put "2 · DART" and "✕ ANCHOR" on the same baseline a few
 * units apart, and they rendered overlapped as "✕ ANCHORART" - unreadable at
 * exactly the moment a coach is reading it.
 *
 * This module places the three captions deterministically: each one tries a
 * fixed, ordered list of candidate slots and takes the first that collides
 * with nothing already placed - no mark circle, and no earlier caption. Same
 * input always gives the same layout, and `timeoutCaptions.test.ts` asserts
 * zero overlaps across every authored scenario.
 */

import type { CalloutScript, Vec2 } from '../types/tactics.ts'
import { MARK_GEOMETRY } from './timeoutMapCrop.ts'

export type CaptionKind = 'utility' | 'warning'

/** A caption after placement, in map units. */
export interface PlacedCaption {
  readonly id: string
  readonly text: string
  readonly kind: CaptionKind
  /** Text anchor point. */
  readonly x: number
  readonly y: number
  /** SVG text-anchor to use at that point. */
  readonly anchor: 'middle' | 'start' | 'end'
  /** Full drawn box, used for collision and for the crop. */
  readonly box: Box
}

export interface Box {
  readonly minX: number
  readonly minY: number
  readonly maxX: number
  readonly maxY: number
}

/** Rough drawn width of a caption, in map units. */
export function captionWidth(
  text: string,
  size: number = MARK_GEOMETRY.labelFontSize,
): number {
  // Uppercase with wide letter-spacing; 0.64em per glyph is a safe estimate.
  return text.length * size * 0.64
}

function overlaps(a: Box, b: Box, pad = 4): boolean {
  return (
    a.minX - pad < b.maxX &&
    b.minX - pad < a.maxX &&
    a.minY - pad < b.maxY &&
    b.minY - pad < a.maxY
  )
}

/** The circle or cross a caption belongs to. */
function markBox(at: Vec2, radius: number): Box {
  return {
    minX: at.x - radius,
    minY: at.y - radius,
    maxX: at.x + radius,
    maxY: at.y + radius,
  }
}

/**
 * A candidate direction to push a caption, plus how far.
 *
 * `dx`/`dy` are unit steps; `far` doubles the gap for the last-resort tier.
 */
interface Slot {
  readonly dx: -1 | 0 | 1
  readonly dy: -1 | 0 | 1
  readonly far?: boolean
}

const UP: Slot = { dx: 0, dy: -1 }
const DOWN: Slot = { dx: 0, dy: 1 }
const RIGHT: Slot = { dx: 1, dy: 0 }
const LEFT: Slot = { dx: -1, dy: 0 }
const UP_RIGHT: Slot = { dx: 1, dy: -1 }
const UP_LEFT: Slot = { dx: -1, dy: -1 }
const DOWN_RIGHT: Slot = { dx: 1, dy: 1 }
const DOWN_LEFT: Slot = { dx: -1, dy: 1 }

/**
 * Candidate order per caption kind.
 *
 * The danger mark prefers ABOVE so it never shares a baseline with the
 * numbered utility captions, which prefer BELOW - that alone resolves most
 * cases. Diagonals come next, then the far tier, so a crowded callout still
 * finds clear air instead of falling back onto someone else's label.
 */
const SLOT_ORDER: Readonly<Record<CaptionKind, readonly Slot[]>> = {
  warning: [
    UP,
    UP_RIGHT,
    UP_LEFT,
    RIGHT,
    LEFT,
    { ...UP, far: true },
    { ...UP_RIGHT, far: true },
    { ...UP_LEFT, far: true },
    DOWN,
  ],
  utility: [
    DOWN,
    DOWN_RIGHT,
    DOWN_LEFT,
    RIGHT,
    LEFT,
    UP,
    UP_RIGHT,
    UP_LEFT,
    { ...DOWN, far: true },
    { ...DOWN_RIGHT, far: true },
    { ...RIGHT, far: true },
    { ...LEFT, far: true },
  ],
}

interface Candidate {
  readonly x: number
  readonly y: number
  readonly anchor: PlacedCaption['anchor']
  readonly box: Box
}

/** Where a caption would land in a given slot. */
function candidateFor(
  at: Vec2,
  radius: number,
  text: string,
  slot: Slot,
): Candidate {
  const g = MARK_GEOMETRY
  const size = g.labelFontSize
  const width = captionWidth(text)
  const gap = slot.far === true ? g.labelGap * 2.4 : g.labelGap

  // Horizontal placement: the text starts (or ends) clear of the mark.
  const x =
    slot.dx === 0 ? at.x : at.x + slot.dx * (radius + gap)
  const anchor: PlacedCaption['anchor'] =
    slot.dx === 0 ? 'middle' : slot.dx > 0 ? 'start' : 'end'

  // Vertical placement: below sits a full cap-height under the mark, above
  // sits on the mark edge, and a pure sideways slot centres on the mark.
  const y =
    slot.dy > 0
      ? at.y + radius + gap + size * 0.8
      : slot.dy < 0
        ? at.y - radius - gap
        : at.y + size * 0.32

  const minX =
    anchor === 'middle' ? x - width / 2 : anchor === 'start' ? x : x - width
  const box: Box = {
    minX,
    maxX: minX + width,
    minY: y - size * 0.8,
    maxY: y + size * 0.25,
  }

  return { x, y, anchor, box }
}
/**
 * Place all three captions for a callout without overlaps.
 *
 * Placement order is fixed (warning, then utility 1, then utility 2) so the
 * result is deterministic. Each caption takes the first candidate slot that
 * clears every mark circle and every caption already placed; if somehow none
 * clear, it falls back to its first choice rather than disappearing - a
 * slightly tight label beats a missing one.
 */
export function layoutCaptions(script: CalloutScript): readonly PlacedCaption[] {
  const g = MARK_GEOMETRY
  const utilityR = g.utilityRadius + g.utilityStroke / 2
  const warningR = g.warningArm + g.warningStroke / 2

  // Every mark on the map is an obstacle for every caption.
  const obstacles: Box[] = [
    markBox(script.utilityMarks[0], utilityR),
    markBox(script.utilityMarks[1], utilityR),
    markBox(script.warningMark, warningR),
  ]

  const jobs: readonly {
    id: string
    text: string
    kind: CaptionKind
    at: Vec2
    radius: number
  }[] = [
    {
      id: 'warning',
      text: script.warningLabelShort,
      kind: 'warning',
      at: script.warningMark,
      radius: warningR,
    },
    {
      id: 'util-0',
      text: script.utilityLabels[0],
      kind: 'utility',
      at: script.utilityMarks[0],
      radius: utilityR,
    },
    {
      id: 'util-1',
      text: script.utilityLabels[1],
      kind: 'utility',
      at: script.utilityMarks[1],
      radius: utilityR,
    },
  ]

  const placed: PlacedCaption[] = []

  for (const job of jobs) {
    const slots = SLOT_ORDER[job.kind]
    let chosen: Candidate | null = null

    for (const slot of slots) {
      const candidate = candidateFor(job.at, job.radius, job.text, slot)
      const hitsMark = obstacles.some((o) => overlaps(candidate.box, o))
      const hitsCaption = placed.some((p) => overlaps(candidate.box, p.box))
      if (!hitsMark && !hitsCaption) {
        chosen = candidate
        break
      }
    }

    const final = chosen ?? candidateFor(job.at, job.radius, job.text, slots[0]!)
    placed.push({
      id: job.id,
      text: job.text,
      kind: job.kind,
      x: final.x,
      y: final.y,
      anchor: final.anchor,
      box: final.box,
    })
  }

  return placed
}
