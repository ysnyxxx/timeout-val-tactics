import { describe, expect, it } from 'vitest'

import { goalLabel, goalObstacles, goalOf, placeNames, planBox, toolPoints } from '../../components/next/planBox.ts'
import { blockedPct, makeSmoke } from '../../engine/mapSight.ts'
import { onFloor, reachMap } from '../../engine/reach.ts'
import type { CounterPlan } from '../counter.ts'
import { buildCounter, ourAgents, ourFive, ourTeamId, planCall, planText, routeNames, stepNumbers, swapFor, topPlans, withSight } from '../counter.ts'
import { insights, isOwnTeam, loadScout, SCOUT_TEAMS, sliceOf } from '../scout.ts'
import type { MapTactics } from '../tactics.ts'
import { TACTIC_MAPS } from '../tactics.ts'

const maps = new Map<string, MapTactics>()
for (const m of TACTIC_MAPS) if (m.load !== null) maps.set(m.id, await m.load())
const files = await Promise.all(SCOUT_TEAMS.map(async (team) => ({ team, scout: await loadScout(team.id) })))
const ours = new Map(files.filter((f) => isOwnTeam(f.team)).map((f) => [f.team.id, f.scout]))

/** A team the tactics screen can start with, as our players. */
const FIVE = (team: (typeof SCOUT_TEAMS)[number]) => ourFive(ours.get(ourTeamId(team))!, ['cypher', 'sova', 'omen', 'breach', 'killjoy'])

const plans: CounterPlan[] = files.flatMap(({ team, scout }) => Object.entries(scout.maps).flatMap(([mapId, data]) =>
  (['attack', 'defense'] as const).flatMap((side) => topPlans({
    team, mapId, data, slice: data.all, map: maps.get(mapId)!, side, players: FIVE(team),
  }, 6))))

