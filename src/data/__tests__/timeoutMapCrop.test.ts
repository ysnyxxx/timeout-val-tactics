import { describe, expect, it } from 'vitest'

import { layoutCaptions } from '../timeoutCaptions.ts'
import {
  CROP_PADDING,
  MARK_GEOMETRY,
  MIN_CROP,
  cropBoxFor,
  cropViewBox,
  markExtentsFor,
} from '../timeoutMapCrop.ts'
import { CALLOUT_SCRIPTS, MAP_SIZE } from '../sampleData.ts'
import type { CalloutScript } from '../../types/tactics.ts'

describe('cropBoxFor', () => {
  it('produces a square box for every authored callout', () => {
    for (const script of CALLOUT_SCRIPTS) {
      const box = cropBoxFor(script)
      expect(Number.isFinite(box.x)).toBe(true)
      expect(Number.isFinite(box.y)).toBe(true)
      expect(box.size).toBeGreaterThanOrEqual(MIN_CROP)
    }
  })

  it('zooms in: every crop is meaningfully smaller than the full map', () => {
    for (const script of CALLOUT_SCRIPTS) {
      const box = cropBoxFor(script)
      // A crop that is not smaller than the map would defeat the point.
      expect(box.size).toBeLessThan(MAP_SIZE)
    }
  })

  it('contains every drawn mark, with padding to spare', () => {
    for (const script of CALLOUT_SCRIPTS) {
      const box = cropBoxFor(script)
      const points = [
        ...script.routeArrow,
        ...script.utilityMarks,
        script.warningMark,
      ]
      for (const point of points) {
        expect(point.x).toBeGreaterThanOrEqual(box.x)
        expect(point.y).toBeGreaterThanOrEqual(box.y)
        expect(point.x).toBeLessThanOrEqual(box.x + box.size)
        expect(point.y).toBeLessThanOrEqual(box.y + box.size)
      }
    }
  })

  it('contains every drawn extent, captions and arrowhead included', () => {
    for (const script of CALLOUT_SCRIPTS) {
      const box = cropBoxFor(script)
      for (const extent of markExtentsFor(script)) {
        expect(extent.x - extent.left).toBeGreaterThanOrEqual(box.x)
        expect(extent.y - extent.top).toBeGreaterThanOrEqual(box.y)
        expect(extent.x + extent.right).toBeLessThanOrEqual(box.x + box.size)
        expect(extent.y + extent.bottom).toBeLessThanOrEqual(box.y + box.size)
      }
    }
  })

  it('never clips the arrowhead, which overhangs the end point', () => {
    for (const script of CALLOUT_SCRIPTS) {
      const box = cropBoxFor(script)
      const tip = script.routeArrow[1]
      const head = MARK_GEOMETRY.arrowHead
      // The head reaches `arrowHead` units past the tip in every direction.
      expect(tip.x - head).toBeGreaterThanOrEqual(box.x)
      expect(tip.y - head).toBeGreaterThanOrEqual(box.y)
      expect(tip.x + head).toBeLessThanOrEqual(box.x + box.size)
      expect(tip.y + head).toBeLessThanOrEqual(box.y + box.size)
    }
  })

  it('never clips a caption, wherever the placer put it', () => {
    for (const script of CALLOUT_SCRIPTS) {
      const box = cropBoxFor(script)
      for (const caption of layoutCaptions(script)) {
        expect(caption.box.minX, `${script.id}/${caption.id}`).toBeGreaterThanOrEqual(box.x)
        expect(caption.box.minY, `${script.id}/${caption.id}`).toBeGreaterThanOrEqual(box.y)
        expect(caption.box.maxX, `${script.id}/${caption.id}`).toBeLessThanOrEqual(box.x + box.size)
        expect(caption.box.maxY, `${script.id}/${caption.id}`).toBeLessThanOrEqual(box.y + box.size)
      }
    }
  })
  it('keeps at least CROP_PADDING of clear space on every side', () => {
    for (const script of CALLOUT_SCRIPTS) {
      const box = cropBoxFor(script)
      const extents = markExtentsFor(script)
      const left = Math.min(...extents.map((e) => e.x - e.left))
      const right = Math.max(...extents.map((e) => e.x + e.right))
      const top = Math.min(...extents.map((e) => e.y - e.top))
      const bottom = Math.max(...extents.map((e) => e.y + e.bottom))
      // Squaring only ever adds margin, so every side clears the padding.
      expect(left - box.x).toBeGreaterThanOrEqual(CROP_PADDING - 0.001)
      expect(box.x + box.size - right).toBeGreaterThanOrEqual(CROP_PADDING - 0.001)
      expect(top - box.y).toBeGreaterThanOrEqual(CROP_PADDING - 0.001)
      expect(box.y + box.size - bottom).toBeGreaterThanOrEqual(CROP_PADDING - 0.001)
    }
  })

  it('keeps the three captioned marks from covering each other', () => {
    // Widest authored caption, measured on screen. labelHalfWidth is padded.
    const halfWidth = 68
    for (const script of CALLOUT_SCRIPTS) {
      const marks = markExtentsFor(script).slice(2)
      marks.forEach((a, i) =>
        marks.slice(i + 1).forEach((b) => {
          const apart =
            Math.abs(a.x - b.x) >= halfWidth * 2 ||
            a.y + a.bottom <= b.y - b.top ||
            b.y + b.bottom <= a.y - a.top
          expect(apart, `${script.id}: marks at ${a.x},${a.y} and ${b.x},${b.y}`).toBe(true)
        }),
      )
    }
  })

  it('clamps a very tight play to the minimum crop instead of over-zooming', () => {
    const tight: CalloutScript = {
      ...CALLOUT_SCRIPTS[0]!,
      routeArrow: [
        { x: 500, y: 500 },
        { x: 505, y: 505 },
      ],
      utilityMarks: [
        { x: 500, y: 500 },
        { x: 502, y: 502 },
      ],
      warningMark: { x: 501, y: 501 },
    }
    const size = cropBoxFor(tight).size
    // Captions fan out to avoid each other, so the box is at least the
    // floor - but it must still be a close crop, not the whole map.
    expect(size).toBeGreaterThanOrEqual(MIN_CROP)
    expect(size).toBeLessThan(700)
  })

  it('keeps the play centred in the box', () => {
    const script = CALLOUT_SCRIPTS[0]!
    const box = cropBoxFor(script)
    const xs = [...script.routeArrow, ...script.utilityMarks, script.warningMark]
    const minX = Math.min(...xs.map((p) => p.x))
    const maxX = Math.max(...xs.map((p) => p.x))
    const playCentre = (minX + maxX) / 2
    const boxCentre = box.x + box.size / 2
    // Centres agree within the padding budget.
    expect(Math.abs(playCentre - boxCentre)).toBeLessThanOrEqual(CROP_PADDING)
  })
})

describe('cropViewBox', () => {
  it('serializes to four finite numbers', () => {
    const parts = cropViewBox(CALLOUT_SCRIPTS[0]!).split(' ')
    expect(parts).toHaveLength(4)
    for (const part of parts) expect(Number.isFinite(Number(part))).toBe(true)
  })

  it('is deterministic', () => {
    const script = CALLOUT_SCRIPTS[3]!
    expect(cropViewBox(script)).toBe(cropViewBox(script))
  })
})
