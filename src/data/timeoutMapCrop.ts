/**
 * Crop the Timeout minimal map to the active play.
 *
 * Pure module so it can be unit tested without rendering the HUD.
 */

import type { CalloutScript } from '../types/tactics.ts'

/** Smallest square crop we allow, so a tight play never zooms absurdly. */
export const MIN_CROP = 420

/** Breathing room around the play, in map units. */
export const CROP_PADDING = 75

export interface CropBox {
  readonly x: number
  readonly y: number
  readonly size: number
}

/**
 * Fit a square box around the route arrow, the two numbered utility circles
 * and the warning X.
 *
 * The full 1000x1000 schematic leaves the route in one corner at demo size.
 * Framing just the play makes the actual call roughly three times larger on
 * screen, which is what a coach - and a judge watching a compressed video -
 * needs in order to read it.
 *
 * Everything inside the SVG scales together, so stroke weights and label sizes
 * keep their relative proportions; only the framing changes.
 */
export function cropBoxFor(script: CalloutScript): CropBox {
  // Each point carries the radius of the mark actually drawn at it.
  const marks: readonly { readonly x: number; readonly y: number; readonly r: number }[] = [
    { x: script.routeArrow[0].x, y: script.routeArrow[0].y, r: 12 },
    { x: script.routeArrow[1].x, y: script.routeArrow[1].y, r: 12 },
    { x: script.utilityMarks[0].x, y: script.utilityMarks[0].y, r: 50 },
    { x: script.utilityMarks[1].x, y: script.utilityMarks[1].y, r: 50 },
    { x: script.warningMark.x, y: script.warningMark.y, r: 34 },
  ]

  let minX = Number.POSITIVE_INFINITY
  let minY = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY

  for (const mark of marks) {
    minX = Math.min(minX, mark.x - mark.r)
    minY = Math.min(minY, mark.y - mark.r)
    maxX = Math.max(maxX, mark.x + mark.r)
    maxY = Math.max(maxY, mark.y + mark.r)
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
