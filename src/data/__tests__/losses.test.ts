import { beforeAll, describe, expect, it } from 'vitest'

import { loadMap, MAP_IDS } from '../allMaps.ts'
import type { Loss, LossesFile, ReasonKey } from '../losses.ts'
import { costly, dayText, helpful, loadLosses, OWN_TEAMS, proHelp, REASONS, reasons, sideOf, total, weakSite } from '../losses.ts'

let file: LossesFile
beforeAll(async () => {
  file = await loadLosses()
})

/** A made-up loss. */
const LOSS: Loss = {
  id: '1-ascent', seriesId: '1', gameId: 'g1', team: '79', league: 'vct', event: 'Sample Cup', stage: 'Final', date: '2030-01-02', map: 'ascent',
  against: { id: '500', name: 'Sample Team A' }, score: [6, 13], series: [0, 2],
  agents: ['jett', 'omen', 'sova', 'killjoy', 'kayo'], enemies: ['jett', 'omen', 'sova', 'killjoy', 'kayo'], ourWins: [], beatThem: [],
  facts: {
    round: { attack: [5, 12], defense: [1, 7] }, hold: { attack: [0, 0], defense: [0, 7] }, retake: { attack: [0, 0], defense: [0, 7] },
    firstkill: { attack: [1, 12], defense: [3, 7] }, postplant: { attack: [5, 5], defense: [0, 0] }, clutch: { attack: [0, 2], defense: [0, 0] },
  },
  streak: 5, lostAt: { postplant: 7, mid: 6 }, plants: { a: [2, 2], b: [5, 5] },
  places: { attack: [['A Main', 4, 3]], defense: [['B Main', 3, 2]] }, firstDown: ['jett', 4], rounds: [], seen: [],
  habits: { traded: [0, 0], reply: [0, 0], helped: [0, 0], skillhit: [0, 0], operator: [0, 0], plantalive: [0, 0], siteleft: [0, 0] },
}

describe('the bundled file', () => {
  it('holds only totals over many maps, and no single match', () => {
    expect(Object.keys(file).sort()).toEqual(['source', 'teams', 'usual', 'worth'])
    expect(JSON.stringify(file)).not.toMatch(/"(date|score|against|event|agents|matches|players?|time)":/)
    for (const { id } of OWN_TEAMS) expect(file.teams[id]!.maps).toBeGreaterThan(5)
  })

  it('adds up', () => {
    for (const { facts } of Object.values(file.teams)) {
      expect(total(facts, 'ahead')[1] + total(facts, 'behind')[1]).toBe(total(facts, 'firstkill')[1])
      expect(total(facts, 'postplant')[1]).toBe(total(facts, 'plant')[0])
      expect(total(facts, 'retake')[1]).toBe(total(facts, 'hold')[1] - total(facts, 'hold')[0])
    }
  })
})

it('opens every map with places inside the drawing', async () => {
  expect(MAP_IDS).toHaveLength(12)
  for (const map of await Promise.all(MAP_IDS.map(loadMap))) {
    expect(map.places.filter((p) => p.name.endsWith(' Site')).length).toBeGreaterThan(1)
    for (const { position } of map.places) {
      expect(Math.min(position.x, position.y)).toBeGreaterThanOrEqual(0)
      expect(Math.max(position.x, position.y)).toBeLessThanOrEqual(1000)
    }
  }
})

describe('reasons', () => {
  it('counts the cost against a usual team', () => {
    const usual = { attack: 0.5, defense: 0.5 }
    const small = { ...file, usual: { ...file.usual, vct: { ...file.usual.vct, clutch: usual } } }
    const [reason] = reasons(small, 'vct', { clutch: { attack: [1, 8], defense: [2, 4] } })
    expect(reason).toEqual({ key: 'clutch', count: [3, 12], usual: 6, cost: 3, side: 'attack' })
  })

  it('counts a missed plant as only part of a round', () => {
    const [reason] = reasons(file, 'vct', { plant: { attack: [0, 10], defense: [0, 0] } })
    expect(reason!.cost).toBeLessThan(reason!.usual)
  })

  it('puts the most costly first, and leaves out what is too rare', () => {
    const all = reasons(file, 'vct', LOSS.facts)
    const bad = costly(all)
    expect(bad.map((r) => r.key)).toEqual(expect.arrayContaining<ReasonKey>(['firstkill', 'hold', 'retake']))
    expect(bad.map((r) => r.key)).not.toContain('clutch')
    expect(bad.map((r) => r.cost)).toEqual(bad.map((r) => r.cost).sort((a, b) => b - a))
    expect(helpful(all).map((r) => r.key)).toEqual(['postplant'])
    expect(sideOf(file, LOSS)).toBe(bad[0]!.side)
  })

  it('names the weak site only when most plants have one', () => {
    expect(weakSite(LOSS)).toBe('b')
    expect(weakSite({ ...LOSS, plants: { b: [2, 2] } })).toBeNull()
  })

  it('offers only pro spots of the right side, kind and site', async () => {
    const map = await loadMap('ascent')
    const offered = reasons(file, 'vct', LOSS.facts).flatMap((r) => proHelp(map, LOSS, r).map((t) => ({ r, t })))
    expect(offered.length).toBeGreaterThan(2)
    for (const { r, t } of offered) {
      expect(t.side).toBe(r.side)
      expect(t.when[REASONS[r.key].help!.phase]).toBeGreaterThanOrEqual(8)
      if (r.key === 'retake') expect(t.site).toBe('b')
    }
  })
})

it('writes a day in words', () => expect(dayText('2025-08-30')).toBe('30 Aug 2025'))
