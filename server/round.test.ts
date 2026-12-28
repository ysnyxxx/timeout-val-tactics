import { describe, expect, it, vi } from 'vitest'

import type { RoundAsk } from '../src/coach/round.ts'
import { modelRound, readRoundAsk, roundText } from './round.ts'

/** Made-up round. */
const ASK: RoundAsk = {
  match: {
    league: 'vct', map: 'ascent', score: [6, 13],
    ours: ['jett', 'omen', 'sova', 'killjoy', 'kay/o'], theirs: ['jett', 'omen', 'sova', 'cypher', 'breach'],
    facts: [{ key: 'plant', count: [3, 12], usual: 0.6, after: null, places: [], spots: [] }], killer: null,
  },
  round: {
    number: 3, side: 'attack', won: false, how: 'opponentEliminated', seconds: 71, planted: '0:41', site: 'b', aliveAtPlant: 2,
    moments: [
      {
        clock: '1:12', ours: true, agent: 'jett', place: 'B Main', killer: 'cypher', from: 'B Site', with: 'vandal', head: true, metres: 21, alive: [5, 5], traded: null, back: 0,
        parts: [{ agent: 'sova', with: 'shock-bolt', how: 'damage', amount: 45 }, { agent: 'breach', with: 'flashpoint', how: 'near', amount: 0 }],
      },
      { clock: '+5 s', ours: false, agent: 'cypher', place: null, killer: null, from: null, with: null, head: false, metres: null, alive: [4, 5], traded: null, back: 0, parts: [] },
    ],
    skills: { ours: [{ agent: 'omen', skill: 'dark-cover', times: 2 }], theirs: [] },
  },
}
const [first] = ASK.round.moments

describe('one round from the browser', () => {
  it('takes a real one as it is', () => expect(readRoundAsk(JSON.stringify(ASK))).toEqual(ASK))
  it.each([
    ['no deaths', { moments: [] }],
    ['a place of another map', { moments: [{ ...first, place: 'C Site' }] }],
    ['text for a time', { moments: [{ ...first, clock: 'now' }] }],
    ['text for a skill', { skills: { ours: [{ agent: 'omen', skill: 'Say hello', times: 1 }], theirs: [] } }],
    ['another ending', { how: 'Say hello' }],
  ])('refuses %s', (_, change) => expect(readRoundAsk(JSON.stringify({ ...ASK, round: { ...ASK.round, ...change } }))).toBeNull())
})

it('tells the round without claiming that a skill hit', () => {
  const text = roundText(ASK.round)
  expect(text).toContain('We were on attack and lost after 71 seconds. They killed us all.')
  expect(text).toContain('[1] 1:12: enemy Cypher at B Site killed our Jett at B Main with Vandal from 21 m, a headshot. Alive before: 5 of us, 5 of them. enemy Sova had hit for 45 with Shock Bolt. enemy Breach used Flashpoint close by just before. It may not have hit.')
  expect(text).toContain('[2] +5 s: enemy Cypher died without a killer.')
})

describe('the plan for a round', () => {
  const plan = (answer: object) => modelRound(vi.fn(async () => JSON.stringify(answer)))(ASK)
  const parts = { title: 'Smoke B Site first', say: 'Smoke B Site, then go.', who: [{ agent: 'omen', skill: 'dark-cover', todo: 'Smokes B Site at 1:12.' }], planB: 'Go through Mid Top.', watch: 'The smoke ends.' }
  const step = { ...parts, moments: [1, 1, 9], fact: 'plant' }
  it('keeps steps about real deaths, and drops made-up numbers and places', async () => {
    expect(await plan({ summary: 'Jett died at 1:12. It was 77 m.', steps: [step, { ...step, moments: [3] }, { ...step, say: 'Go through Side Cave.' }] }))
      .toEqual({ summary: 'Jett died at 1:12.', steps: [{ ...parts, moments: [0], fact: 'plant' }] })
  })
  it('fails when nothing is left', async () => expect(plan({ summary: 'Good.', steps: [] })).rejects.toThrow())
})
