import { describe, expect, it } from 'vitest'

import type { PlaceFinder } from '../lossFeed.ts'
import { isValorant, lineSplitter, measure, readMatches, readTable, roundReader } from '../lossFeed.ts'

// Everything here is made up. Real match data must never be copied into this repository.
const GAMES = `title,series_id,game_id,game_number,map,started_at,finished,winner_team_id,team1_id,team1_name,team1_score,team2_id,team2_name,team2_score,session_valid
val,1,g1,1,Ascent,2030-01-02T10:00:00Z,True,500,79,Cloud9,1,500,Sample Team A (2),2,True
val,1,g2,2,Bind,2030-01-02T12:00:00Z,True,79,79,Cloud9,13,500,Sample Team A (2),4,True
val,2,g3,1,Ascent,2030-01-01T10:00:00Z,True,600,500,Sample Team A,5,600,"Sample, Team B",13,True
val,3,g4,1,Ascent,2030-01-03T10:00:00Z,True,500,79,Cloud9,3,500,Sample Team A,13,False
lol,4,g5,1,Rift,2030-01-04T10:00:00Z,True,500,79,Cloud9,3,500,Sample Team A,13,True`
const AGENTS = ['Jett', 'Omen']
const ROSTERS = ['title,series_id,game_id,team_id,player_id,character_name,participation_status',
  ...[['g1', '79', 'c'], ['g1', '500', 'a'], ['g2', '79', 'c'], ['g2', '500', 'a'], ['g3', '500', 'a'], ['g3', '600', 'b']]
    .flatMap(([game, team, who]) => AGENTS.map((agent, i) => `val,1,${game},${team},${who}${i + 1},${agent},active`)),
  'val,1,g1,79,c9,Sova,substitute'].join('\n')
const SERIES = `series_id,event,stage
1,Sample Cup,Final
2,Sample Cup,Group
3,Sample Cup,Group`

const index = () => readMatches(readTable(GAMES, isValorant), readTable(ROSTERS, isValorant), readTable(SERIES))

const START = Date.parse('2030-01-02T10:00:00.000Z')
let clock = 0
/** One feed line, some seconds after the last one. */
function line(after: number, type: string, actor: object = {}, target: object = {}, attacker = '79'): string {
  clock += after
  const teams = ['79', '500'].map((id) => ({ id, side: id === attacker ? 'attacker' : 'defender', loadoutValue: id === '79' ? 20000 : 9000 }))
  return JSON.stringify({
    occurredAt: new Date(START + clock * 1000).toISOString(),
    events: [{ type, includesFullState: false, seriesState: { games: [{ id: 'g1', teams }] }, actor, target }],
  })
}
const at = (id: string, x: number) => ({ id, state: { game: { position: { x, y: 0 } } } })
const open = (attacker = '79') => [line(5, 'round-started-freezetime', {}, {}, attacker), line(30, 'round-ended-freezetime', {}, {}, attacker)]

const FEED = [
  // Won: first kill, then a plant that names only the team.
  ...open(), line(5, 'player-killed-player', { id: 'c1' }, at('a1', 0)), line(40, 'team-completed-plantBomb', { id: '79' }), line(10, 'team-won-round', { id: '79' }),
  // Lost within 15 seconds: both die on A.
  ...open(), line(4, 'player-killed-player', { id: 'a1' }, at('c1', 10)), line(4, 'player-killed-player', { id: 'a1' }, at('c2', 20)), line(1, 'team-won-round', { id: '500' }),
  // Lost on defense after a plant on B. The death after the end does not count.
  ...open('500'), line(5, 'player-killed-player', { id: 'a1' }, at('c1', 12)), line(20, 'player-completed-plantBomb', at('a1', 900)),
  line(9, 'team-won-round', { id: '500' }), line(2, 'player-killed-player', { id: 'a1' }, at('c2', 900)),
]
const FINDER: PlaceFinder = {
  gridToMap: [1, 0, 0, 0, 1, 0],
  places: [{ name: 'A Site', position: { x: 0, y: 0 } }, { name: 'B Main', position: { x: 890, y: 0 } }, { name: 'B Site', position: { x: 1000, y: 0 } }],
  areas: { names: ['A Site', 'B Main', 'B Site'], rows: [[1, 0, 445, 1, 500, 2, 55]], borders: '' },
  drawing: { offset: { x: 0, y: 0 }, scale: 1 },
}
const read = (lines: readonly string[]) => {
  const reader = roundReader(new Set(['g1']))
  lines.forEach(reader.line)
  return reader.rounds()
}

describe('the list of lost maps', () => {
  it('has only valid VALORANT maps that Cloud9 lost', () => {
    const { matches } = index()
    expect(matches.map((m) => m.id)).toEqual(['1-ascent'])
    expect(matches[0]).toMatchObject({
      date: '2030-01-02', score: [1, 2], series: [1, 1], event: 'Sample Cup', league: 'vct',
      against: { id: '500', name: 'Sample Team A' }, agents: ['jett', 'omen'], enemies: ['jett', 'omen'],
    })
  })

  it('finds another team that beat them, also with a comma in its name', () => {
    expect(index().matches[0]!.beatThem).toEqual([
      { team: 'Sample, Team B', against: 'Sample Team A', date: '2030-01-01', score: [13, 5], agents: ['jett', 'omen'] },
    ])
  })
})

describe('the event feed', () => {
  it('counts why a map was lost', () => {
    const { matches, lineups } = index()
    const detail = measure(matches[0]!, read(FEED), lineups.get('g1')!, FINDER)
    expect(detail.facts).toMatchObject({
      round: { attack: [1, 2], defense: [0, 1] },
      firstkill: { attack: [1, 2], defense: [0, 1] },
      ahead: { attack: [1, 1] }, behind: { attack: [0, 1], defense: [0, 1] },
      plant: { attack: [1, 2] }, postplant: { attack: [1, 1] },
      hold: { defense: [0, 1] }, retake: { defense: [0, 1] },
      clutch: { attack: [0, 1], defense: [0, 1] },
      gear: { attack: [1, 2], defense: [0, 1] },
    })
    expect(detail.streak).toBe(2)
    expect(detail.lostAt).toEqual({ start: 1, postplant: 1 })
    // A plant goes to a site, also when another place is closer.
    expect(detail.plants).toEqual({ b: [1, 1] })
    // One death at a place is not named; the one after the round's end is not counted.
    expect(detail.places).toEqual({ attack: [['A Site', 2, 1]], defense: [] })
    expect(detail.firstDown).toEqual(['jett', 2])
  })

  it('refuses a feed with a missing round instead of showing wrong numbers', () => {
    const { matches, lineups } = index()
    expect(() => measure(matches[0]!, read(FEED.slice(0, 5)), lineups.get('g1')!, FINDER)).toThrow()
  })

  it('joins lines and letters that are cut between two pieces', () => {
    const lines: string[] = []
    const split = lineSplitter((text) => lines.push(text))
    const bytes = new TextEncoder().encode('one\nLEVIATÁN\nlast')
    for (let i = 0; i < bytes.length; i += 1) split(bytes.subarray(i, i + 1))
    split(new Uint8Array(0), true)
    expect(lines).toEqual(['one', 'LEVIATÁN', 'last'])
  })
})
