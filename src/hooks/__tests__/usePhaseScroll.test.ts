import { expect, it } from 'vitest'

import { isReached, sectionAt } from '../usePhaseScroll.ts'

it('gives every section its turn, first to last', () => {
  const tops = [100, 400, 700, 900, 1000]
  const [height, total] = [600, 1100]
  const seen = Array.from({ length: total - height + 1 }, (_, y) => sectionAt(tops, y, height, total))
  expect([...new Set(seen)]).toEqual([0, 1, 2, 3, 4])
})

it('reaches the first section only when it is read, not while what is above it is', () => {
  const [tops, height, total] = [[1000, 1400, 1800], 600, 2600]
  const reached = (scrollTop: number) => isReached(tops, scrollTop, height, total)
  expect([0, 5, 60, 400].map(reached)).toEqual([false, false, false, false])
  // The line is at scrollTop + 600 * scrollTop / 2000, so it gets to 1000 at 769.2.
  expect([769, 770, 2000].map(reached)).toEqual([false, true, true])
  expect(isReached([], 500, height, total)).toBe(false)
})

it('stays on the first section when nothing scrolls', () => {
  expect(sectionAt([50, 90], 0, 500, 300)).toBe(0)
})
