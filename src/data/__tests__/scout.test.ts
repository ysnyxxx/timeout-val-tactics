import { describe, expect, it } from 'vitest'

import type { ScoutFilter, TeamScout } from '../scout.ts'
import {
  agentRounds, evidence, pctText, groupOf, gunReport, GUNS, heatCells, ideas, insights, isOwnTeam, loadScout, SCOUT_TEAMS, share, sliceOf, spotCounts,
  spotPoint, spotsAimedAt, sureShare,
} from '../scout.ts'
import { bestWindow, goalKind, skillGoals } from '../skillGoals.ts'
import { loadMap } from '../allMaps.ts'
import { placeAt } from '../mapAreas.ts'
import { TACTIC_MAPS } from '../tactics.ts'
import { reachMap } from '../../engine/reach.ts'
import { clearGoals, goalStarts } from '../../components/scout/goalEnd.ts'
import { heatGrid } from '../../components/scout/heat.ts'

const files = await Promise.all(SCOUT_TEAMS.map((t) => loadScout(t.id)))
const SIDES = ['attack', 'defense'] as const
const ALL: ScoutFilter = { side: 'defense', show: 'all', ability: null, player: null, agent: null, window: null }

const everySlice = (file: TeamScout) => Object.values(file.maps).flatMap((data) =>
  [data.all, ...data.patches.map((p) => p.data), ...data.comps.map((c) => c.data)].map((slice) => ({ data, slice })))

describe('shipped scouting data', () => {
  it('has rivals and Cloud9 itself, each with enough maps', () => {
    expect(SCOUT_TEAMS.length).toBeGreaterThan(40)
    expect(SCOUT_TEAMS.filter(isOwnTeam).map((t) => t.name).sort()).toEqual(['Cloud9', 'Cloud9 GC'])
    for (const t of SCOUT_TEAMS) for (const [, played] of t.maps) expect(played, t.name).toBeGreaterThanOrEqual(4)
  })

  it('carries no match, round or time record, and no spot seen once', () => {
    for (const file of files) {
      expect(JSON.stringify(file)).not.toMatch(/series_?id|game_?id|player_?id|occurred|\d{4}-\d\d-\d\d/i)
      for (const { slice } of everySlice(file)) {
        expect(slice.maps).toBeGreaterThanOrEqual(2)
        // Wins on two maps would give away how each one ended.
        const hidden = slice.maps < 3
        const wins = [
          slice.won, ...Object.values(slice.rounds).map((r) => r[1]), ...slice.agents.map((a) => a[4]),
          ...slice.uses.flatMap((u) => u[5].map((s) => s[2])), ...slice.guns.flatMap((g) => [g[5], ...g[10].map((s) => s[2])]),
          ...Object.values(slice.gunTeam).map((g) => g[1]), ...Object.values(slice.plants).map((p) => p[1]),
        ]
        expect(wins.every((w) => (w === null) === hidden)).toBe(true)
        for (const u of slice.uses) for (const spot of u[5]) expect(spot[1]).toBeGreaterThanOrEqual(2)
        for (const g of slice.guns) for (const spot of g[10]) expect(spot[1]).toBeGreaterThanOrEqual(2)
      }
    }
  })

  it('never counts more rounds than were played', () => {
    for (const file of files) {
      for (const { data, slice } of everySlice(file)) {
        for (const [side, player, agent, , used, spots] of slice.uses) {
          const played = agentRounds(slice, side, player, agent)
          expect(used).toBeLessThanOrEqual(played)
          for (const [, rounds, won, ...windows] of spots as readonly number[][]) {
            expect(rounds).toBeLessThanOrEqual(used)
            expect(won ?? 0).toBeLessThanOrEqual(rounds!)
            expect(Math.max(...windows)).toBeLessThanOrEqual(rounds!)
          }
        }
        for (const side of SIDES) {
          for (const { id } of GUNS) {
            const r = gunReport(data, slice, id, { ...ALL, side })
            expect(r.had).toBeLessThanOrEqual(r.rounds)
            expect(r.hadWhenPaying).toBeLessThanOrEqual(r.couldPay)
            expect(r.newHolder).toBeLessThanOrEqual(r.carried)
            for (const h of r.holders) {
              expect(h.bought + h.kept).toBe(h.rounds)
              for (const w of h.windows) {
                expect(w.rounds).toBeLessThanOrEqual(w.of)
                expect(w.forward).toBeLessThanOrEqual(w.of)
              }
            }
          }
        }
      }
    }
  })
})

