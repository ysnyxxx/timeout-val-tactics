/**
 * Maps that Cloud9's teams lost: the score, why, and what to do about it.
 *
 * The hackathon's GRID data may not be copied into this repository. So the
 * matches are read from the hackathon's own repository while the app runs, by
 * `losses.worker.ts`. `losses.json` holds only totals over many matches, built
 * by `scripts/build_losses.py`.
 */
import type { Side } from '../types/tactics.ts'
import { INSUFFICIENT_DATA_THRESHOLD, LOW_SAMPLE_THRESHOLD } from '../types/tactics.ts'
import type { PlaceFinder } from './lossFeed.ts'
import type { Answer, Ask } from './losses.worker.ts'
import type { MapGeometry } from './maps/types.ts'
import type { AbilityFamily, MapTactics, Phase, Tactic } from './tactics.ts'
import { abilityFamily, agentName, makeMapTactics, MIN_RECOMMEND_USES, TACTIC_MAPS } from './tactics.ts'
import type { League } from './teams.ts'
import { mapName } from './teams.ts'

/** [how often it went well, how often it came up] */
export type Count = readonly [good: number, of: number]
type BySide = Readonly<Record<Side, Count>>

export type FactKey =
  | 'round' | 'pistol' | 'firstkill' | 'ahead' | 'behind' | 'plant' | 'postplant' | 'hold' | 'retake' | 'twoup' | 'clutch' | 'gear'
export type ReasonKey = Exclude<FactKey, 'round'>
export type Facts = Readonly<Partial<Record<FactKey, BySide>>>
export type LostAt = 'start' | 'mid' | 'late' | 'postplant'

export interface MapResult {
  readonly team: string
  readonly against: string
  readonly date: string
  readonly score: Count
  readonly agents: readonly string[]
}

/** One lost map: who, when and the score. */
export interface Match {
  readonly id: string
  readonly seriesId: string
  readonly gameId: string
  /** '79' is Cloud9, '3429' is Cloud9 GC. */
  readonly team: string
  readonly league: League
  readonly event: string
  readonly stage: string
  readonly date: string
  readonly map: string
  readonly against: { readonly id: string; readonly name: string }
  /** Rounds won by Cloud9, then by the other team. */
  readonly score: Count
  /** Maps won in the match, in the same order. */
  readonly series: Count
  readonly agents: readonly string[]
  readonly enemies: readonly string[]
  /** Cloud9's latest wins on this map. */
  readonly ourWins: readonly MapResult[]
  /** Other teams that beat this opponent on this map, latest first. */
  readonly beatThem: readonly MapResult[]
}

/** What the rounds of one lost map add up to. */
export interface Detail {
  readonly facts: Facts
  /** Most rounds lost in a row. */
  readonly streak: number
  readonly lostAt: Readonly<Partial<Record<LostAt, number>>>
  /** Enemy plants per site: how many, and how many of those rounds were lost. A few plants have no known site. */
  readonly plants: Readonly<Record<string, readonly [planted: number, lost: number]>>
  /** Where Cloud9 players died, most first, and how often as the first of the round. */
  readonly places: Readonly<Record<Side, readonly (readonly [place: string, deaths: number, first: number])[]>>
  /** The agent that died first most, and how often. */
  readonly firstDown: readonly [agent: string, times: number] | null
}

export type Loss = Match & Detail

export interface LossesFile {
  /** How often each thing goes well for all teams of a league. */
  readonly usual: Readonly<Record<League, Readonly<Partial<Record<FactKey, Readonly<Record<Side, number>>>>>>>
  /** How much more often a round is won when this goes well. */
  readonly worth: Readonly<Record<League, Readonly<Partial<Record<FactKey, number>>>>>
  readonly source: Readonly<Record<League, { readonly maps: number }>>
  /** Team id -> all its lost maps added up. */
  readonly teams: Readonly<Record<string, { readonly maps: number; readonly facts: Facts }>>
}

export const OWN_TEAMS = [{ id: '79', name: 'Cloud9' }, { id: '3429', name: 'Cloud9 GC' }] as const

export async function loadLosses(): Promise<LossesFile> {
  return (await import('./losses.json')).default as unknown as LossesFile
}

let worker: Worker | null = null
let asked = 0

