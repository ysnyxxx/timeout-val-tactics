import { describe, expect, it } from 'vitest'

import { blockedPct, makeSmoke } from '../../engine/mapSight.ts'
import { onFloor, reachMap } from '../../engine/reach.ts'
import type { CounterPlan } from '../counter.ts'
import { buildCounter, ourAgents, ourLineup, ourTeamId, planCall, planText, routeNames, swapFor, topPlans, withSight } from '../counter.ts'
import { insights, isOwnTeam, loadScout, SCOUT_TEAMS } from '../scout.ts'
import type { MapTactics } from '../tactics.ts'
import { TACTIC_MAPS } from '../tactics.ts'

const maps = new Map<string, MapTactics>()
for (const m of TACTIC_MAPS) if (m.load !== null) maps.set(m.id, await m.load())
const files = await Promise.all(SCOUT_TEAMS.map(async (team) => ({ team, scout: await loadScout(team.id) })))
const ours = new Map(files.filter((f) => isOwnTeam(f.team)).map((f) => [f.team.id, f.scout]))

const plans: CounterPlan[] = files.flatMap(({ team, scout }) => Object.entries(scout.maps).flatMap(([mapId, data]) =>
  (['attack', 'defense'] as const).flatMap((side) => topPlans({
    team, mapId, data, slice: data.all, map: maps.get(mapId)!, side, players: ourLineup(ours.get(ourTeamId(team))!, mapId),
  }, 6))))

describe('our line-up', () => {
  it('has five current players on five agents, on every map', () => {
    for (const file of ours.values()) {
      const now = new Set(Object.values(file.maps).flatMap((d) => d.current.map((i) => d.players[i])))
      for (const mapId of maps.keys()) {
        const five = ourLineup(file, mapId)
        expect(five).toHaveLength(5)
        expect(new Set(five.map((p) => p.agent)).size).toBe(5)
        expect(five.every((p) => now.has(p.name) && p.onMap === mapId in file.maps)).toBe(true)
      }
    }
  })
})

describe('counter plans', () => {
  it('finds plans for nearly every rival, and none against ourselves', () => {
    expect(plans.some((p) => p.teamName.startsWith('Cloud9'))).toBe(false)
    const teams = new Set(plans.map((p) => p.teamId))
    expect(teams.size).toBe(SCOUT_TEAMS.length - 2)
  })

  it('keeps the numbers of the habit it answers', () => {
    for (const p of plans) {
      expect(p.rounds, p.id).toBeGreaterThan(0)
      expect(p.rounds, p.id).toBeLessThanOrEqual(p.of)
    }
  })

  it('gives each of our players one job', () => {
    for (const p of plans) {
      const names = [p.smoke?.who, ...p.tools.map((t) => t.who)].filter((n) => n != null)
      expect(new Set(names).size, p.id).toBe(names.length)
    }
  })

  it('puts smokes on the floor, and shows the same blocked share the map does', () => {
    const smoked = plans.filter((p) => p.smoke !== null)
    expect(smoked.length).toBeGreaterThan(20)
    for (const p of smoked) {
      const { geometry } = maps.get(p.mapId)!
      expect(onFloor(reachMap(geometry), p.smoke!.center), p.id).toBe(true)
      expect(blockedPct(geometry, p.op!, makeSmoke(p.op!, p.smoke!.center, p.smoke!.radius))).toBeCloseTo(p.smoke!.pct, 6)
    }
  })

  it('can be said in a timeout, both ways', () => {
    for (const plan of plans) {
      for (const route of routeNames(plan) === null ? (['through'] as const) : (['through', 'around'] as const)) {
        const call = planCall({ ...plan, route })
        // About 2.5 words a second, so this leaves most of the 60 seconds free.
        expect(call.say.split(' ').length, call.say).toBeLessThanOrEqual(45)
        expect(call.steps.length, call.say).toBeGreaterThanOrEqual(2)
        expect(call.steps.length, call.say).toBeLessThanOrEqual(3)
        expect(planText({ ...plan, route })).not.toMatch(/undefined|null|NaN|\.\.| {2}/)
      }
    }
  })

  it('makes no plan from where other teams plant', () => {
    const { team, scout } = files.find((f) => f.team.id === '1611')!
    const data = scout.maps.haven!
    const site = insights(data, data.all, { side: 'defense', show: 'all', ability: null, player: null, agent: null, window: null })
      .find((i) => i.kind === 'site')!
    expect(buildCounter({ team, mapId: 'haven', data, slice: data.all, map: maps.get('haven')!, side: 'defense', insight: site, players: [] })).toBeNull()
  })
})

describe('swaps', () => {
  it('only asks for agents our player plays, and then there is a skill for it', () => {
    let found = 0
    for (const { team, scout } of files.filter((f) => !isOwnTeam(f.team))) {
      const file = ours.get(ourTeamId(team))!
      for (const [mapId, data] of Object.entries(scout.maps)) {
        const input = { team, mapId, data, slice: data.all, map: maps.get(mapId)!, side: 'defense' as const }
        const five = ourLineup(file, mapId)
        for (const insight of insights(data, data.all, { side: 'defense', show: 'all', ability: null, player: null, agent: null, window: null })) {
          if (insight.kind !== 'skill') continue
          const plan = buildCounter({ ...input, insight, players: five })!
          const swap = swapFor(plan, input.map, five, ourAgents(file))
          if (swap === null) continue
          found += 1
          const next = five.map((p) => (p.name === swap.player.name ? swap.player : p))
          expect(new Set(next.map((p) => p.agent)).size).toBe(5)
          expect(buildCounter({ ...input, insight, players: next })!.tools.length, plan.id).toBeGreaterThan(0)
        }
      }
    }
    expect(found).toBeGreaterThan(10)
  })
})

describe('moving the smoke', () => {
  it('counts again after a drag, and finds the best spot back', () => {
    const plan = plans.find((p) => p.smoke !== null && p.smoke.pct > 40)!
    const map = maps.get(plan.mapId)!
    const away = withSight(plan, map, { center: map.places.find((p) => /spawn/i.test(p.name))!.position })
    expect(away.smoke!.pct).toBeLessThan(plan.smoke!.pct)
    expect(withSight(away, map, { best: true }).smoke!.pct).toBeCloseTo(plan.smoke!.pct, 6)
  })
})
