import { describe, expect, it } from 'vitest'

import { onFloor, reachMap } from '../../engine/reach.ts'
import { goalKind } from '../skillGoals.ts'
import type { Combo, Tactic } from '../tactics.ts'
import { TACTIC_MAPS, toMap } from '../tactics.ts'
import { noEndText, tacticSteps } from '../tacticSteps.ts'

const maps = await Promise.all(TACTIC_MAPS.flatMap((m) => (m.load === null ? [] : [m.load()])))
const haven = maps.find((m) => m.id === 'haven')!
const reach = reachMap(haven.geometry)

describe.each(maps.map((m) => [m.name, m] as const))('%s', (_, map) => {
  const names = new Set(map.places.map((p) => p.name))
  const ground = reachMap(map.geometry, map.id === 'abyss')

  it('has ends only for skills whose end can be worked out, never from a few uses', () => {
    for (const t of map.spots) {
      for (const [ability, goals, n] of [
        [t.ability, t.goals, t.n] as const,
        ...t.combos.flatMap((c) => [[c.ability, c.goals, c.n] as const, [t.ability, c.ownGoals, c.n] as const]),
      ]) {
        expect(goals.length).toBeLessThanOrEqual(2)
        if (goals.length > 0) expect(goalKind(ability), t.id).toBe('spot')
        for (const g of goals) {
          expect(g.n, t.id).toBeGreaterThanOrEqual(Math.max(6, n / 4))
          expect(g.n, t.id).toBeLessThanOrEqual(n)
          expect(names.has(g.place), t.id).toBe(true)
        }
      }
    }
  })

  it('gives every player of every combo a sentence, and an end or the reason for none', () => {
    for (const t of map.spots) {
      for (const c of t.combos) {
        const steps = tacticSteps(map, ground, t, c)
        expect(steps.map((s) => s.agent).sort(), t.id).toEqual([t.agent, c.agent].sort())
        for (const s of steps) {
          expect(s.text.endsWith('.')).toBe(true)
          if (s.ends.length === 0 && s.pathEnd === null && goalKind(s.ability) !== 'near') expect(noEndText(s), t.id).not.toBeNull()
        }
      }
    }
  })

  it('shows an example only when the aim is all there is, close to that aim', () => {
    for (const t of map.spots) {
      for (const s of tacticSteps(map, ground, t, t.combos[0] ?? null)) {
        if (s.example === null) continue
        expect([s.ends, s.pathEnd, s.path], t.id).toEqual([[], null, null])
        expect(noEndText(s), t.id).toContain('an example')
        const { from, to } = s.example
        const off = Math.atan2(to.y - from.y, to.x - from.x) - (s.aim!.deg * Math.PI) / 180
        expect(Math.abs(Math.atan2(Math.sin(off), Math.cos(off))), t.id).toBeLessThanOrEqual(Math.PI / 12 + 0.01)
      }
    }
  })

  it('puts most smokes on the floor', () => {
    const ends = map.spots.flatMap((t) => t.combos.flatMap((c) => c.goals)).map((g) => toMap(map.geometry, g.at))
    if (ends.length > 0) expect(ends.filter((p) => onFloor(ground, p)).length / ends.length).toBeGreaterThan(0.8)
  })
})

describe('steps', () => {
  const spot = haven.spots.find((t) => t.combos.some((c) => c.ability === 'dark-cover' && c.goals.length > 0) && goalKind(t.ability) === 'path')!
  const combo = spot.combos.find((c) => c.ability === 'dark-cover' && c.goals.length > 0)!
  const run = (change: Partial<Combo>, t: Tactic = spot) => tacticSteps(haven, reach, t, { ...combo, ...change })

  it('come in the order pros use them', () => {
    expect(run({ offset: -1.5 }).map((s) => [s.own, s.after])).toEqual([[false, 0], [true, 1.5]])
    expect(run({ offset: 2 }).map((s) => [s.own, s.after])).toEqual([[true, 0], [false, 2]])
    expect(run({ offset: -0.3 }).map((s) => [s.own, s.after])).toEqual([[true, 0], [false, 0]])
  })

  it('say where the teammate smokes, or that no place is clear', () => {
    const mate = run({ offset: 0 })[1]!
    expect(mate.text).toContain(combo.goals[0]!.place)
    const lost = run({ offset: 0, goals: [], at: null, place: null, aim: null })[1]!
    expect([lost.from, lost.path, lost.ends]).toEqual([null, null, []])
    expect(noEndText(lost)).toContain('No usual spot')
  })

  it('say how often the teammate stands there, when it is not every time', () => {
    expect(run({ offset: 0, n: 20, stands: 9 }).map((s) => s.stands)).toEqual([null, 9])
    expect(run({ offset: 0, n: 20, stands: 20 }).map((s) => s.stands)).toEqual([null, null])
  })

  it('give a Cyber Cage an example to drag, and none without an aim', () => {
    const cage = haven.spots.find((t) => t.ability === 'cyber-cage' && t.aim !== null)!
    expect(tacticSteps(haven, reach, cage, null)[0]!.example).not.toBeNull()
    expect(tacticSteps(haven, reach, { ...cage, aim: null }, null)[0]!.example).toBeNull()
  })

  it('have only the agent when no combo is open', () => {
    expect(tacticSteps(haven, reach, spot, null)).toHaveLength(1)
  })
})
