import { beforeAll, describe, expect, it } from 'vitest'

import { factText, proText } from '../../coach/facts.ts'
import { readAsk } from '../../../server/coach.ts'
import type { CoachFile } from '../coach.ts'
import { askOf, coachOf, loadCoach } from '../coach.ts'
import type { Loss, LossesFile } from '../losses.ts'
import { loadLosses } from '../losses.ts'

let file: LossesFile
let pros: CoachFile
beforeAll(async () => {
  [file, pros] = await Promise.all([loadLosses(), loadCoach()])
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

describe('the coach', () => {
  it('works on what was clearly worse than usual', () => {
    const { fix, keep } = coachOf(file, pros, LOSS)
    expect(fix.map((a) => a.fact.key)).toEqual(['retake', 'skillhit', 'traded', 'plantalive'])
    // Close to usual, or seen too rarely.
    expect(fix.concat(keep).map((a) => a.fact.key)).not.toEqual(expect.arrayContaining(['reply']))
    expect(keep.map((a) => a.fact.key)).toEqual(['helped'])
    expect(fix[0]!.rounds).toEqual([1])
  })

  it('says the count, the usual share and what pro rounds show', () => {
    const traded = coachOf(file, pros, LOSS).fix.find((a) => a.fact.key === 'traded')!.fact
    expect(factText(traded)).toMatch(/^2 of 60 deaths traded within 5 seconds\. Usual: \d\d%\.$/)
    expect(proText(traded)).toMatch(/^Teams of this league won \d\d% of rounds when they traded their first death, and \d\d% when they did not \(from [\d,]+ rounds\)\.$/)
  })

  it('asks the AI with totals only, in a form the server takes', () => {
    const text = JSON.stringify(askOf(LOSS, coachOf(file, pros, LOSS)))
    expect(readAsk(text)).toEqual(JSON.parse(text))
    expect(text).not.toMatch(/Sample|2030|g1/)
  })
})
