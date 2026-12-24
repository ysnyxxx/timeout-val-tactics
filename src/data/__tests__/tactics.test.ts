import { describe, expect, it } from 'vitest'

import {
  agentTimeline, clock, filterTactics, mainStage, markerPhase, markerSeconds, markerTime, MOMENTS, offsetText, phaseTime, phaseGuide, spreadPoints, STAGES, standoutMoments, TACTIC_MAPS, toMap,
} from '../tactics.ts'

const maps = await Promise.all(TACTIC_MAPS.flatMap((m) => (m.load === null ? [] : [m.load()])))
const ascent = maps.find((m) => m.id === 'ascent')!

const all = { side: 'attack', site: 'all', ability: null, phase: null, combosOnly: false } as const

describe.each(maps)('shipped tactics data: $name', (map) => {
  const TACTICS = map.spots

  it('only holds spots backed by enough casts and matches', () => {
    for (const t of TACTICS) {
      expect(t.n).toBeGreaterThanOrEqual(12)
      expect(t.matches).toBeGreaterThanOrEqual(6)
      for (const c of t.combos) {
        expect(c.n).toBeGreaterThanOrEqual(8)
        expect(c.matches).toBeGreaterThanOrEqual(5)
        expect(c.sharePct).toBeGreaterThanOrEqual(20)
        expect(c.times).toBeGreaterThanOrEqual(1.5)
      }
    }
  })

  it('carries no match, team, player or timestamp fields', () => {
    const text = JSON.stringify({ ...map, geometry: null })
    expect(text).not.toMatch(/series_?id|game_?id|player|team_?id|occurred|"t"|\d{4}-\d\d-\d\d/i)
    expect(text).not.toMatch(/"\d{5,}"/)
  })

  it('gives every cast exactly one stage', () => {
    for (const t of TACTICS) {
      expect(STAGES.reduce((sum, s) => sum + (t.when[s] ?? 0), 0)).toBe(t.n)
    }
  })

  it('puts every spot on the map, near a named place', () => {
    for (const t of TACTICS) {
      const p = toMap(map.geometry, t.pos)
      expect(Math.min(p.x, p.y)).toBeGreaterThan(0)
      expect(Math.max(p.x, p.y)).toBeLessThan(1000)
      const place = map.places.find((c) => c.name === t.place)!
      expect(place.site).toBe(t.site)
      expect(Math.hypot(p.x - place.position.x, p.y - place.position.y)).toBeLessThan(200)
    }
  })

  it('never recommends a moment on fewer than 8 uses', () => {
    for (const t of TACTICS) {
      for (const m of standoutMoments(map, t)) expect(m.n).toBeGreaterThanOrEqual(8)
      expect(t.when[mainStage(t)]).toBeGreaterThan(0)
    }
  })

  it('gives each phase time in order and within its phase', () => {
    for (const t of TACTICS) {
      for (const [phase, q] of Object.entries(t.times)) {
        const [from, median, to] = q as [number, number, number]
        expect(t.when[phase as 'start']).toBeGreaterThanOrEqual(5)
        expect(from).toBeGreaterThanOrEqual(0)
        expect(from).toBeLessThanOrEqual(median)
        expect(median).toBeLessThanOrEqual(to)
        if (phase === 'start') expect(to).toBeLessThanOrEqual(15)
        if (phase === 'mid') {
          expect(from).toBeGreaterThanOrEqual(15)
          expect(to).toBeLessThanOrEqual(70)
        }
        if (phase === 'late') expect(from).toBeGreaterThanOrEqual(70)
      }
    }
  })

  it('has a time for every marker', () => {
    for (const t of TACTICS) expect(markerTime(t, null)).toMatch(/^(Pre|\d:\d\d|\+\d+ s)$/)
  })

  it('colours a time by the phase that time falls in', () => {
    for (const t of TACTICS) {
      const s = markerSeconds(t, null)
      const p = markerPhase(t, null)
      if (p === 'start') expect(s ?? 0).toBeLessThanOrEqual(15)
      if (p === 'late') expect(s ?? 99).toBeGreaterThanOrEqual(70)
    }
  })

  it('has unique ids', () => {
    expect(new Set(TACTICS.map((t) => t.id)).size).toBe(TACTICS.length)
  })
})

describe('filters', () => {
  it('keeps combos only when asked', () => {
    const every = filterTactics(ascent, { ...all, agent: 'omen' })
    const combos = filterTactics(ascent, { ...all, agent: 'omen', combosOnly: true })
    expect(combos.length).toBeGreaterThan(0)
    expect(combos.length).toBeLessThan(every.length)
    expect(combos.every((t) => t.combos.length > 0)).toBe(true)
  })

  it('hides spots without enough uses in a phase', () => {
    for (const t of filterTactics(ascent, { ...all, agent: 'jett', phase: 'rush' })) {
      expect(t.when.rush).toBeGreaterThanOrEqual(5)
    }
  })
})

describe('timing', () => {
  it('counts down from 1:40', () => {
    expect(clock(0)).toBe('1:40')
    expect(clock(41)).toBe('0:59')
    expect(clock(130)).toBe('0:00')
  })

  it('names the order of a combo', () => {
    expect(offsetText(1.2)).toBe('1.2 s after')
    expect(offsetText(-0.8)).toBe('0.8 s before')
    expect(offsetText(0.2)).toBe('same time')
  })

  it('counts up from the plant', () => {
    expect(phaseTime('postplant', 12)).toBe('+12 s')
    expect(phaseTime('mid', 28)).toBe('1:12')
  })

  it('lists every ability used in a phase, in time order', () => {
    const spots = filterTactics(ascent, { ...all, agent: 'omen' })
    for (const { phase, steps, spots: count } of agentTimeline(spots, [...STAGES, ...MOMENTS], 4)) {
      expect(steps.length).toBe(Math.min(4, count))
      const seconds = steps.map((s) => s.tactic.times[phase]?.[1] ?? Infinity)
      expect([...seconds].sort((a, b) => a - b)).toEqual(seconds)
      const used = new Set(spots.filter((t) => (t.when[phase] ?? 0) >= 5).map((t) => t.ability))
      expect(new Set(steps.map((s) => s.tactic.ability)).size).toBe(Math.min(4, used.size))
    }
  })

  it('summarises rare phases per agent', () => {
    const guide = phaseGuide(ascent, 'omen', 'attack', 'clutch')
    expect(guide.total).toBeGreaterThan(0)
    expect(guide.abilities.length).toBeLessThanOrEqual(3)
  })
})

describe('spreadPoints', () => {
  it('separates stacked markers without moving them far', () => {
    const at = { x: 500, y: 500 }
    const out = spreadPoints([at, at], 34, 26)
    expect(Math.hypot(out[0]!.x - out[1]!.x, out[0]!.y - out[1]!.y)).toBeGreaterThan(33)
    for (const p of out) expect(Math.hypot(p.x - 500, p.y - 500)).toBeLessThanOrEqual(26.01)
  })
})