/** Asks the worker that reads the hackathon's match files. */
function ask<T>(question: { readonly kind: 'matches' } | { readonly kind: 'detail'; readonly matchId: string; readonly finder: PlaceFinder }, onShare?: (share: number) => void): Promise<T> {
  worker ??= new Worker(new URL('./losses.worker.ts', import.meta.url), { type: 'module' })
  const to = worker
  const id = asked++
  return new Promise((resolve, reject) => {
    const stop = () => {
      to.removeEventListener('message', onAnswer)
      to.removeEventListener('error', onError)
    }
    const onAnswer = ({ data }: MessageEvent<Answer>) => {
      if (data.id !== id) return
      if (data.kind === 'progress') return onShare?.(data.share)
      stop()
      if (data.kind === 'done') resolve(data.result as T)
      else reject(new Error('The match data did not load'))
    }
    const onError = () => {
      stop()
      // A worker that never started can't answer, so the next question starts a new one.
      worker = null
      reject(new Error('The match reader did not start'))
    }
    to.addEventListener('message', onAnswer)
    to.addEventListener('error', onError)
    to.postMessage({ ...question, id } satisfies Ask)
  })
}

/** Cloud9's lost maps, latest first. */
export const loadMatches = () => ask<readonly Match[]>({ kind: 'matches' })

/** Reads one match, which takes a few seconds. A second call stops the first one. */
export async function loadLoss(match: Match, map: MapTactics, onShare: (share: number) => void): Promise<Loss> {
  const finder = { gridToMap: map.geometry.gridToMap, places: map.places.map(({ name, position }) => ({ name, position })) }
  return { ...match, ...await ask<Detail>({ kind: 'detail', matchId: match.id, finder }, onShare) }
}

const DRAWINGS: Readonly<Record<string, () => Promise<MapGeometry>>> = {
  fracture: async () => (await import('./maps/fractureGeometry.ts')).FRACTURE_GEOMETRY,
  icebox: async () => (await import('./maps/iceboxGeometry.ts')).ICEBOX_GEOMETRY,
  pearl: async () => (await import('./maps/pearlGeometry.ts')).PEARL_GEOMETRY,
  split: async () => (await import('./maps/splitGeometry.ts')).SPLIT_GEOMETRY,
  summit: async () => (await import('./maps/summitGeometry.ts')).SUMMIT_GEOMETRY,
}

/** The map a loss was played on. Maps without pro tactics come with an empty list of them. */
export async function loadLossMap(id: string): Promise<MapTactics> {
  const known = TACTIC_MAPS.find((m) => m.id === id)?.load
  if (known !== undefined && known !== null) return known()
  const [geometry, places] = await Promise.all([DRAWINGS[id]!(), import('./maps/places.json')])
  return makeMapTactics(
    id, mapName(id),
    { source: { rounds: 0, matches: 0, events: [] }, places: (places.default as Readonly<Record<string, Parameters<typeof makeMapTactics>[2]['places']>>)[id]!, baselines: {}, spots: [] },
    geometry, { maps: 0, lineups: [], positions: { attack: {}, defense: {} } },
  )
}

interface ReasonInfo {
  readonly title: string
  /** Put after "8 of 23", such as "rounds with the first kill". */
  readonly counts: string
  readonly good: string
  readonly steps: readonly string[]
  /** Pro skills that help: when in the round, and what kind. */
  readonly help: { readonly phase: Phase; readonly kinds: readonly AbilityFamily[] } | null
}