it('lists the rosters of a team with the most used one first', () => {
  for (const file of files) {
    for (const { all, comps, once } of Object.values(file.maps)) {
      expect(comps.map((c) => c.data.maps)).toEqual(comps.map((c) => c.data.maps).sort((a, b) => b - a))
      for (const c of comps) expect(new Set(c.agents).size).toBe(5)
      // Every map the team played belongs to one roster in the list.
      expect(comps.reduce((n, c) => n + c.data.maps, 0) + once.length).toBe(all.maps)
      expect(new Set([...comps.map((c) => c.agents), ...once].map(String)).size).toBe(comps.length + once.length)
    }
  }
})

it('shows a roster used once by its agents on all maps, and never the wins', () => {
  for (const file of files) {
    for (const data of Object.values(file.maps)) {
      data.once.forEach((agents, i) => {
        const slice = sliceOf(data, `once-${i}`)
        expect(slice.won).toBeNull()
        expect(slice.agents.length).toBeGreaterThan(0)
        expect([...slice.agents.map((a) => a[2]), ...slice.uses.map((u) => u[2]), ...slice.guns.map((g) => g[3])].every((a) => agents.includes(a))).toBe(true)
        expect([...slice.agents.map((a) => a[4]), ...slice.guns.map((g) => g[5]), ...slice.uses.flatMap((u) => u[5].map((s) => s[2]))].every((w) => w === null)).toBe(true)
      })
    }
  }
})

describe('filters', () => {
  const leviatan = files[SCOUT_TEAMS.findIndex((t) => t.name === 'Leviatán Esports')]!.maps.haven!

  it('narrow the list and the heat by type, skill, player and time', () => {
    const all = spotCounts(leviatan, leviatan.all, ALL)
    const traps = spotCounts(leviatan, leviatan.all, { ...ALL, show: 'trap' })
    expect(traps.length).toBeGreaterThan(0)
    expect(traps.length).toBeLessThan(all.length)
    expect(traps.every((s) => groupOf(s.ability!) === 'trap')).toBe(true)
    const [first] = traps
    const one = spotCounts(leviatan, leviatan.all, { ...ALL, show: 'trap', ability: first!.ability, player: first!.player })
    expect(one.every((s) => s.ability === first!.ability && s.player === first!.player)).toBe(true)
    const early = { ...ALL, show: 'trap', window: 0 } as const
    const total = (f: ScoutFilter) => heatCells(leviatan.all, f).reduce((sum, c) => sum + c.rounds, 0)
    expect(total(early)).toBeGreaterThan(0)
    expect(total(early)).toBeLessThan(total({ ...early, window: null }))
  })

  it('ranks a sure habit above a lucky one', () => {
    expect(sureShare(60, 70)).toBeGreaterThan(sureShare(3, 3))
    expect(sureShare(0, 0)).toBe(0)
    expect(evidence(19)).toBe('few')
    expect([evidence(7), evidence(2), pctText(2, 2), pctText(2, 4)]).toEqual(['low', 'none', '--', '50%'])
    expect(evidence(40)).toBe('good')
  })

  it('draws the hottest point where the most rounds are', async () => {
    const map = await TACTIC_MAPS.find((m) => m.id === 'haven')!.load!()
    const grid = heatGrid([{ pos: [3000, -6000], rounds: 9 }, { pos: [6000, -9000], rounds: 2 }], map.geometry, 100)
    expect(Math.max(...grid)).toBe(1)
    expect(heatGrid([], map.geometry, 10).every((v) => v === 0)).toBe(true)
  })
})

describe('insights and ideas', () => {
  it('give every team at least one habit with numbers, and one thing to do', async () => {
    for (const [i, team] of SCOUT_TEAMS.entries()) {
      for (const [id] of team.maps) {
        const map = await TACTIC_MAPS.find((m) => m.id === id)!.load!()
        const data = files[i]!.maps[id]!
        for (const side of SIDES) {
          const found = insights(data, data.all, { ...ALL, side })
          expect(found.length, `${team.name} ${id} ${side}`).toBeGreaterThan(0)
          for (const insight of found) {
            expect(insight.proof).toMatch(/\d/)
            expect(insight.basis).toBeGreaterThan(0)
            expect(insight.text + insight.proof + insight.short + insight.count).not.toMatch(/undefined|NaN|null/)
            // The short line must fit the list, and keep the numbers of the long one.
            expect(insight.short.length, insight.short).toBeLessThanOrEqual(60)
            for (const pct of insight.short.match(/\d+%/g) ?? []) expect(insight.text).toContain(pct)
            if (insight.spot !== null) {
              expect(share(insight.spot)).toBeLessThanOrEqual(1)
              const at = spotPoint(map, data.all, side, insight.spot)
              expect(Number.isFinite(at.x + at.y)).toBe(true)
            }
            for (const idea of ideas({ data, slice: data.all, map, side, insight, own: isOwnTeam(team) })) {
              expect(idea.text + idea.proof).not.toMatch(/undefined|NaN|null/)
              if (idea.tactic !== null) expect(idea.tactic.side).not.toBe(side)
            }
          }
        }
      }
    }
  })

  it('only offers pro spots that aim over the target', async () => {
    const map = await TACTIC_MAPS.find((m) => m.id === 'haven')!.load!()
    const garage = map.places.find((p) => p.name === 'C Garage')!.position
    const found = spotsAimedAt(map, 'attack', garage, ['recon', 'damage'])
    expect(found.length).toBeGreaterThan(0)
    expect(found.every((t) => t.aim !== null && t.side === 'attack')).toBe(true)
  })
})

