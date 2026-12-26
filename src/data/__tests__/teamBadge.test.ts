import { describe, expect, it } from 'vitest'

import { badgeHue, shortName, TEAM_LOGOS } from '../teamBadge.ts'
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

describe('team logos', () => {
  const files = Object.keys(import.meta.glob('../../assets/teams/*.webp')).map((path) => path.split('/').pop()!.replace('.webp', ''))

  it('has a logo for every VCT team', async () => {
    for (const { name } of (await loadTeams()).teams.filter((t) => t.league === 'vct')) expect(TEAM_LOGOS[name], name).toBeDefined()
  })

  it('names only teams in the data, and uses every picture', async () => {
    const names = new Set((await loadTeams()).teams.map((t) => t.name))
    for (const name of Object.keys(TEAM_LOGOS)) expect(names.has(name), name).toBe(true)
    expect([...new Set(Object.values(TEAM_LOGOS))].sort()).toEqual(files.sort())
  })
})
