/**
 * Pro teams: record, every roster they used and how they play.
 *
 * `teams.json` is built by `scripts/build_teams.py` from the hackathon's GRID
 * data. It holds totals per team only.
 */
import { LOW_SAMPLE_THRESHOLD } from '../types/tactics.ts'

export type League = 'vct' | 'gc'
export type StyleKey =
  | 'attack' | 'defense' | 'pistol' | 'firstblood' | 'fast' | 'late' | 'postplant' | 'retake' | 'clutch'

/** A league as it was held, such as Game Changers NA Split 1 2025. */
export interface LeagueRun {
  readonly name: string
  readonly league: string
  /** First and last match day in the data, as 2025-04-14. */
  readonly from: string
  readonly to: string
  readonly teams: number
  readonly played: number
}

/** Maps played and won on one map, against one opponent or in one league. */
export interface Tally<Id> {
  readonly id: Id
  readonly played: number
  /** Null when the roster played too few maps to split up. */
  readonly won: number | null
}

export interface TeamPlayer {
  readonly name: string
  /** Most played first. */
  readonly agents: readonly string[]
}

/** Five players who played together. */
export interface Roster {
  readonly players: readonly TeamPlayer[]
  readonly played: number
  readonly won: number
  readonly from: string
  readonly to: string
  /** Played the team's last map in the data. */
  readonly latest: boolean
  readonly maps: readonly Tally<string>[]
  /** Ids are team ids, since two teams can share a name. */
  readonly opponents: readonly (Tally<string> & { readonly name: string })[]
  /** Ids are places in `TeamsFile.leagues`. */
  readonly leagues: readonly Tally<number>[]
}

export interface TeamMap {
  readonly map: string
  readonly played: number
  readonly won: number
  /** The five agents picked most often, and how that five did. */
  readonly comp: readonly string[]
  readonly compPlayed: number
  readonly compWon: number
}

export interface Trait {
  readonly id: string
  readonly high: boolean
}

export interface Team {
  readonly id: string
  readonly name: string
  readonly league: string
  readonly played: number
  readonly won: number
  /** First and last month in the data, as 2025-08. */
  readonly from: string
  readonly to: string
  /** Most used first. */
  readonly rosters: readonly Roster[]
  /** Oldest first. Ids are places in `TeamsFile.leagues`. */
  readonly leagues: readonly Tally<number>[]
  readonly maps: readonly TeamMap[]
  readonly style: Readonly<Partial<Record<StyleKey, { readonly pct: number; readonly n: number }>>>
  readonly styleRounds: number
  /** Usual second of the plant, counted from round start. */
  readonly plantAt: number | null
  /** Clear differences from the league average, biggest first. */
  readonly traits: readonly Trait[]
}

export interface TeamsFile {
  readonly average: Readonly<Record<StyleKey, Readonly<Record<League, number>>>>
  /** Oldest first. */
  readonly leagues: readonly LeagueRun[]
  readonly teams: readonly Team[]
}

export async function loadTeams(): Promise<TeamsFile> {
  return (await import('./teams.json')).default
}

export const LEAGUES: readonly { readonly id: League; readonly name: string }[] = [
  { id: 'vct', name: 'VCT 2025' },
  { id: 'gc', name: 'Game Changers' },
]

/** Same rule as the Scout screen: Cloud9 and Cloud9 GC. */
export const isCloud9 = (team: Pick<Team, 'name'>) => /^Cloud9\b/.test(team.name)

export function winPct({ won, played }: { readonly won: number; readonly played: number }): number {
  return Math.round((100 * won) / played)
}

