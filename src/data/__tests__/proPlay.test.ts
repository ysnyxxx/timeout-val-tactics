import { describe, expect, it } from 'vitest'

import { reachMap, nearestFloor } from '../../engine/reach.ts'
import { AGENT_SKILLS } from '../agentSkills.ts'
import { enemySpots, lineupOf, winPct } from '../proPlay.ts'
import type { MapTactics } from '../tactics.ts'
import { MOMENTS, STAGES, TACTIC_MAPS, toMap } from '../tactics.ts'

const loaded = await Promise.all(TACTIC_MAPS.flatMap((m) => (m.load === null ? [] : [m.load()])))

describe.each(loaded.map((m) => [m.name, m] as const))('%s pro play', (_, map: MapTactics) => {
  const { lineups } = map.proPlay

  it('has rosters whose numbers add up', () => {
    expect(lineups.length).toBeGreaterThan(0)
    for (const l of lineups) {
      expect(new Set(l.agents).size).toBe(5)
      expect(l.agents.every((a) => a in AGENT_SKILLS)).toBe(true)
      expect([...l.agents].sort()).toEqual(l.agents)
      expect(l.played).toBeGreaterThanOrEqual(5)
      expect(l.teams.reduce((n, t) => n + t.played, 0)).toBe(l.played)
      expect(l.teams.reduce((n, t) => n + t.won, 0)).toBe(l.won)
      expect(l.teams.every((t) => t.won <= t.played)).toBe(true)
    }
  })

  it('puts enemies on the floor of a known place', () => {
    const reach = reachMap(map.geometry, map.id === 'abyss')
    const places = new Set(map.places.map((p) => p.name))
    const off: string[] = []
    for (const side of ['attack', 'defense'] as const) {
      for (const phase of [...STAGES, ...MOMENTS]) {
        const spots = enemySpots(map.proPlay, side, phase)
        if (phase !== 'overtime') expect(spots.length).toBeGreaterThan(0)
        for (const s of spots) {
          expect(places).toContain(s.place)
          expect(s.agents.length).toBeGreaterThan(0)
          expect(s.pct).toBeGreaterThan(0)
          expect(s.pct).toBeLessThanOrEqual(100)
          // Players also stand on boxes, which the map draws as walls.
          if (nearestFloor(reach, toMap(map.geometry, s.pos), 3 * reach.metre) === null) off.push(`${side} ${phase} ${s.place}`)
        }
      }
    }
    expect(off).toEqual([])
  })

  it('shows the other side', () => {
    expect(enemySpots(map.proPlay, 'attack', 'start')).toBe(map.proPlay.positions.defense.start!.places)
    expect(enemySpots(map.proPlay, 'defense', 'start')).toBe(map.proPlay.positions.attack.start!.places)
  })

  it('finds a roster in any order', () => {
    const l = lineups[0]!
    expect(lineupOf(map.proPlay, [...l.agents].reverse())).toBe(l)
    expect(lineupOf(map.proPlay, l.agents.slice(1))).toBeNull()
    expect(winPct({ played: 3, won: 2 })).toBe(67)
  })
})
