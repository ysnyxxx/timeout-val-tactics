import { expect, it } from 'vitest'

import { sectionAt } from '../usePhaseScroll.ts'

it('gives every section its turn, first to last', () => {
  const tops = [100, 400, 700, 900, 1000]
  const [height, total] = [600, 1100]
  const seen = Array.from({ length: total - height + 1 }, (_, y) => sectionAt(tops, y, height, total))
  expect([...new Set(seen)]).toEqual([0, 1, 2, 3, 4])
})

it('stays on the first section when nothing scrolls', () => {
  expect(sectionAt([50, 90], 0, 500, 300)).toBe(0)
})