export function mapName(id: string): string {
  return id.charAt(0).toUpperCase() + id.slice(1)
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function monthText(month: string): string {
  const [year, m] = month.split('-')
  return `${MONTHS[Number(m) - 1]} ${year}`
}

export function monthsText(from: string, to: string): string {
  return from === to ? monthText(from) : `${monthText(from)} to ${monthText(to)}`
}

/** 2025-04-14 as 14 Apr 2025. */
export function dayText(day: string): string {
  return `${Number(day.slice(8))} ${monthText(day.slice(0, 7))}`
}

export function daysText({ from, to }: Pick<LeagueRun, 'from' | 'to'>): string {
  return from === to ? dayText(from) : `${dayText(from)} to ${dayText(to)}`
}

export interface TeamRecord {
  readonly team: Team
  readonly played: number
  readonly won: number
}

/** Teams with fewer maps are hidden until asked for, since their win rate says little. */
export const ENOUGH_MAPS = 10
/** A roster counts as recent when it played in the last months of its league's data. */
const RECENT_MONTHS = 3

/** Same rule as the rest of the app: no win rate from fewer maps, and a tag under LOW_SAMPLE_THRESHOLD. */
export const MIN_SAMPLE_MAPS = 3

export type TeamSort = 'rate' | 'recent' | 'maps'

export interface TeamFilter {
  readonly league: League | 'all'
  readonly tag: 'all' | 'cloud9' | 'other'
  /** Count only one map, or only one league by its place in `TeamsFile.leagues`. */
  readonly scope: { readonly map: string } | { readonly run: number } | null
  /** Lowest win rate to show, in percent. */
  readonly minRate: number
  readonly recentOnly: boolean
  readonly fewMaps: boolean
  readonly search: string
  readonly sort: TeamSort
}

export const ALL_TEAMS: TeamFilter = {
  league: 'all', tag: 'all', scope: null, minRate: 0, recentOnly: false, fewMaps: false, search: '', sort: 'rate',
}

/** First month that counts as recent, such as 2026-07. */
export function recentSince(teams: readonly Team[], league: League): string {
  const last = teams.filter((t) => t.league === league).reduce((max, t) => (t.to > max ? t.to : max), '')
  const [year, month] = last.split('-').map(Number) as [number, number]
  const first = year * 12 + month - RECENT_MONTHS
  return `${Math.floor(first / 12)}-${String((first % 12) + 1).padStart(2, '0')}`
}

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export function filterTeams(teams: readonly Team[], filter: TeamFilter): readonly TeamRecord[] {
  const { league, tag, scope, sort } = filter
  const since = { vct: recentSince(teams, 'vct'), gc: recentSince(teams, 'gc') }
  const search = plain(filter.search.trim())
  const rate = (r: TeamRecord) => r.won / r.played
  return teams
    .filter((t) => (league === 'all' || t.league === league)
      && (tag === 'all' || isCloud9(t) === (tag === 'cloud9'))
      && (filter.fewMaps || t.played >= ENOUGH_MAPS)
      && (!filter.recentOnly || t.to >= since[t.league as League])
      && plain(t.name).includes(search))
    .flatMap((team): TeamRecord[] => {
      if (scope === null) return [{ team, played: team.played, won: team.won }]
      const found = 'map' in scope
        ? team.maps.find((m) => m.map === scope.map)
        : team.leagues.find((l) => l.id === scope.run)
      return found === undefined ? [] : [{ team, played: found.played, won: found.won ?? 0 }]
    })
    .filter((r) => filter.minRate === 0 || (r.played >= MIN_SAMPLE_MAPS && 100 * rate(r) >= filter.minRate))
    .sort((a, b) => (sort === 'recent' ? b.team.to.localeCompare(a.team.to) : sort === 'maps' ? b.played - a.played : 0)
      || Number(a.played < MIN_SAMPLE_MAPS) - Number(b.played < MIN_SAMPLE_MAPS) || rate(b) - rate(a) || b.played - a.played)
}

export type RosterSort = 'used' | 'rate' | 'recent'


export function sortRosters(rosters: readonly Roster[], sort: RosterSort): readonly Roster[] {
  // Low samples come last, so a 1-0 roster is not the best one.
  const few = (r: Roster) => Number(r.played < LOW_SAMPLE_THRESHOLD)
  return [...rosters].sort((a, b) => (
    sort === 'rate' ? few(a) - few(b) || b.won / b.played - a.won / a.played
      : sort === 'recent' ? Number(b.latest) - Number(a.latest) || b.to.localeCompare(a.to)
        : 0
  ) || b.played - a.played)
}

export const STYLE_ROWS: readonly { readonly id: StyleKey; readonly label: string; readonly hint: string }[] = [
  { id: 'attack', label: 'Attack rounds won', hint: 'Rounds won on attack' },
  { id: 'defense', label: 'Defense rounds won', hint: 'Rounds won on defense' },
  { id: 'pistol', label: 'Pistol rounds won', hint: 'First round of each half' },
  { id: 'firstblood', label: 'Gets first kill', hint: 'Rounds where they get the first kill' },
  { id: 'fast', label: 'Fast plants', hint: 'Plants in the first 40 s' },
  { id: 'late', label: 'Late plants', hint: 'Plants in the last 30 s' },
  { id: 'postplant', label: 'Wins after plant', hint: 'Rounds won on attack once the bomb is planted' },
  { id: 'retake', label: 'Wins retakes', hint: 'Rounds won on defense once the bomb is planted' },
  { id: 'clutch', label: 'Wins clutches', hint: 'Rounds won with one player left' },
]

const TRAIT_WORDS: Readonly<Record<StyleKey, readonly [high: string, low: string]>> = {
  attack: ['Strong on attack', 'Weak on attack'],
  defense: ['Strong on defense', 'Weak on defense'],
  pistol: ['Wins more pistol rounds', 'Loses more pistol rounds'],
  firstblood: ['Gets the first kill more', 'Loses the first kill more'],
  fast: ['Fast: rushes to plant', 'Rarely plants fast'],
  late: ['Slow: waits, then plants late', 'Rarely waits to plant late'],
  postplant: ['Holds well after the plant', 'Loses more after the plant'],
  retake: ['Good at retakes', 'Weak at retakes'],
  clutch: ['Good in clutches', 'Weak in clutches'],
}

/** How a team plays, in a few short phrases. Fast and late plants tell one story, so only one shows. */
export function traitTexts(team: Team): readonly { readonly text: string; readonly kind: 'good' | 'bad' | 'pace' }[] {
  const pace = team.traits.filter((t) => t.id === 'fast' || t.id === 'late')
  const shownPace = pace.find((t) => t.high) ?? pace[0]
  return team.traits
    .filter((t) => !pace.includes(t) || t === shownPace)
    .map((t) => ({
      text: TRAIT_WORDS[t.id as StyleKey][t.high ? 0 : 1],
      kind: pace.includes(t) ? 'pace' : t.high ? 'good' : 'bad',
    }))
}