describe('our five', () => {
  it('gives each current player one agent of the picked team, and never makes a name up', () => {
    for (const file of ours.values()) {
      const now = new Set(Object.values(file.maps).flatMap((d) => d.current.map((i) => d.players[i])))
      for (const roster of [['cypher', 'sova', 'omen', 'breach', 'killjoy'], ['jett', 'raze', 'viper'], ['reyna'], []]) {
        const five = ourFive(file, roster)
        expect(five.map((p) => p.agent)).toEqual(roster)
        const names = five.flatMap((p) => (p.name === null ? [] : [p.name]))
        expect(new Set(names).size).toBe(names.length)
        expect(names.every((n) => now.has(n))).toBe(true)
        expect(five.every((p) => (p.name === null) === (p.rounds === 0))).toBe(true)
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

  it('gives each of our agents one job', () => {
    for (const p of plans) {
      const names = [p.smoke?.agent, ...p.tools.map((t) => t.agent)].filter((n) => n !== undefined)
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
        const five = FIVE(team)
        for (const insight of insights(data, data.all, { side: 'defense', show: 'all', ability: null, player: null, agent: null, window: null })) {
          if (insight.kind !== 'skill') continue
          const plan = buildCounter({ ...input, insight, players: five })!
          const swap = swapFor(plan, input.map, five, ourAgents(file))
          if (swap === null) continue
          found += 1
          const next = ourFive(file, five.map((p) => (p.agent === swap.from ? swap.player.agent : p.agent)))
          expect(new Set(next.map((p) => p.agent)).size).toBe(5)
          expect(buildCounter({ ...input, insight, players: next })!.tools.length, plan.id).toBeGreaterThan(0)
        }
      }
    }
    expect(found).toBeGreaterThan(10)
  })
})

describe('rosters', () => {
  it('says the same numbers as the habit of that roster, and no weakest site when wins are hidden', () => {
    let hidden = 0
    // Every sixth team is enough here, since each smoke is searched for.
    for (const { team, scout } of files.filter((f, i) => !isOwnTeam(f.team) && i % 6 === 0)) {
      for (const [mapId, data] of Object.entries(scout.maps)) {
        const all = [...data.comps.map((_, i) => `comp-${i}`), ...data.once.map((_, i) => `once-${i}`)]
        for (const slice of all.map((id) => sliceOf(data, id))) {
          for (const plan of topPlans({ team, mapId, data, slice, map: maps.get(mapId)!, side: 'defense', players: FIVE(team) }, 3)) {
            const insight = insights(data, slice, { side: 'defense', show: 'all', ability: null, player: null, agent: null, window: null }).find((i) => plan.id.endsWith(i.id))!
            expect(plan.habit).toBe(insight.text)
            if (insight.spot !== null) expect([plan.rounds, plan.of]).toEqual([insight.spot.rounds, insight.spot.of])
            if (slice.won === null) {
              hidden += 1
              expect(plan.otherProof).toBeNull()
            }
          }
        }
      }
    }
    expect(hidden).toBeGreaterThan(5)
  }, 30_000)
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

describe('the words on the goal ring', () => {
  // The sizes of the marks in Show plan and on the match plan.
  const pictures = plans.flatMap((plan) => (['through', 'around'] as const).flatMap((route) => [1.8, 1.7].flatMap((zoom) => {
    const p = { ...plan, route: routeNames(plan) === null ? 'through' as const : route }
    const map = maps.get(p.mapId)!
    const goal = goalOf(p, map)
    if (goal === null) return []
    const box = planBox(p, map)
    const k = (zoom * box.size) / 1000
    return [{ p, goal, box, k, label: goalLabel(p, goal, k, box), name: `${p.mapId} ${p.id} ${route} ${zoom}` }]
  })))

  it('are never cut off by the edge of the picture', () => {
    expect(pictures.length).toBeGreaterThan(100)
    const cut = pictures.filter(({ goal, box, k, label: { box: r } }) => goal.at.x + r.left * k < box.x || goal.at.x + r.right * k > box.x + box.size
      || goal.at.y + r.top * k < box.y || goal.at.y + r.bottom * k > box.y + box.size)
    expect(cut.map((c) => c.name)).toEqual([])
  })

  it('stay clear of the enemy, our skills and the smoke', () => {
    const hit = pictures.filter(({ p, goal, box, k, label: { box: r } }) => goalObstacles(p, goal.at, k, box)
      .some((m) => r.right > m.left && r.left < m.right && r.bottom > m.top && r.top < m.bottom))
    expect(hit.map((h) => h.name)).toEqual([])
  })

  it('stay on the side away from the habit on a map that can move', () => {
    for (const { p, goal, k } of pictures) expect(goalLabel(p, goal, k).anchor).toBe(p.at.x > goal.at.x ? 'end' : 'start')
  })

  it('has the number of the step that names the site', () => {
    for (const { p, goal, name } of pictures) {
      const step = planCall(p).steps[stepNumbers(p).goal! - 1]
      expect(step, name).toBeDefined()
      if (p.route === 'through' || p.side === 'defense') expect(step, name).toContain(goal.site)
    }
  })

  it('gives the skill icons and the habit the number of their own step', () => {
    for (const { p, name } of pictures) {
      const { steps } = planCall(p)
      const n = stepNumbers(p)
      n.tools.forEach((step, i) => expect(steps[step - 1], name).toContain(p.tools[i]!.place))
      if (n.smoke !== null) expect(steps[0], name).toContain(p.smoke!.who)
      if (p.route === 'around') expect(steps[n.habit! - 1], name).toContain(p.place)
    }
  })

  it('leaves room for the place names, which never cover each other or get cut off', () => {
    let wanted = 0
    let shown = 0
    for (const { p, box, k, name } of pictures) {
      const names = placeNames(p, maps.get(p.mapId)!, k, box)
      wanted += p.kind === 'site' ? 0 : new Set([p.place, ...p.tools.slice(0, stepNumbers(p).tools.length).map((t) => t.place)]).size
      shown += names.length
      for (const [i, { box: a }] of names.entries()) {
        expect(a.left >= box.x && a.right <= box.x + box.size && a.top >= box.y && a.bottom <= box.y + box.size, name).toBe(true)
        expect(names.slice(i + 1).some(({ box: b }) => a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom), name).toBe(false)
      }
    }
    expect(shown / wanted).toBeGreaterThan(0.97)
  })

  it('never draws a skill icon on top of the enemy', () => {
    for (const { p, box, k, name } of pictures) {
      for (const at of toolPoints(p, k, box)) expect(Math.hypot(at.x - p.at.x, at.y - p.at.y), name).toBeGreaterThan(40 * k)
    }
  })
})
