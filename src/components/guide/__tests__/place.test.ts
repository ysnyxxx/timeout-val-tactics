import { describe, expect, it } from 'vitest'

import { boxOnScreen, placeCard } from '../place.ts'

const CARD = { w: 330, h: 180 }
const DESK = { w: 1440, h: 900 }
const PHONE = { w: 390, h: 844 }

describe('placeCard', () => {
  it('is in the middle without a part', () => {
    expect(placeCard(null, CARD, DESK)).toEqual({ x: 555, y: 360 })
  })
  it('goes to the right of the left panel, and to the left of the right panel', () => {
    expect(placeCard({ x: 10, y: 60, w: 236, h: 400 }, CARD, DESK)).toEqual({ x: 262, y: 60 })
    expect(placeCard({ x: 1090, y: 60, w: 340, h: 830 }, CARD, DESK)).toEqual({ x: 744, y: 60 })
  })
  it('goes below a wide part', () => {
    expect(placeCard({ x: 260, y: 60, w: 820, h: 90 }, CARD, DESK)).toEqual({ x: 260, y: 166 })
  })
  it('stays on the screen, whatever it points at', () => {
    for (const screen of [DESK, PHONE]) {
      for (const box of [{ x: screen.w - 40, y: 4, w: 36, h: 36 }, { x: 4, y: 4, w: screen.w - 8, h: screen.h - 8 }, { x: 4, y: screen.h - 60, w: 200, h: 56 }]) {
        const { x, y } = placeCard(box, CARD, screen)
        expect(x).toBeGreaterThanOrEqual(12)
        expect(y).toBeGreaterThanOrEqual(12)
        expect(x + CARD.w).toBeLessThanOrEqual(screen.w - 12)
        expect(y + CARD.h).toBeLessThanOrEqual(screen.h - 12)
      }
    }
  })
})

describe('boxOnScreen', () => {
  it('cuts off what is outside the screen', () => {
    expect(boxOnScreen({ left: 100, top: 700, right: 300, bottom: 2000 }, DESK)).toEqual({ x: 94, y: 694, w: 212, h: 202 })
  })
})
