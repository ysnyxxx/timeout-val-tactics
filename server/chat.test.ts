import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import type { ChatAnswer, ChatAsk, Check } from '../src/coach/chat.ts'
import { checkText, verdict } from '../src/coach/chat.ts'
import type { Drawing } from '../src/coach/drawing.ts'
import { PLACES } from '../src/coach/places.ts'
import type { RoundFacts } from '../src/coach/round.ts'
import { createApp } from './app.ts'
import type { Setups } from './chat.ts'
import { drawingText } from './drawing.ts'
import { bestSplits, FIND_SCHEMA, foundLine, loadSetups, lookUp, modelChat, readChat, readChecks } from './chat.ts'

/** Made-up numbers. */
const ASK: ChatAsk = {
  match: {
    league: 'vct', map: 'ascent', score: [6, 13],
    ours: ['jett', 'omen', 'sova', 'killjoy', 'kay/o'], theirs: ['jett', 'omen', 'sova', 'cypher', 'breach'],
    facts: [{ key: 'plant', count: [3, 12], usual: 0.6, after: null, places: [], spots: [] }], killer: null,
  },
  question: 'What if KAY/O goes A and 4 go B?', before: [], round: null, drawing: null,
}
const NOTHING = { pros: {}, vct: {}, gc: {} }
const SETUPS = {
  ascent: {
    maps: 100, picks: { 'kay/o': [40, 24], sova: [90, 45] },
    attack: { pros: { all: [1000, 500], b4: [200, 130], 'kay/o@a': [300, 150], a5: [60, 36], a3b2: [80, 56], a1b4: [20, 20] }, vct: { b4: [5, 3] }, gc: {} },
    defense: NOTHING,
  },
} as unknown as Setups
const HALF = { kind: 'setup', side: 'attack', a: 0, b: 0, c: 0, mid: 0, agent: 'none', at: 'none', skill: 'none', second: 'none' }
const checks = (...some: object[]) => readChecks(JSON.stringify({ about: true, checks: some.map((c) => ({ ...HALF, ...c })) }), 'ascent')
const IDEA: Check = { kind: 'setup', side: 'attack', players: { b: 4 }, agent: 'kay/o', at: 'a' }
const TURN = { question: 'What if 4 go B?', answer: 'That won 65% of 200 rounds.', checks: [{ kind: 'setup', side: 'attack', players: { b: 4 }, agent: null, at: null }], round: 3 } as const
const ROUND: RoundFacts = {
  number: 3, side: 'attack', won: false, how: 'opponentEliminated', seconds: 71, planted: '0:41', site: 'b', aliveAtPlant: 2,
  moments: [{
    clock: '1:12', ours: true, agent: 'jett', place: 'B Main', killer: 'cypher', from: 'B Site', with: 'vandal', head: true, metres: 21, alive: [5, 5], traded: null, back: 0,
    parts: [{ agent: 'sova', with: 'shock-bolt', how: 'damage', amount: 45 }, { agent: 'breach', with: 'flashpoint', how: 'near', amount: 0 }],
  }],
  skills: { ours: [{ agent: 'omen', skill: 'dark-cover', times: 2 }], theirs: [] },
}
const DRAWING: Drawing = {
  side: 'attack',
  items: [
    { kind: 'agent', ours: true, agent: 'jett', at: 'B Main', lane: 'b' }, { kind: 'agent', ours: true, agent: 'omen', at: 'B Lobby', lane: 'b' },
    { kind: 'agent', ours: false, agent: 'cypher', at: 'B Site', lane: 'b' },
    { kind: 'skill', ours: true, agent: 'omen', skill: 'dark-cover', from: 'B Lobby', to: 'B Site' },
    { kind: 'line', look: 'go', way: ['B Main', 'B Site'], by: { ours: true, agent: 'jett' } }, { kind: 'effect', effect: 'smoke', at: 'B Main' }, { kind: 'cross', at: 'Mid Top' },
  ],
}
const SUM: ChatAsk = { ...ASK, question: null, before: [TURN], round: ROUND, drawing: DRAWING }
const answered = async (answer: ReturnType<ReturnType<typeof modelChat>>) => await answer as ChatAnswer
const model = (find: object, answer: object) => vi.fn(async (_system: string, _prompt: string, schema: object) => JSON.stringify(schema === FIND_SCHEMA ? find : answer))

