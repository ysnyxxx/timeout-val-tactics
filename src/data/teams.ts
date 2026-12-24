/**
 * Pro teams: record, line-up and how they play.
 *
 * `teams.json` is built by `scripts/build_teams.py` from the hackathon's GRID
 * data. It holds totals per team only.
 */
export type League = 'vct' | 'gc'
export type StyleKey =
  | 'attack' | 'defense' | 'pistol' | 'firstblood' | 'fast' | 'late' | 'postplant' | 'retake' | 'clutch'

export interface TeamPlayer {
  readonly name: string
  readonly maps: number
  /** Most played first. */
  readonly agents: readonly string[]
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
  readonly roster: readonly TeamPlayer[]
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
  readonly styleMaps: readonly string[]
  readonly teams: readonly Team[]
}

export async function loadTeams(): Promise<TeamsFile> {
  return (await import('./teams.json')).default
}

export const LEAGUES: readonly { readonly id: League; readonly name: string }[] = [
  { id: 'vct', name: 'VCT 2025' },
  { id: 'gc', name: 'Game Changers' },
]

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

export interface TeamRecord {
  readonly team: Team
  readonly played: number
  readonly won: number
}

/** Teams of a league, best win rate first, on every map or just one. */
export function rankTeams(teams: readonly Team[], league: League, map: string | null): readonly TeamRecord[] {
  return teams
    .filter((team) => team.league === league)
    .flatMap((team) => {
      const record = map === null ? team : team.maps.find((m) => m.map === map)
      return record === undefined ? [] : [{ team, played: record.played, won: record.won }]
    })
    .sort((a, b) => b.won / b.played - a.won / a.played || b.played - a.played)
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
