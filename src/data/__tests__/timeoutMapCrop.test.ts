import { describe, expect, it } from 'vitest'

import { CROP_PADDING, MIN_CROP, cropBoxFor, cropViewBox } from '../timeoutMapCrop.ts'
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

  it('leaves at least the utility-circle radius of margin around the play', () => {
    for (const script of CALLOUT_SCRIPTS) {
      const box = cropBoxFor(script)
      for (const mark of script.utilityMarks) {
        // Circles are drawn at r=46; the box must clear that plus padding.
        expect(mark.x - box.x).toBeGreaterThanOrEqual(46)
        expect(box.x + box.size - mark.x).toBeGreaterThanOrEqual(46)
        expect(mark.y - box.y).toBeGreaterThanOrEqual(46)
        expect(box.y + box.size - mark.y).toBeGreaterThanOrEqual(46)
      }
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
    expect(cropBoxFor(tight).size).toBe(MIN_CROP)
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
