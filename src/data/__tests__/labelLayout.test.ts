import { describe, expect, it } from 'vitest'

import { MAP_CALLOUTS } from '../sampleData.ts'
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