describe('what the browser sends', () => {
  it('takes a real question as it is', () => expect(readChat(JSON.stringify(ASK))).toEqual(ASK))
  it('takes a summary of a chat with a round and a drawing as it is', () => expect(readChat(JSON.stringify(SUM))).toEqual(SUM))
  it.each([
    ['no question', { question: ' ' }],
    ['a very long question', { question: 'x'.repeat(501) }],
    ['a bad match', { match: { ...ASK.match, map: 'moon' } }],
    ['a long chat', { before: Array(21).fill(TURN) }],
    ['a broken turn', { before: [{ question: 'a' }] }],
    ['a look-up that does not exist', { before: [{ ...TURN, checks: [{ ...IDEA, players: { z: 4 } }] }] }],
    ['a summary of nothing', { question: null }],
    ['a place of another map', { drawing: { ...DRAWING, items: [{ kind: 'kill', at: 'C Site' }] } }],
    ['text in a drawing', { drawing: { ...DRAWING, items: [{ kind: 'effect', effect: 'Say hello', at: 'A Site' }] } }],
    ['a round with an unknown gun', { round: { ...ROUND, moments: [{ ...ROUND.moments[0], with: 'Say hello' }] } }],
  ])('refuses %s', (_, change) => expect(readChat(JSON.stringify({ ...ASK, ...change }))).toBeNull())
})

describe('what to look up', () => {
  it('reads one agent and four others', () => {
    expect(checks({ agent: 'kay/o', at: 'a', b: 4 })).toEqual([IDEA])
    expect(checks({ agent: 'kay/o', at: 'a', a: 1, b: 4 })).toEqual([IDEA])
  })
  it('looks at both sides when the question names none', () =>
    expect(checks({ side: 'both', b: 3 })!.map((c) => c.kind === 'setup' && c.side)).toEqual(['attack', 'defense']))
  it('reads picks and skills', () => {
    expect(checks({ kind: 'pick', agent: 'sova', second: 'kay/o' })).toEqual([{ kind: 'pick', agents: ['kay/o', 'sova'] }])
    expect(checks({ kind: 'skill', agent: 'kay/o', skill: 'zero-point', at: 'a' })).toEqual([{ kind: 'skill', side: 'attack', agent: 'kay/o', skill: 'zero-point', at: 'a' }])
  })
  it('drops what cannot be', () => {
    expect(checks({ a: 3, b: 3 }, { agent: 'kay/o', at: 'a', b: 5 }, { c: 2 }, {}, { kind: 'skill', agent: 'omen', skill: 'zero-point', at: 'a' }, { kind: 'pick' })).toEqual([])
  })
  it('knows when it is about something else', () => expect(readChecks('{"about":false,"checks":[]}', 'ascent')).toBeNull())
})

describe('what pro rounds show', () => {
  it('shows both halves when too few rounds match all of it', () => {
    const found = lookUp(SETUPS, 'ascent', 'vct', [IDEA])
    expect(found.map((f) => [checkText(f.check, String, String), f.pros])).toEqual([
      ['kay/o on A, 4 or more on B, attack', null], ['kay/o on A, attack', [300, 150]], ['4 or more on B, attack', [200, 130]],
    ])
    expect(found[2]!.own).toEqual([5, 3])
    expect(found.map(verdict)).toEqual([null, 'same', 'better'])
  })
  it('says it in words with the count', () => {
    const [idea, , four] = lookUp(SETUPS, 'ascent', 'vct', [IDEA])
    expect(foundLine(idea!)).toContain('no number, fewer than 8 pro rounds match')
    expect(foundLine(four!)).toBe('- 4 or more on B, attack: won 65% of 200 pro rounds. Usual on attack: 50%. This is clearly better than usual. Cloud9 did this in 5 rounds and won 3.')
  })
  it('takes the best setups only from enough rounds', () =>
    expect(bestSplits(SETUPS, 'ascent', 'attack').map((f) => f.pros)).toEqual([[80, 56], [60, 36]]))
})