describe('where a skill goes', () => {
  it('ships an estimate only from 2 or more rounds, and none where the aim says nothing', () => {
    for (const file of files) {
      for (const { data, slice } of everySlice(file)) {
        for (const u of slice.uses) {
          if (goalKind(u[3]) === 'screen' || goalKind(u[3]) === 'near') expect(u[7], u[3]).toEqual([])
          for (const end of u[7]) {
            expect(data.places[end[0]!]).toBeDefined()
            expect(end[5]).toBeGreaterThanOrEqual(2)
            expect(end[5]).toBeLessThanOrEqual(u[4])
            expect(end.every((v) => Number.isInteger(v))).toBe(true)
          }
        }
      }
    }
  })

  it('sorts skills by what the aim tells about them', () => {
    expect(['dark-cover', 'poison-cloud', 'snake-bite'].map(goalKind)).toEqual(['spot', 'spot', 'spot'])
    expect(['paranoia', 'undercut', 'flashpoint'].map(goalKind)).toEqual(['path', 'path', 'path'])
    expect(['recon-bolt', 'cyber-cage', 'fault-line'].map(goalKind)).toEqual(['way', 'way', 'way'])
    expect(['ruse', 'sky-smoke', 'nebula-dissipate'].map(goalKind)).toEqual(['screen', 'screen', 'screen'])
    expect(['trapwire', 'turret'].map(goalKind)).toEqual(['near', 'near'])
  })

  it('puts Omen smokes of Leviatán on the entrances of Haven, on the floor of the map', async () => {
    const map = await loadMap('haven')
    const data = files.find((f) => f.id === '1611')!.maps.haven!
    const f: ScoutFilter = { ...ALL, show: 'smoke', ability: 'dark-cover' }
    const goals = skillGoals(map.geometry, data, data.all, f)
    expect(goals.length).toBeGreaterThan(3)
    for (const g of goals) {
      expect(g.rounds).toBeLessThanOrEqual(g.of)
      expect(g.rounds).toBeGreaterThanOrEqual(3)
    }
    const spots = new Set(spotCounts(data, data.all, f).map((s) => s.key))
    expect(goals.every((g) => spots.has(g.spotKey))).toBe(true)
    // A skill with only a direction has no line.
    expect(skillGoals(map.geometry, data, data.all, { ...ALL, ability: 'cyber-cage' })).toEqual([])
    const ends = new Set(goals.slice(0, 3).map((g) => placeAt(map.areas, map.geometry, g.to)))
    expect([...ends].every((p) => ['A Garden', 'A Lobby', 'A Long', 'A Sewer', 'A Site', 'Mid Courtyard', 'C Long', 'C Cubby', 'C Site'].includes(p))).toBe(true)
    // The drawn lines never cross, and each agent is drawn where a line starts.
    const reach = reachMap(map.geometry)
    const drawn = clearGoals(goals, reach)
    expect(drawn[0]).toBe(goals[0])
    expect(drawn.length).toBeLessThan(goals.length)
    expect(clearGoals(drawn, reach)).toEqual(drawn)
    expect(goalStarts(drawn, reach.metre).flatMap((s) => s.goals)).toHaveLength(drawn.length)
    // Nothing is used often before the round, so the app offers the start of it.
    expect(bestWindow((window) => skillGoals(map.geometry, data, data.all, { ...f, window }))).toBe(1)
  })
})

describe('what stands out', () => {
  it('follows the picked kind of skill, and the picked skill', () => {
    const data = files.find((f) => f.id === '1611')!.maps.haven!
    const smokes = insights(data, data.all, { ...ALL, show: 'smoke' })
    expect(smokes.every((i) => groupOf(i.spot!.ability!) === 'smoke')).toBe(true)
    const wires = insights(data, data.all, { ...ALL, show: 'trap', ability: 'trapwire' })
    expect(wires.length).toBeGreaterThan(0)
    expect(wires.every((i) => i.spot!.ability === 'trapwire')).toBe(true)
    expect(insights(data, data.all, { ...ALL, show: 'operator' }).every((i) => i.id === 'gun-operator')).toBe(true)
  })
})
