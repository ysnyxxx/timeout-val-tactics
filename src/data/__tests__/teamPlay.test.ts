import { expect, it } from 'vitest'

import { AGENT_SKILLS } from '../agentSkills.ts'
import { enemySpots, rosterPins } from '../proPlay.ts'
import { loadScout, SCOUT_TEAMS } from '../scout.ts'
import { loadTeamPlay } from '../teamPlay.ts'
import { TACTIC_MAPS } from '../tactics.ts'

const maps = await Promise.all(TACTIC_MAPS.flatMap((m) => (m.load === null ? [] : [m.load()])))

it.each(maps.map((m) => [m.name, m] as const))('%s has places for every scouted team and roster', async (_, map) => {
  const play = await loadTeamPlay(map.id)
  const teams = SCOUT_TEAMS.filter((t) => t.maps.some(([id]) => id === map.id))
  expect(Object.keys(play).sort()).toEqual(teams.map((t) => t.id).sort())
  const names = new Set(map.places.map((p) => p.name))
  for (const team of teams) {
    const { comps, once } = (await loadScout(team.id)).maps[map.id]!
    // The app looks a roster up by its agents, so both files must agree.
    expect(Object.keys(play[team.id]!).sort()).toEqual(['all', ...comps.map((c) => c.agents.join())].sort())
    for (const [roster, positions] of Object.entries(play[team.id]!)) {
      const least = roster === 'all' ? 8 : 3
      expect(enemySpots({ positions }, 'attack', 'setup').length).toBeGreaterThan(0)
      for (const phase of Object.values(positions).flatMap((side) => Object.values(side))) {
        expect(phase.rounds).toBeGreaterThanOrEqual(least)
        for (const { n, places } of Object.values(phase.agents)) {
          expect(n).toBeGreaterThanOrEqual(least)
          expect(places.length).toBeLessThanOrEqual(4)
          expect(places.every(([name]) => names.has(name))).toBe(true)
          expect(places.map(([, pct]) => pct)).toEqual(places.map(([, pct]) => pct).sort((a, b) => b - a))
        }
        for (const spot of phase.places) {
          expect(names.has(spot.place)).toBe(true)
          expect(spot.pct).toBeLessThanOrEqual(100)
          expect(spot.agents.every((a) => a.agent in AGENT_SKILLS && a.pct <= 100)).toBe(true)
        }
      }
    }
    // Where an agent stood in one match is match data, so an agent used on one map has no place of its own.
    const usedOnce = (agent: string) => !comps.some((c) => c.agents.includes(agent)) && once.filter((five) => five.includes(agent)).length < 2
    for (const phase of Object.values(play[team.id]!['all']!).flatMap((side) => Object.values(side))) {
      expect(Object.entries(phase.agents).filter(([agent, { pos }]) => pos !== undefined && usedOnce(agent)), team.name).toEqual([])
    }
    // The point of picking a roster: the same five agents, from the buy to the middle of the round.
    for (const { agents } of comps) {
      for (const side of ['attack', 'defense'] as const) {
        for (const phase of ['setup', 'start', 'mid'] as const) {
          const pins = rosterPins(play[team.id]![agents.join()]!, agents, side, phase)
          expect(pins.map((p) => p.agent), `${team.name} ${side} ${phase}`).toEqual(agents)
          expect(pins.every((p) => names.has(p.place) && p.pct > 0)).toBe(true)
        }
      }
    }
  }
})