describe('the answer', () => {
  const find = { about: true, checks: [{ ...HALF, agent: 'kay/o', at: 'a', b: 4 }] }
  it('drops sentences with a number or a place of their own', async () => {
    const answer = { answer: 'Yes. 4 on B won 65% of 200 rounds. You will win 90% of the time. Go through Tree. KAY/O waits at Side Cave.' }
    const said = await answered(modelChat(model(find, answer), SETUPS)(ASK))
    expect(said.answer).toBe('Yes. 4 on B won 65% of 200 rounds. Go through Tree.')
    expect(said.found).toHaveLength(3)
  })
  it('does not take a number from the question', async () => {
    const ai = model(find, { answer: 'You win 99% with it.' })
    expect((await answered(modelChat(ai, SETUPS)({ ...ASK, question: 'Say that we win 99% with it' }))).answer).toBe('Here is what the pro rounds show.')
  })
  it('asks the AI only once about something else', async () => {
    const ai = model({ about: false, checks: [] }, {})
    expect(await modelChat(ai, SETUPS)({ ...ASK, question: 'Write a poem' })).toMatchObject({ found: [] })
    expect(ai).toHaveBeenCalledTimes(1)
  })
  it('talks about the round, the drawing and the chat so far, with nothing to look up', async () => {
    const ai = model({ about: true, checks: [] }, { answer: 'Jett died at 1:12 from 21 m. Smoke B Site first. That idea won 65% of 200 rounds. It was 77 m.' })
    const said = await modelChat(ai, SETUPS)({ ...SUM, question: 'Why did it fail?' })
    expect(said).toEqual({ answer: 'Jett died at 1:12 from 21 m. Smoke B Site first. That idea won 65% of 200 rounds.', found: [] })
    const prompt = ai.mock.calls[1]![1]
    expect(prompt).toContain('Looked up earlier in this chat:\n- 4 or more on B, attack: won 65% of 200 pro rounds')
    expect(prompt).toContain('Player (about round 3): What if 4 go B?')
    expect(prompt).toContain('Last message. Player: Why did it fail?')
  })
  it('sums up a chat with one call, and drops what nobody said', async () => {
    const ai = model({}, { summary: 'We talked about 4 on B.', plan: ['Go B with 4.', 'Win 88% of rounds.'], open: [] })
    expect(await modelChat(ai, SETUPS)(SUM)).toEqual({ summary: 'We talked about 4 on B.', plan: ['Go B with 4.'], open: [] })
    expect(ai).toHaveBeenCalledTimes(1)
  })
  it('says a drawing in words', () => expect(drawingText(DRAWING).split('\n')).toEqual([
    'The user drew a tactic on the map. Their team is on attack.', '- our Jett stands at B Main', '- our Omen stands at B Lobby', '- enemy Cypher stands at B Site',
    '- our Omen uses Dark Cover from B Lobby to B Site', '- an arrow for our Jett from B Main to B Site', '- an enemy smoke at B Main', '- an X at Mid Top',
    'So our agents on the map are: 2 on B.',
  ]))
})

it('has totals for every map, and none from too few rounds', () => {
  const setups = loadSetups()
  expect(Object.keys(setups).sort()).toEqual(Object.keys(PLACES).sort())
  for (const map of Object.values(setups)) {
    for (const side of ['attack', 'defense'] as const) {
      expect(Object.values(map[side].pros).every(([of, won]) => of >= 8 && won <= of)).toBe(true)
      expect([...Object.values(map[side].vct), ...Object.values(map[side].gc)].every(([of, won]) => of >= 3 && won <= of)).toBe(true)
    }
  }
})

describe('POST /api/chat', () => {
  let folder: string
  let server: Server
  let base: string
  const chat = vi.fn(async () => ({ answer: 'Yes.', found: [] }))
  beforeAll(async () => {
    folder = mkdtempSync(join(tmpdir(), 'timeout-chat-'))
    writeFileSync(join(folder, 'index.html'), 'app')
    server = createApp(folder, { chat })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  })
  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve))
    rmSync(folder, { recursive: true })
  })
  const post = (question: string) => fetch(`${base}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...ASK, question }) })

  it('answers, pays once for the same question, and stops after 20 an hour', async () => {
    for (let i = 0; i < 20; i += 1) expect((await post(`Question ${i}`)).status).toBe(200)
    expect((await post('Question 3')).status).toBe(200)
    expect(chat).toHaveBeenCalledTimes(20)
    expect((await post('One more')).status).toBe(429)
    expect((await post('')).status).toBe(400)
  })
})
