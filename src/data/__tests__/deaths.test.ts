import { describe, expect, it } from 'vitest'

import { readRound } from '../../../server/round.ts'
import { deathCounts, endText, playersOf, pointsOf, storyOf, usesIn } from '../deaths.ts'
import type { Hit, Kill, PlaceFinder, Round } from '../lossFeed.ts'
import { roundFacts, roundIn } from '../roundFacts.ts'

// Everything here is made up. Real match data must never be copied into this repository.
const FINDER: PlaceFinder = {
  gridToMap: [1, 0, 0, 0, 1, 0],
  places: [{ name: 'A Site', position: { x: 0, y: 0 } }, { name: 'B Site', position: { x: 1000, y: 0 } }],
  areas: { names: ['A Site', 'B Site'], rows: [[1, 0, 500, 1, 500]], borders: '' },
  drawing: { offset: { x: 0, y: 0 }, scale: 1 },
}
const OURS = { c1: 'jett', c2: 'omen', c3: 'sova' }
const THEIRS = { a1: 'jett', a2: 'breach', a3: 'cypher' }
const spot = (x: number) => ({ x, y: 0 })
const s = (seconds: number) => seconds * 1000

const kill = (time: number, player: string, by: string | null, more: Partial<Kill> = {}): Kill =>
  ({ time: s(time), player, at: spot(100), by, byAt: spot(900), gun: 'vandal', helpers: [], ...more })
const hit = (time: number, player: string, by: string, amount: number, weapon = 'vandal', head = false): Hit =>
  ({ time: s(time), player, by, with: weapon, amount, head, at: spot(900) })
const round = (more: Partial<Round>): Round => ({
  gameId: 'g1', sides: { 79: 'attacker', 500: 'defender' }, live: 0, end: s(60), winner: '500', plant: null, gear: null,
  how: 'opponentEliminated', kills: [], hits: [], casts: [], revives: [], names: { c1: 'Sample One' }, ...more,
})
const read = (more: Partial<Round>) => storyOf(round(more), 0, '79', OURS, THEIRS, FINDER)
const texts = (more: Partial<Round>) => pointsOf(read(more).deaths[0]!).map((p) => p.text)

describe('why a player died', () => {
  it('names the killer, the gun, the distance and the headshot', () => {
    const story = read({ kills: [kill(10, 'c1', 'a1')], hits: [hit(10, 'c1', 'a1', 150, 'vandal', true)] })
    expect(story.deaths[0]).toMatchObject({ time: 10, with: 'vandal', head: true, far: 8, alive: [3, 3], traded: null, back: 0 })
    expect(story.deaths[0]!.who).toMatchObject({ agent: 'jett', ours: true, place: 'A Site' })
    expect(pointsOf(story.deaths[0]!)[0]!.text).toBe('Jett killed Jett (Sample One) with a Vandal, 8 m away. Headshot.')
  })

  it('counts a skill as a cause only with damage or an assist', () => {
    const cast = { time: s(8), by: 'a2', skill: 'flashpoint', at: spot(200) }
    const near = read({ kills: [kill(10, 'c1', 'a1')], casts: [cast] }).deaths[0]!
    expect(near.helped).toEqual([])
    expect(near.used).toMatchObject([{ skill: 'flashpoint', ago: 2 }])
    expect(pointsOf(near).find((p) => p.kind === 'used')!.text).toContain('It may not have hit')

    const helped = read({ kills: [kill(10, 'c1', 'a1', { helpers: ['a2'] })], casts: [cast] }).deaths[0]!
    expect(helped.helped).toMatchObject([{ by: { agent: 'breach' }, skills: ['flashpoint'] }])
    expect(helped.used).toEqual([])
  })

  it('does not call an assist by damage a flash', () => {
    const death = read({ kills: [kill(10, 'c1', 'a1', { helpers: ['a2'] })], hits: [hit(9, 'c1', 'a2', 40, 'ghost')] }).deaths[0]!
    expect(death.helped).toEqual([])
    expect(death.hurt).toMatchObject([{ with: 'ghost', amount: 40 }])
  })

  it('leaves out skills that are old or far away', () => {
    const casts = [{ time: s(1), by: 'a2', skill: 'flashpoint', at: spot(200) }, { time: s(9), by: 'a2', skill: 'flashpoint', at: spot(9000) }]
    expect(read({ kills: [kill(10, 'c1', 'a1')], casts }).deaths[0]!.used).toEqual([])
  })

  it('says if a teammate got the killer in time', () => {
    expect(texts({ kills: [kill(10, 'c1', 'a1'), kill(13, 'a1', 'c2')] })).toContain('A teammate killed Jett 3 s later.')
    expect(texts({ kills: [kill(10, 'c1', 'a1'), kill(16, 'a1', 'c2')] })).toContain('Nobody killed the killer within 5 seconds.')
  })

  it('works for a death without a killer', () => {
    expect(texts({ kills: [kill(10, 'c1', null, { byAt: null, gun: null })] })).toEqual(['Jett (Sample One) died without a killer, such as a fall.'])
  })

  it('counts players again after a revive', () => {
    const { deaths } = read({ kills: [kill(10, 'c1', 'a1'), kill(20, 'c2', 'a1')], revives: [{ time: s(15), player: 'c1' }] })
    expect(deaths.map((d) => d.alive)).toEqual([[3, 3], [3, 3]])
  })
})

