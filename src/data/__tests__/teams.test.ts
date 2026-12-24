import { describe, expect, it } from 'vitest'

import { abilitiesOf, TACTIC_MAPS } from '../tactics.ts'
import { LEAGUES, loadTeams, rankTeams, STYLE_ROWS, traitTexts } from '../teams.ts'

const file = await loadTeams()

describe('shipped team data', () => {
  it('adds up for every team', () => {
    for (const t of file.teams) {
      expect(t.won, t.name).toBeLessThanOrEqual(t.played)
      expect(t.played, t.name).toBeGreaterThanOrEqual(t.league === 'vct' ? 10 : 20)
      expect(t.roster, t.name).toHaveLength(5)
      expect(t.maps.reduce((sum, m) => sum + m.played, 0), t.name).toBeLessThanOrEqual(t.played)
      for (const m of t.maps) {
        expect(new Set(m.comp).size, `${t.name} ${m.map}`).toBe(5)
        expect(m.compWon).toBeLessThanOrEqual(m.compPlayed)
        expect(m.compPlayed).toBeLessThanOrEqual(m.played)
      }
    }
  })

  it('carries no match, round or time record', () => {
    expect(JSON.stringify(file)).not.toMatch(/series_?id|game_?id|player_?id|occurred|\d{4}-\d\d-\d\d/i)
  })

  it('gives style numbers only with enough rounds', () => {
    for (const t of file.teams) for (const s of Object.values(t.style)) expect(s.n, t.name).toBeGreaterThanOrEqual(25)
  })
})

describe('team list', () => {
  it('sorts by win rate, overall and on one map', () => {
    for (const { id } of LEAGUES) {
      for (const map of [null, 'haven']) {
        const rates = rankTeams(file.teams, id, map).map((r) => r.won / r.played)
        expect(rates.length).toBeGreaterThan(3)
        expect([...rates].sort((a, b) => b - a)).toEqual(rates)
      }
    }
  })

  it('has words for every trait and says the pace once', () => {
    const known = new Set<string>(STYLE_ROWS.map((r) => r.id))
    for (const t of file.teams) {
      for (const trait of t.traits) expect(known.has(trait.id)).toBe(true)
      expect(traitTexts(t).filter((x) => x.kind === 'pace').length, t.name).toBeLessThanOrEqual(1)
    }
  })

  it('opens line-ups whose agents have skills on that map', async () => {
    for (const option of TACTIC_MAPS) {
      if (option.load === null) continue
      const map = await option.load()
      const agents = new Set(file.teams.flatMap((t) => t.maps.filter((m) => m.map === option.id).flatMap((m) => m.comp)))
      const missing = [...agents].filter((a) => abilitiesOf(map, a).length === 0)
      expect(missing.length, `${option.name}: ${missing.join()}`).toBeLessThan(agents.size / 2)
    }
  })
})
