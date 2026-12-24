import { expect, it } from 'vitest'

import { AGENT_SKILLS } from '../agentSkills.ts'
import { enemySpots } from '../proPlay.ts'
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
    const { comps } = (await loadScout(team.id)).maps[map.id]!
    // The app looks a roster up by its agents, so both files must agree.
    expect(Object.keys(play[team.id]!).sort()).toEqual(['all', ...comps.map((c) => c.agents.join())].sort())
    for (const positions of Object.values(play[team.id]!)) {
      expect(enemySpots({ positions }, 'attack', 'setup').length).toBeGreaterThan(0)
      for (const phase of Object.values(positions).flatMap((side) => Object.values(side))) {
        expect(phase.rounds).toBeGreaterThanOrEqual(8)
        for (const { n, places } of Object.values(phase.agents)) {
          expect(n).toBeGreaterThanOrEqual(8)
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
  }
})
