import { beforeAll, describe, expect, it } from 'vitest'

import { factText, proText } from '../../coach/facts.ts'
import { readAsk } from '../../../server/coach.ts'
import type { CoachFile } from '../coach.ts'
import { PLACES } from '../../coach/places.ts'
import { AGENT_SKILLS } from '../agentSkills.ts'
import { loadMap, MAP_IDS } from '../allMaps.ts'
import { askOf, coachOf, loadCoach, placesOf } from '../coach.ts'
import type { Death, RoundStory } from '../deaths.ts'
import type { Loss, LossesFile } from '../losses.ts'
import { loadLosses } from '../losses.ts'
import type { MapTactics } from '../tactics.ts'

let file: LossesFile
let pros: CoachFile
let map: MapTactics
beforeAll(async () => {
  [file, pros, map] = await Promise.all([loadLosses(), loadCoach(), loadMap('ascent')])
})

/** A made-up loss. */
const LOSS: Loss = {
  id: '1-ascent', seriesId: '1', gameId: 'g1', team: '79', league: 'vct', event: 'Sample Cup', stage: 'Final', date: '2030-01-02', map: 'ascent',
  against: { id: '500', name: 'Sample Team A' }, score: [6, 13], series: [0, 2],
  agents: ['jett', 'omen', 'sova', 'killjoy', 'kay/o'], enemies: ['jett', 'omen', 'sova', 'killjoy', 'kay/o'], ourWins: [], beatThem: [],
  facts: { round: { attack: [5, 12], defense: [1, 7] }, retake: { attack: [0, 0], defense: [0, 7] } },
  streak: 5, lostAt: {}, plants: {}, places: { attack: [], defense: [] }, firstDown: null, rounds: [], seen: [{ retake: false }, { retake: true }],
  habits: { traded: [2, 60], reply: [16, 60], helped: [2, 60], skillhit: [20, 60], operator: [0, 5], plantalive: [2, 9], siteleft: [0, 0] },
}

it('holds only totals of many maps', () => {
  for (const league of Object.values(pros)) {
    expect(league.maps).toBeGreaterThan(300)
    for (const habit of Object.values(league.habits)) expect(habit.of).toBeGreaterThan(1000)
  }
})

it('gives the server the same places as the maps', async () => {
  for (const [i, { areas }] of (await Promise.all(MAP_IDS.map(loadMap))).entries()) {
    expect([...PLACES[MAP_IDS[i]!]!].sort()).toEqual([...areas.names].sort())
  }
  expect(Object.keys(AGENT_SKILLS)).toEqual(expect.arrayContaining(LOSS.agents as string[]))
})

describe('where it went wrong', () => {
  const death = (place: string, more: Partial<Death> = {}): Death => {
    const who = { id: 'c1', agent: 'jett', name: 'Sample One', ours: true, at: null, place }
    return {
      id: place, time: 10, who, killer: { ...who, id: 'a1', ours: false }, with: 'vandal', head: false, far: 10, alive: [5, 5],
      traded: null, hurt: [], helped: [], bySkill: false, used: [], back: 0, ...more,
    }
  }
  const round = (number: number, deaths: Death[], more: Partial<RoundStory> = {}): RoundStory => ({
    number, side: 'attack', won: false, how: null, length: 60, planted: null, site: null, skills: { ours: [], theirs: [] }, deaths, aliveAtPlant: null, ...more,
  })
  const places = (key: Parameters<typeof placesOf>[1], rounds: RoundStory[], seen: Loss['seen'] = []) =>
    placesOf({ ...LOSS, rounds, seen }, key).map((w) => `${w.place} ${w.side} ${w.times}`)

  it('counts only deaths that show the habit, and leaves out what is rare', () => {
    const op = { with: 'operator' }
    const rounds = [1, 2, 3].map((n) => round(n, [death('A Main', op), death('Tree')])).concat(round(4, [death('Market', op)], { side: 'defense' }))
    expect(places('operator', rounds)).toEqual(['A Main attack 3'])
  })
  it('counts deaths after the plant for a lost bomb', () => {
    const rounds = [1, 2, 3].map((n) => round(n, [death('A Main'), death('A Site', { time: 40 })], { planted: 30 }))
    expect(places('postplant', rounds, rounds.map(() => ({ postplant: false })))).toEqual(['A Site attack 3'])
    expect(places('postplant', rounds, rounds.map(() => ({ postplant: true })))).toEqual([])
  })
  it('counts the sites they planted on', () => {
    const rounds = [1, 2, 3].map((n) => round(n, [], { side: 'defense', planted: 30, site: 'b' }))
    expect(places('hold', rounds)).toEqual(['B Site defense 3'])
  })
})

describe('the coach', () => {
  it('works on what was clearly worse than usual', () => {
    const { fix, keep } = coachOf(file, pros, LOSS, map)
    expect(fix.map((a) => a.fact.key)).toEqual(['retake', 'skillhit', 'traded', 'plantalive'])
    // Close to usual, or seen too rarely.
    expect(fix.concat(keep).map((a) => a.fact.key)).not.toEqual(expect.arrayContaining(['reply']))
    expect(keep.map((a) => a.fact.key)).toEqual(['helped'])
    expect(fix[0]!.rounds).toEqual([1])
  })

  it('says the count, the usual share and what pro rounds show', () => {
    const traded = coachOf(file, pros, LOSS, map).fix.find((a) => a.fact.key === 'traded')!.fact
    expect(factText(traded)).toMatch(/^2 of 60 deaths traded within 5 seconds\. Usual: \d\d%\.$/)
    expect(proText(traded)).toMatch(/^Teams of this league won \d\d% of rounds when they traded their first death, and \d\d% when they did not \(from [\d,]+ rounds\)\.$/)
  })

  it('asks the AI with totals only, in a form the server takes', () => {
    const text = JSON.stringify(askOf(LOSS, coachOf(file, pros, LOSS, map)))
    expect(readAsk(text)).toEqual(JSON.parse(text))
    expect(text).not.toMatch(/Sample|2030|g1/)
  })
})
