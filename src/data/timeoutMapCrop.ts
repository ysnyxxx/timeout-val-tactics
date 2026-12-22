/**
 * Crop the Timeout minimal map to the active play.
 *
 * Pure module so it can be unit tested without rendering the HUD.
 *
 * SINGLE SOURCE OF TRUTH
 * `MARK_GEOMETRY` below is imported by BOTH this cropper and the Timeout map
 * renderer. That is deliberate: the previous version hard-coded a radius of 12
 * for the arrow endpoints, which ignored the ~34-unit arrowhead overhang and
 * every text label, so the arrow could be clipped at the canvas edge. If the
 * renderer changes a size, the crop follows automatically.
 */

import type { CalloutScript, Vec2 } from '../types/tactics.ts'

/**
 * Drawn sizes of everything on the Timeout minimal map, in map units.
 *
 * The renderer MUST use these rather than its own literals.
 */
export const MARK_GEOMETRY = {
  /** Stroke width of the bold route arrow. */
  arrowStroke: 11,
  /**
   * How far the arrowhead reaches past the line's end point, and its
   * perpendicular half-height. The marker is sized in stroke-width units, so
   * it is far larger than the line's own half-stroke.
   */
  arrowHead: 34,
  /** Radius of each numbered utility circle. */
  utilityRadius: 46,
  /** Stroke width of those circles. */
  utilityStroke: 5,
  /** Half-extent of the warning X cross arms. */
  warningArm: 26,
  /** Stroke width of the warning X. */
  warningStroke: 11,
  /** Font size of the marker captions ("1 · DART"). */
  labelFontSize: 27,
  /** Gap between a marker's edge and the top of its caption. */
  labelGap: 15,
  /**
   * Generous half-width for a caption. Sized for the longest string we author
   * ("✕ HEAVEN OP") so a label can never push outside the crop.
   */
  labelHalfWidth: 105,
} as const

/** Smallest square crop we allow, so a tight play never zooms absurdly. */
export const MIN_CROP = 420

/** Breathing room around the whole play, in map units. */
export const CROP_PADDING = 70

export interface CropBox {
  readonly x: number
  readonly y: number
  readonly size: number
}

/** An axis-aligned extent around a point; asymmetric because labels hang low. */
interface Extent {
  readonly x: number
  readonly y: number
  readonly left: number
  readonly right: number
  readonly top: number
  readonly bottom: number
}

function symmetric(point: Vec2, radius: number): Extent {
  return { x: point.x, y: point.y, left: radius, right: radius, top: radius, bottom: radius }
}

/** A marker plus the caption drawn beneath it. */
function labelled(point: Vec2, radius: number): Extent {
  const g = MARK_GEOMETRY
  return {
    x: point.x,
    y: point.y,
    left: Math.max(radius, g.labelHalfWidth),
    right: Math.max(radius, g.labelHalfWidth),
    top: radius,
    // circle edge -> gap -> full cap height of the caption
    bottom: radius + g.labelGap + g.labelFontSize,
  }
}

/**
 * Every drawn element of a callout, with its true on-screen extent.
 *
 * Exported so a test can assert the crop contains all of them.
 */
export function markExtentsFor(script: CalloutScript): readonly Extent[] {
  const g = MARK_GEOMETRY
  const utilityOuter = g.utilityRadius + g.utilityStroke / 2
  const warningOuter = g.warningArm + g.warningStroke / 2

  return [
    // Arrow tail: just the stroke cap.
    symmetric(script.routeArrow[0], g.arrowStroke),
    // Arrow head: overhangs the end point in every direction.
    symmetric(script.routeArrow[1], g.arrowHead),
    // Numbered utility circles, each with a caption underneath.
    labelled(script.utilityMarks[0], utilityOuter),
    labelled(script.utilityMarks[1], utilityOuter),
    // Warning X, also captioned.
    labelled(script.warningMark, warningOuter),
  ]
}

/**
 * Fit a square box around the ENTIRE play: arrow tail, arrow head, both
 * numbered circles, the warning X, and every caption, plus padding.
 *
 * The full 1000x1000 schematic leaves the route in one corner at demo size.
 * Framing just the play makes the call roughly twice as large on screen, which
 * is what a coach - and a judge watching a compressed video - needs.
 *
 * Everything inside the SVG scales together, so stroke weights and label sizes
 * keep their relative proportions; only the framing changes.
 */
export function cropBoxFor(script: CalloutScript): CropBox {
  let minX = Number.POSITIVE_INFINITY
  let minY = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY

  for (const extent of markExtentsFor(script)) {
    minX = Math.min(minX, extent.x - extent.left)
    minY = Math.min(minY, extent.y - extent.top)
    maxX = Math.max(maxX, extent.x + extent.right)
    maxY = Math.max(maxY, extent.y + extent.bottom)
  }

  minX -= CROP_PADDING
  minY -= CROP_PADDING
  maxX += CROP_PADDING
  maxY += CROP_PADDING

  // Square the box so the fit is predictable and the play stays centred.
  const size = Math.max(maxX - minX, maxY - minY, MIN_CROP)
  const cx = (minX + maxX) / 2
  const cy = (minY + maxY) / 2

  return { x: cx - size / 2, y: cy - size / 2, size }
}

/** The same box, serialized for an SVG `viewBox` attribute. */
export function cropViewBox(script: CalloutScript): string {
  const box = cropBoxFor(script)
  return `${box.x.toFixed(1)} ${box.y.toFixed(1)} ${box.size.toFixed(1)} ${box.size.toFixed(1)}`
}
