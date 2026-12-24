import { describe, expect, it } from 'vitest'

import { ANGLE_OPEN_FONT, ANGLE_OPEN_OFFSET, MAP_CALLOUTS, SAMPLE_OPERATORS } from '../sampleData.ts'
import { TACTIC_MAPS } from '../tactics.ts'
import { layoutTags, pinBox, siteLetter, type LabelPlace, type Rect } from '../../components/map/labelLayout.ts'

const share = (a: Rect, b: Rect) => {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
  return w > 0 && h > 0 ? (w * h) / Math.min(a.w * a.h, b.w * b.h) : 0
}

function clashes(places: readonly LabelPlace[]): readonly string[] {
  const boxes = [
    ...layoutTags(places, 11).map((t) => ({ name: t.text, box: t.box })),
    ...places.filter((p) => siteLetter(p.name) !== null).map((p) => ({ name: p.name, box: pinBox(p.position) })),
  ]
  return boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => share(a.box, b.box) > 0.1).map((b) => `${a.name} / ${b.name}`))
}

describe('place names', () => {
  it('finds site letters', () => {
    expect(siteLetter('C Site')).toBe('C')
    expect(siteLetter('C Site Back')).toBeNull()
  })

  it('do not cover each other on the sandbox map', () => {
    expect(clashes(MAP_CALLOUTS)).toEqual([])
  })

  it('do not cover each other on any tactics map', async () => {
    for (const option of TACTIC_MAPS) {
      if (option.load === null) continue
      const map = await option.load()
      expect(clashes(map.places), option.name).toEqual([])
      for (const { text, box } of layoutTags(map.places, 11)) {
        expect(box.x >= 0 && box.x + box.w <= 1000, `${option.name}: ${text}`).toBe(true)
      }
    }
  })
})

describe('ANGLE OPEN badge', () => {
  it('clears the Operator ring, every place name and every site pin', () => {
    expect(ANGLE_OPEN_OFFSET - ANGLE_OPEN_FONT * 0.72).toBeGreaterThan(15)
    const raised = SAMPLE_OPERATORS.filter((op) => op.plane === 'elevated')
    expect(raised.length).toBeGreaterThan(0)
    const taken = [
      ...layoutTags(MAP_CALLOUTS, 11).map((t) => t.box),
      ...MAP_CALLOUTS.filter((p) => siteLetter(p.name) !== null).map((p) => pinBox(p.position)),
    ]
    const w = 'ANGLE OPEN'.length * ANGLE_OPEN_FONT * 0.72
    for (const { position } of raised) {
      const badge = { x: position.x - w / 2, y: position.y - ANGLE_OPEN_OFFSET - ANGLE_OPEN_FONT * 0.72, w, h: ANGLE_OPEN_FONT }
      for (const box of taken) {
        const apart = badge.x + w < box.x || box.x + box.w < badge.x || badge.y + badge.h < box.y || box.y + box.h < badge.y
        expect(apart).toBe(true)
      }
    }
  })
})
