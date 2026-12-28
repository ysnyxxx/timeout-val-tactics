import { describe, expect, it } from 'vitest'

import { checkHabits, proofTotals } from '../proof.ts'
import { loadScout, SCOUT_TEAMS } from '../scout.ts'
import { sniperProfile } from '../sniper.ts'

const files = await Promise.all(SCOUT_TEAMS.map((t) => loadScout(t.id)))

describe('do habits last', () => {
  it('compares two different groups of patches', () => {
    for (const c of files.flatMap(checkHabits)) {
      expect(c.older.to < c.newer.from).toBe(true)
      expect(c.newer.rounds).toBeLessThanOrEqual(c.newer.of)
    }
  })

  /** `npx vitest run proof -u` writes the file again after new data. */
  it('ships the totals it can count', async () => {
    await expect(`${JSON.stringify(proofTotals(files))}\n`).toMatchFileSnapshot('../proof.json')
  })
})

describe('sniper on every map', () => {
  it('adds up what each map says', () => {
    for (const file of files) {
      for (const side of ['attack', 'defense'] as const) {
        const p = sniperProfile(file, 'operator', side)
        expect(p.had).toBe(p.maps.reduce((sum, m) => sum + m.had, 0))
        expect(p.held).toBe(p.players.reduce((sum, m) => sum + m.rounds, 0))
        expect(p.stay.n).toBeLessThanOrEqual(p.stay.of)
        expect(p.wonWith).toBeLessThanOrEqual(p.had)
      }
    }
  })
})