describe('a round', () => {
  it('has the plant, the length and the skills of both teams', () => {
    const cast = (by: string, time: number) => ({ time: s(time), by, skill: 'dark-cover', at: null })
    const story = read({
      plant: { at: spot(1000), time: s(30) }, how: 'bombDefused', kills: [kill(10, 'c1', 'a1')],
      // Skills from the buy time count, those after the end do not.
      casts: [cast('c2', -5), cast('c2', 12), cast('a1', 20), cast('a1', 61)],
    })
    expect(story).toMatchObject({ number: 1, side: 'attack', won: false, length: 60, planted: 30, site: 'b', aliveAtPlant: 2 })
    expect(story.skills.ours).toEqual([{ agent: 'omen', skill: 'dark-cover', times: 2 }])
    expect(usesIn(story.skills.theirs)).toBe(1)
    expect(endText(story)).toBe('They defused the bomb')
  })

  it('names no site when the data has no place for the plant', () => {
    expect(read({ plant: { at: null, time: s(30) } })).toMatchObject({ planted: 30, site: null })
  })
})

it('knows our players by agent', () => {
  expect([...playersOf([read({ kills: [kill(10, 'c1', 'a1'), kill(12, 'c2', 'a1')] })])]).toEqual([['jett', 'Sample One']])
})

it('gives the AI a round that the server takes, without names', () => {
  const facts = roundFacts(read({
    plant: { at: spot(1000), time: s(30) }, kills: [kill(10, 'c1', 'a1', { helpers: ['a2'] }), kill(34, 'a1', 'c2', { gun: 'new-gun' })],
    hits: [hit(9, 'c1', 'a3', 40.4, 'ghost')], casts: [{ time: s(8), by: 'a2', skill: 'flashpoint', at: spot(200) }, { time: s(8), by: 'a2', skill: 'high-gear', at: null }],
  }))
  expect(facts.moments).toMatchObject([
    { clock: '1:30', agent: 'jett', place: 'A Site', killer: 'jett', parts: [{ agent: 'cypher', with: 'ghost', how: 'damage', amount: 40 }, { agent: 'breach', with: 'flashpoint', how: 'assist' }] },
    { clock: '+4 s', ours: false, with: null },
  ])
  expect(facts.skills.theirs).toEqual([{ agent: 'breach', skill: 'flashpoint', times: 1 }])
  expect(JSON.stringify(facts)).not.toContain('Sample')
  expect(readRound(JSON.parse(JSON.stringify(facts)), 'ascent')).toEqual(facts)
})

it('finds the round that a message names', () => {
  const rounds = [read({}), { ...read({}), number: 3 }]
  expect(roundIn('Why did we lose Round 3?', rounds)?.number).toBe(3)
  expect(roundIn('What about round 30?', rounds)).toBeNull()
  expect(roundIn('4 go B in this round', rounds)).toBeNull()
})

it('counts habits over a map', () => {
  const rounds = [
    read({ kills: [kill(10, 'c1', 'a1'), kill(12, 'a1', 'c2'), kill(20, 'c2', 'a2', { gun: 'operator' }), kill(25, 'c3', 'a2')] }),
    read({ plant: { at: null, time: s(30) }, kills: [kill(10, 'c1', null)] }),
  ]
  expect(deathCounts(rounds)).toMatchObject({
    // The last one alive has nobody left to trade.
    traded: [1, 2], reply: [0, 3], operator: [1, 3], plantalive: [0, 1], siteleft: [0, 0],
  })
})
