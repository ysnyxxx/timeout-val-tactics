import { describe, expect, it } from 'vitest'

import { abilitiesOf, TACTIC_MAPS } from '../tactics.ts'
import type { TeamFilter } from '../teams.ts'
import {
  ALL_TEAMS, filterTeams, isCloud9, LEAGUES, loadTeams, recentSince, sortRosters, STYLE_ROWS, traitTexts,
} from '../teams.ts'

const file = await loadTeams()

const sum = (rows: readonly { readonly played: number; readonly won: number | null }[]) => ({
  played: rows.reduce((n, r) => n + r.played, 0),
  won: rows.reduce((n, r) => n + (r.won ?? 0), 0),
})

describe('shipped team data', () => {
  it('adds up for every team', () => {
    for (const t of file.teams) {
      expect(t.won, t.name).toBeLessThanOrEqual(t.played)
      expect(sum(t.leagues), t.name).toEqual({ played: t.played, won: t.won })
      expect(sum(t.maps).played, t.name).toBeLessThanOrEqual(t.played)
      for (const m of t.maps) {
        expect(new Set(m.comp).size, `${t.name} ${m.map}`).toBe(5)
        expect(m.compWon).toBeLessThanOrEqual(m.compPlayed)
        expect(m.compPlayed).toBeLessThanOrEqual(m.played)
      }
    }
  })

  it('lists every roster of a team, most used first, and each one adds up', () => {
    for (const t of file.teams) {
      expect(sum(t.rosters), t.name).toEqual({ played: t.played, won: t.won })
      expect(t.rosters.filter((r) => r.latest), t.name).toHaveLength(1)
      expect(t.rosters[0]!.played, t.name).toBe(Math.max(...t.rosters.map((r) => r.played)))
      expect(new Set(t.rosters.map((r) => r.players.map((p) => p.name).join())).size, t.name).toBe(t.rosters.length)
      for (const r of t.rosters) {
        expect(r.players, t.name).toHaveLength(5)
        for (const rows of [r.maps, r.opponents, r.leagues]) {
          expect(sum(rows).played, t.name).toBe(r.played)
          if (r.played >= 3) expect(sum(rows).won, t.name).toBe(r.won)
        }
      }
    }
  })

  it('does not split the wins of a roster with one or two maps, which would spell out a match', () => {
    for (const r of file.teams.flatMap((t) => t.rosters).filter((x) => x.played < 3)) {
      expect([...r.maps, ...r.opponents, ...r.leagues].every((x) => x.won === null)).toBe(true)
    }
  })

  it('dates every league, and no team plays in the wrong one', () => {
    for (const run of file.leagues) {
      expect(run.from <= run.to && /^202[56]-\d\d-\d\d$/.test(run.from), run.name).toBe(true)
    }
    for (const t of file.teams) for (const l of t.leagues) expect(file.leagues[l.id]!.league, t.name).toBe(t.league)
  })

  it('carries no match, round or time record', () => {
    expect(JSON.stringify(file)).not.toMatch(/series_?id|game_?id|player_?id|occurred/i)
    expect(JSON.stringify(file.teams)).not.toMatch(/\d{4}-\d\d-\d\d/)
  })

  it('gives style numbers only with enough rounds', () => {
    for (const t of file.teams) for (const s of Object.values(t.style)) expect(s.n, t.name).toBeGreaterThanOrEqual(25)
  })
})

describe('team list', () => {
  const names = (change: Partial<TeamFilter>) => filterTeams(file.teams, { ...ALL_TEAMS, ...change })

  it('sorts by win rate, overall, on one map and in one league', () => {
    for (const { id } of LEAGUES) {
      for (const scope of [null, { map: 'haven' }, { run: file.leagues.findIndex((l) => l.league === id && l.played > 50) }]) {
        const rates = names({ league: id, scope }).map((r) => r.won / r.played)
        expect(rates.length).toBeGreaterThan(3)
        expect([...rates].sort((a, b) => b - a)).toEqual(rates)
      }
    }
  })

  it('filters by Cloud9, win rate, recent rosters, few maps and name', () => {
    expect(names({ tag: 'cloud9' }).map((r) => r.team.name).sort()).toEqual(['Cloud9', 'Cloud9 GC'])
    expect(names({ tag: 'other' }).some((r) => isCloud9(r.team))).toBe(false)
    expect(names({ minRate: 60 }).every((r) => r.won / r.played >= 0.6)).toBe(true)
    const recent = names({ league: 'gc', recentOnly: true })
    expect(recent.every((r) => r.team.to >= recentSince(file.teams, 'gc'))).toBe(true)
    expect(recent.length).toBeLessThan(names({ league: 'gc' }).length)
    expect(names({}).every((r) => r.team.played >= 10)).toBe(true)
    expect(names({ fewMaps: true })).toHaveLength(file.teams.length)
    expect(names({ search: 'leviatan' }).map((r) => r.team.name)).toContain('Leviatán Esports')
  })

  it('counts recent months across a new year', () => {
    expect(recentSince([{ ...file.teams[0]!, league: 'gc', to: '2026-01' }], 'gc')).toBe('2025-11')
  })

  it('sorts rosters by use, win rate and date', () => {
    for (const t of file.teams) {
      expect(sortRosters(t.rosters, 'used')).toEqual(t.rosters)
      expect(sortRosters(t.rosters, 'recent')[0]!.latest, t.name).toBe(true)
    }
    const rates = sortRosters(file.teams.find((t) => t.name === 'Fusion')!.rosters, 'rate').filter((r) => r.played >= 8).map((r) => r.won / r.played)
    expect([...rates].sort((a, b) => b - a)).toEqual(rates)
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