export const REASONS: Readonly<Record<ReasonKey, ReasonInfo>> = {
  pistol: {
    title: 'Lost the opening rounds', counts: 'opening rounds won (first 2 of each half)', good: 'Won the opening rounds',
    steps: ['Learn one pistol plan for each side, and use it every time.', 'After a lost pistol, save together. Do not split into small buys.'],
    help: { phase: 'start', kinds: ['flash', 'recon', 'smoke'] },
  },
  firstkill: {
    title: 'Lost the first fight', counts: 'rounds with the first kill', good: 'Got the first kill',
    steps: ['Flash or scan before the first peek.', 'Peek in twos, so a death is traded right away.'],
    help: { phase: 'start', kinds: ['flash', 'recon', 'smoke'] },
  },
  ahead: {
    title: 'Lost rounds after the first kill', counts: 'rounds won after getting the first kill', good: 'Used the first kill well',
    steps: ['After the first kill, stop and group up. Let them come to you.', 'Do not look for a second fight alone.'],
    help: { phase: 'firstblood', kinds: ['flash', 'recon', 'smoke', 'trap'] },
  },
  behind: {
    title: 'No way back when a player was down', counts: 'rounds won after losing the first player', good: 'Came back when a player was down',
    steps: ['When one player is down, take the next fight with two players and a flash.', 'Agree before the round where the four who are left meet.'],
    help: { phase: 'firstblood', kinds: ['flash', 'recon', 'smoke'] },
  },
  plant: {
    title: 'Could not get onto the site', counts: 'attack rounds with a plant', good: 'Got onto the site',
    steps: ['Keep two smokes and a flash for the site. Do not spend them early.', 'Go in by 0:40, so there is time for a second try.'],
    help: { phase: 'mid', kinds: ['smoke', 'flash', 'wall'] },
  },
  postplant: {
    title: 'Lost the bomb after the plant', counts: 'rounds won after the plant', good: 'Held the bomb after the plant',
    steps: ['Plant where two players can see the bomb from far away.', 'Keep one skill to stop the defuse.'],
    help: { phase: 'postplant', kinds: ['damage', 'smoke', 'wall', 'control'] },
  },
  hold: {
    title: 'Let them plant too often', counts: 'defense rounds without a plant', good: 'Kept them off the site',
    steps: ['Slow the push first: trap, smoke or fire at the entrance.', 'Change the setup after two lost rounds on the same site.'],
    help: { phase: 'setup', kinds: ['trap', 'wall', 'control'] },
  },
  retake: {
    title: 'Could not take the site back', counts: 'rounds won after they planted', good: 'Took the site back',
    steps: ['Wait for each other and go in from two sides at once.', 'Save a flash and a smoke for the retake.'],
    help: { phase: 'postplant', kinds: ['flash', 'smoke', 'recon'] },
  },
  twoup: {
    title: 'Gave away rounds with 2 more players', counts: 'rounds won with 2 or more extra players', good: 'Closed rounds with extra players',
    steps: ['With two extra players, nobody fights alone.', 'Hold two angles that cover each other and let the time run.'],
    help: null,
  },
  clutch: {
    title: 'Lost the last player rounds', counts: 'rounds won with one player left', good: 'Won rounds with one player left',
    steps: ['Keep one skill for the last player.', 'Teammates who are out give one short call each, then stay quiet.'],
    help: { phase: 'clutch', kinds: ['smoke', 'flash', 'recon', 'damage'] },
  },
  gear: {
    title: 'Lost with better guns', counts: 'rounds won with clearly better guns', good: 'Used better guns well',
    steps: ['Against cheap guns, keep your distance. They win close fights.', 'Clear corners in twos and do not rush.'],
    help: null,
  },
}

export interface Reason {
  readonly key: ReasonKey
  readonly count: Count
  /** How often it would go well for a usual team of the league. */
  readonly usual: number
  /** Rounds it cost, against that usual team. Below 0 it won rounds. */
  readonly cost: number
  /** The side where it cost most. */
  readonly side: Side
}

const SIDES: readonly Side[] = ['attack', 'defense']
const NONE: Count = [0, 0]

/** Both sides together. */
export function total(facts: Facts, key: FactKey): Count {
  const by = facts[key]
  return by === undefined ? NONE : [by.attack[0] + by.defense[0], by.attack[1] + by.defense[1]]
}

/** Everything that can be counted, the most costly first. */
export function reasons(file: LossesFile, league: League, facts: Facts): readonly Reason[] {
  return (Object.keys(REASONS) as ReasonKey[])
    .filter((key) => total(facts, key)[1] > 0)
    .map((key): Reason => {
      const count = total(facts, key)
      const missed = (side: Side) => file.usual[league][key]![side] * facts[key]![side][1] - facts[key]![side][0]
      const worth = file.worth[league][key] ?? 1
      return {
        key, count,
        usual: SIDES.reduce((sum, side) => sum + file.usual[league][key]![side] * facts[key]![side][1], 0),
        cost: (missed('attack') + missed('defense')) * worth,
        side: missed('attack') > missed('defense') ? 'attack' : 'defense',
      }
    })
    .sort((a, b) => b.cost - a.cost)
}

