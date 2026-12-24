import { describe, expect, it } from 'vitest'

import { badgeHue, shortName } from '../teamBadge.ts'
import { loadTeams } from '../teams.ts'

describe('team badges', () => {
  it('gives every team 1 to 4 characters', async () => {
    const { teams } = await loadTeams()
    for (const { name } of teams) {
      expect([...shortName(name)].length, name).toBeGreaterThan(0)
      expect([...shortName(name)].length, name).toBeLessThanOrEqual(4)
    }
  })

  it('never gives two VCT teams the same short name', async () => {
    const short = (await loadTeams()).teams.filter((t) => t.league === 'vct').map((t) => shortName(t.name))
    expect(new Set(short).size).toBe(short.length)
  })

  it('copes with names that have no letters', () => {
    expect(shortName(':3')).toBe(':3')
    expect(shortName('^-^')).toBe('^-^')
  })

  it('leaves out words that many teams share', () => {
    expect(shortName('Team Brave Soldiers')).toBe('BS')
    expect(shortName('Zen Esports')).toBe('ZEN')
  })

  it('keeps one colour per team', () => {
    expect(badgeHue('Paper Rex')).toBe(badgeHue('Paper Rex'))
    expect(badgeHue('Paper Rex')).toBeLessThan(360)
  })
})