/** From this many rounds on, a difference is worth telling. */
export const MIN_COST = 0.8
const MOST_REASONS = 4

/** Low sample: shown, but marked. The same limit as in the reaction model. */
export const isLowSample = (reason: Reason) => reason.count[1] < LOW_SAMPLE_THRESHOLD

export const costly = (all: readonly Reason[]) => all.filter((r) => r.cost >= MIN_COST && r.count[1] >= INSUFFICIENT_DATA_THRESHOLD).slice(0, MOST_REASONS)
export const helpful = (all: readonly Reason[]) => all.filter((r) => r.cost <= -MIN_COST && r.count[1] >= INSUFFICIENT_DATA_THRESHOLD).reverse().slice(0, 2)

/** The site where enemy plants cost the most rounds, such as 'b'. Null when the site of many plants is not known. */
export function weakSite(loss: Loss): string | null {
  const known = Object.values(loss.plants).reduce((sum, [planted]) => sum + planted, 0)
  if (known < 0.75 * total(loss.facts, 'retake')[1]) return null
  return Object.entries(loss.plants).sort((a, b) => b[1][1] - a[1][1] || b[1][0] - a[1][0])[0]?.[0] ?? null
}

/** The place where Cloud9 lost the first player most on a side, when it happened more than once. */
export function firstDeathPlace(loss: Loss, side: Side): readonly [place: string, times: number] | null {
  const top = [...loss.places[side]].sort((a, b) => b[2] - a[2])[0]
  return top === undefined || top[2] < 2 ? null : [top[0], top[2]]
}

/** What the numbers of this one map add to a reason, or null. */
export function detail(loss: Loss, { key, side }: Reason): string | null {
  if (key === 'firstkill' || key === 'behind') {
    const place = firstDeathPlace(loss, side)
    const agent = loss.firstDown
    if (place !== null) return `On ${side}, the first player died at ${place[0]} ${place[1]} times.`
    return agent === null ? null : `${agentName(agent[0])} died first most, ${agent[1]} times.`
  }
  if (key === 'hold' || key === 'retake') {
    const site = weakSite(loss)
    if (site === null) return null
    const [planted, lost] = loss.plants[site]!
    return `${loss.against.name} planted on ${site.toUpperCase()} ${times(planted)} and won ${lost} of those rounds.`
  }
  if (key === 'postplant') {
    const top = loss.places.attack[0]
    return top === undefined ? null : `On attack, most players died at ${top[0]}: ${top[1]}.`
  }
  return null
}

const times = (n: number) => (n === 1 ? 'once' : `${n} times`)

const MOST_SPOTS = 2

/** Pro spots that answer a reason, on Cloud9's side. Agents Cloud9 had on that map come first. */
export function proHelp(map: MapTactics, loss: Loss, reason: Reason): readonly Tactic[] {
  const { help } = REASONS[reason.key]
  if (help === null) return []
  const site = reason.key === 'hold' || reason.key === 'retake' ? weakSite(loss)
    : reason.key === 'firstkill' ? (map.places.find((p) => p.name === firstDeathPlace(loss, reason.side)?.[0])?.site ?? null) : null
  const uses = (t: Tactic) => t.when[help.phase] ?? 0
  const found = map.spots
    .filter((t) => t.side === reason.side && help.kinds.includes(abilityFamily(t.ability)) && uses(t) >= MIN_RECOMMEND_USES)
    .filter((t) => site === null || t.site === site)
    .sort((a, b) => Number(loss.agents.includes(b.agent)) - Number(loss.agents.includes(a.agent)) || uses(b) - uses(a))
  return found.filter((t, i) => found.findIndex((o) => o.agent === t.agent) === i).slice(0, MOST_SPOTS)
}

/** The side that went worse than usual by the most rounds. */
function worseSide(file: LossesFile, loss: Loss): Side {
  const missed = (side: Side) => file.usual[loss.league].round![side] * loss.facts.round![side][1] - loss.facts.round![side][0]
  return missed('attack') > missed('defense') ? 'attack' : 'defense'
}

/** The side to look at first: where the most costly reason hurt most. */
export const sideOf = (file: LossesFile, loss: Loss): Side =>
  costly(reasons(file, loss.league, loss.facts))[0]?.side ?? worseSide(file, loss)

/** '2025-08-30' as '30 Aug 2025'. */
export function dayText(date: string): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number]
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
}
