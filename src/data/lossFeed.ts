/**
 * Reads Cloud9's lost maps out of the hackathon's own data files.
 *
 * The data may not be copied into this repository, so `losses.worker.ts` fetches
 * these files from the hackathon's repository while the app runs. This file only
 * turns their text into numbers. `scripts/build_losses.py` counts the same way
 * for all teams, so a change here belongs there too.
 */
import type { Side } from '../types/tactics.ts'
import type { Count, Detail, FactKey, LostAt, MapResult, Match } from './losses.ts'
import type { MapAreas } from './mapAreas.ts'
import { placeAt } from './mapAreas.ts'
import type { MapGeometry } from './maps/types.ts'
import { deathCounts, storyOf } from './deaths.ts'

const CLOUD9 = ['79', '3429']
/** Where round start ends and time end begins, as in build_tactics.py. */
const FAST_MS = 15_000
const LATE_MS = 70_000
/** Credits of gear that count as clearly better guns. */
const MORE_GEAR = 5000
/** A place or an agent is named only from this many deaths on. */
const MIN_SEEN = 2
const MOST_RESULTS = 3
const PISTOL_ROUNDS = [0, 1, 12, 13]

type Row = Readonly<Record<string, string>>

function cells(line: string): string[] {
  if (!line.includes('"')) return line.split(',')
  return [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map((m) => m[1]?.replaceAll('""', '"') ?? m[2]!)
}

/** Rows of a CSV file, by column name. `keep` drops lines before they are split, which is much faster. */
export function readTable(text: string, keep: (line: string) => boolean = () => true): readonly Row[] {
  const [head, ...lines] = text.split(/\r?\n/)
  const names = cells(head!)
  return lines.filter((line) => line !== '' && keep(line)).map((line) => {
    const values = cells(line)
    return Object.fromEntries(names.map((name, i) => [name, values[i] ?? '']))
  })
}

export const isValorant = (line: string) => line.startsWith('val,')

export interface MatchIndex {
  /** Cloud9's lost maps, latest first. */
  readonly matches: readonly Match[]
  /** Game id -> team id -> player id -> agent. */
  readonly lineups: ReadonlyMap<string, Lineups>
}
export type Lineups = Readonly<Record<string, Readonly<Record<string, string>>>>

/** The list of lost maps, from meta/games.csv, meta/rosters.csv and val/series.csv. */
export function readMatches(games: readonly Row[], rosters: readonly Row[], series: readonly Row[]): MatchIndex {
  const events = new Map(series.map((s) => [s.series_id!, s]))
  const played = games.filter((g) => g.session_valid === 'True' && g.finished === 'True' && g.winner_team_id !== '')
  const lineups = new Map<string, Record<string, Record<string, string>>>(played.map((g) => [g.game_id!, {}]))
  for (const r of rosters) {
    const game = lineups.get(r.game_id!)
    if (game === undefined || r.participation_status !== 'active') continue
    const team = (game[r.team_id!] ??= {})
    team[r.player_id!] = r.character_name!.toLowerCase()
  }

  const league = (g: Row) => (events.get(g.series_id!)!.event!.includes('Game Changers') ? 'gc' : 'vct')
  const teams = (g: Row) => [g.team1_id!, g.team2_id!]
  const other = (g: Row, team: string) => teams(g).find((t) => t !== team)!
  // GRID adds a number to names that it has more than once, such as "LOUD (2)".
  const name = (g: Row, team: string) => (team === g.team1_id ? g.team1_name! : g.team2_name!).replace(/ \(\d+\)$/, '')
  const score = (g: Row, team: string): Count => {
    const [one, two] = [Number(g.team1_score), Number(g.team2_score)]
    return team === g.team1_id ? [one, two] : [two, one]
  }
  const agents = (g: Row, team: string) => Object.values(lineups.get(g.game_id!)![team] ?? {}).sort()
  const result = (g: Row, team: string): MapResult => ({
    team: name(g, team), against: name(g, other(g, team)), date: g.started_at!.slice(0, 10), score: score(g, team), agents: agents(g, team),
  })

  const matches = played.flatMap((g) => teams(g).filter((t) => CLOUD9.includes(t) && g.winner_team_id !== t).map((team): Match => {
    const enemy = other(g, team)
    const map = g.map!.toLowerCase()
    const inSeries = played.filter((x) => x.series_id === g.series_id)
    const sameMap = played
      .filter((x) => x.map === g.map && x !== g && league(x) === league(g))
      .sort((a, b) => b.started_at!.localeCompare(a.started_at!))
    return {
      id: `${g.series_id}-${map}`, seriesId: g.series_id!, gameId: g.game_id!, team, league: league(g),
      event: events.get(g.series_id!)!.event!, stage: events.get(g.series_id!)!.stage!, date: g.started_at!.slice(0, 10), map,
      against: { id: enemy, name: name(g, enemy) }, score: score(g, team),
      series: [inSeries.filter((x) => x.winner_team_id === team).length, inSeries.filter((x) => x.winner_team_id === enemy).length],
      agents: agents(g, team), enemies: agents(g, enemy),
      ourWins: sameMap.filter((x) => x.winner_team_id === team).slice(0, MOST_RESULTS).map((x) => result(x, team)),
      beatThem: sameMap.filter((x) => teams(x).includes(enemy) && x.winner_team_id !== enemy && x.winner_team_id !== team)
        .slice(0, MOST_RESULTS).map((x) => result(x, x.winner_team_id!)),
    }
  }))
  return { matches: matches.sort((a, b) => b.date.localeCompare(a.date)), lineups }
}

export interface Spot { readonly x: number; readonly y: number }

export interface Round {
  readonly gameId: string
  /** Team id -> attacker or defender. */
  readonly sides: Readonly<Record<string, string | undefined>>
  /** When the round went live and was decided, in ms. */
  live: number | null
  end: number | null
  winner: string | null
  plant: { readonly at: Spot | null; readonly time: number } | null
  gear: Readonly<Record<string, number | undefined>> | null
  /** How it was won, such as "bombDefused". */
  how: string | null
  readonly kills: Kill[]
  readonly hits: Hit[]
  readonly casts: Cast[]
  readonly revives: { readonly time: number; readonly player: string }[]
  /** Player id -> name in the game. */
  readonly names: Record<string, string>
}

export interface Kill {
  readonly time: number
  readonly player: string
  readonly at: Spot | null
  /** Null when nobody else did it, such as a fall. */
  readonly by: string | null
  readonly byAt: Spot | null
  /** Null for a kill with a skill. */
  readonly gun: string | null
  readonly helpers: readonly string[]
}

/** Damage to one player. `with` is a gun or a skill. */
export interface Hit {
  readonly time: number
  readonly player: string
  readonly by: string
  readonly with: string
  readonly amount: number
  readonly head: boolean
  /** Where the other player stood. */
  readonly at: Spot | null
}

export interface Cast { readonly time: number; readonly by: string; readonly skill: string; readonly at: Spot | null }

interface FeedTeam { readonly id: string; readonly side?: string; readonly loadoutValue?: number }
interface FeedGame { readonly id: string; readonly started?: boolean; readonly finished?: boolean; readonly teams: readonly FeedTeam[] }
interface FeedActor {
  readonly id: string
  readonly state?: { readonly name?: string; readonly game?: { readonly position?: Spot } }
  /** What this event changed. */
  readonly stateDelta?: { readonly round?: FeedChange }
}
interface FeedChange {
  readonly winType?: string
  readonly weaponKills?: Readonly<Record<string, number>>
  readonly killAssistsReceivedFromPlayer?: readonly { readonly playerId: string }[]
  readonly damageDealtSources?: readonly { readonly source: { readonly name: string }; readonly damageAmount: number }[]
  readonly damageDealtTargets?: readonly { readonly target: { readonly name: string } }[]
}
interface FeedEvent {
  readonly type: string
  readonly includesFullState: boolean
  readonly seriesState?: { readonly games?: readonly FeedGame[] }
  readonly actor: FeedActor
  readonly target: FeedActor
}

/** Only lines that name one of these events are parsed. */
const WANTED = /round-started-freezetime|round-ended-freezetime|team-won-round|killed-player|damaged-player|used-ability|revived-player|completed-plantBomb/

const spot = (who: FeedActor): Spot | null => who.state?.game?.position ?? null
const byTeam = <T>(game: FeedGame, pick: (team: FeedTeam) => T) => Object.fromEntries(game.teams.map((t) => [t.id, pick(t)]))

/** Collects the rounds of some games from the lines of one event feed. */
export function roundReader(gameIds: ReadonlySet<string>) {
  const found: Round[] = []
  const last = new Map<string, Round>()
  const read = (time: number, e: FeedEvent) => {
    const game = e.seriesState?.games?.find((g) => gameIds.has(g.id) && (!e.includesFullState || (g.started === true && g.finished !== true)))
    if (game === undefined) return
    if (e.type === 'round-started-freezetime') {
      const round: Round = { gameId: game.id, sides: byTeam(game, (t) => t.side), live: null, end: null, winner: null, how: null, plant: null, gear: null, kills: [], hits: [], casts: [], revives: [], names: {} }
      last.set(game.id, round)
      found.push(round)
      return
    }
    const round = last.get(game.id)
    if (round === undefined) return
    const change = e.actor.stateDelta?.round
    for (const who of [e.actor, e.target]) if (e.type.startsWith('player-') && who.state?.name !== undefined) round.names[who.id] = who.state.name
    switch (e.type) {
      case 'round-ended-freezetime':
        round.live = time
        round.gear = byTeam(game, (t) => t.loadoutValue)
        break
      case 'team-won-round':
        if (round.end !== null) break
        round.end = time
        round.winner = e.actor.id
        round.how = change?.winType ?? null
        break
      case 'player-killed-player':
      case 'player-selfkilled-player':
      case 'player-teamkilled-player':
        round.kills.push({
          time, player: e.target.id, at: spot(e.target),
          ...(e.type === 'player-killed-player' ? { by: e.actor.id, byAt: spot(e.actor) } : { by: null, byAt: null }),
          gun: Object.keys(change?.weaponKills ?? {})[0] ?? null,
          helpers: change?.killAssistsReceivedFromPlayer?.map((a) => a.playerId) ?? [],
        })
        break
      case 'player-damaged-player': {
        const head = change?.damageDealtTargets?.some((t) => t.target.name === 'head') ?? false
        for (const { source, damageAmount } of change?.damageDealtSources ?? []) {
          round.hits.push({ time, player: e.target.id, by: e.actor.id, with: source.name, amount: damageAmount, head, at: spot(e.actor) })
        }
        break
      }
      case 'player-used-ability':
        round.casts.push({ time, by: e.actor.id, skill: e.target.id, at: spot(e.actor) })
        break
      case 'player-revived-player':
      case 'player-selfrevived-player':
        round.revives.push({ time, player: e.target.id })
        break
      // Some plants name only the team. Those have no position.
      case 'player-completed-plantBomb':
      case 'team-completed-plantBomb':
        round.plant = { at: spot(e.actor), time }
        break
      case 'player-!completed-plantBomb':
      case 'team-!completed-plantBomb':
        round.plant = null
        break
    }
  }
  return {
    line(text: string) {
      if (!WANTED.test(text)) return
      const envelope = JSON.parse(text) as { readonly occurredAt: string; readonly events: readonly FeedEvent[] }
      const time = Date.parse(envelope.occurredAt)
      for (const event of envelope.events) read(time, event)
    },
    rounds: (): readonly Round[] => found,
  }
}

/** Splits decompressed bytes into lines of text. */
export function lineSplitter(onLine: (text: string) => void) {
  const decoder = new TextDecoder()
  let rest = ''
  return (bytes: Uint8Array, final = false) => {
    let from = 0
    for (let at = bytes.indexOf(10); at !== -1; at = bytes.indexOf(10, from)) {
      onLine(rest + decoder.decode(bytes.subarray(from, at)))
      rest = ''
      from = at + 1
    }
    rest += decoder.decode(bytes.subarray(from), { stream: !final })
    if (final && rest !== '') onLine(rest)
  }
}

/** What is needed to turn a GRID position into a named place. */
export interface PlaceFinder {
  readonly gridToMap: readonly number[]
  readonly places: readonly { readonly name: string; readonly position: Spot }[]
  readonly areas: MapAreas
  readonly drawing: Pick<MapGeometry, 'offset' | 'scale'>
}

export function onMap({ gridToMap }: PlaceFinder, at: Spot): Spot {
  const [a, b, c, d, e, f] = gridToMap as [number, number, number, number, number, number]
  return { x: a * at.x + b * at.y + c, y: d * at.x + e * at.y + f }
}

/** The site closest to a plant, such as 'a'. */
export function siteAt(finder: PlaceFinder, plant: Spot): string {
  const { x, y } = onMap(finder, plant)
  const far = (p: PlaceFinder['places'][number]) => Math.hypot(p.position.x - x, p.position.y - y)
  return finder.places.filter((p) => p.name.endsWith(' Site')).reduce((best, p) => (far(p) < far(best) ? p : best)).name[0]!.toLowerCase()
}

const add = (counts: Map<string, number>, key: string) => counts.set(key, (counts.get(key) ?? 0) + 1)
/** Most first; equal ones stay in the order they came up. */
const most = (counts: ReadonlyMap<string, number>) =>
  [...counts].filter(([, n]) => n >= MIN_SEEN).sort((a, b) => b[1] - a[1])

/** Why one map was lost: every count the report shows. */
export function measure(match: Match, all: readonly Round[], lineups: Lineups, finder: PlaceFinder): Detail {
  const { team } = match
  const enemy = match.against.id
  const rounds = all.filter((r) => r.gameId === match.gameId && r.live !== null && r.end !== null
    && [r.sides[team], r.sides[enemy]].sort().join() === 'attacker,defender')
  // A round missing from the feed would make every count wrong without a sign of it.
  if (rounds.length !== match.score[0] + match.score[1] || rounds.filter((r) => r.winner === team).length !== match.score[0]) {
    throw new Error('The feed does not match the score')
  }

  const facts: Partial<Record<FactKey, Record<Side, [number, number]>>> = {}
  const deaths = { attack: new Map<string, number>(), defense: new Map<string, number>() }
  const first = { attack: new Map<string, number>(), defense: new Map<string, number>() }
  const firstAgents = new Map<string, number>()
  const lostAt: Partial<Record<LostAt, number>> = {}
  const plants: Record<string, [number, number]> = {}
  const ours = lineups[team]!
  const theirs = lineups[enemy]!
  const seenRounds: Partial<Record<FactKey, boolean>>[] = []
  let streak = 0
  let longest = 0

  rounds.forEach((r, number) => {
    const side: Side = r.sides[team] === 'attacker' ? 'attack' : 'defense'
    const won = r.winner === team
    const seen: Partial<Record<FactKey, boolean>> = { round: won }
    // Kills after the round is decided don't tell why it was won or lost.
    const kills = r.kills
      .filter((k) => (k.player in ours || k.player in theirs) && k.time >= r.live! && k.time <= r.end!)
      .sort((a, b) => a.time - b.time)
    if (PISTOL_ROUNDS.includes(number)) seen.pistol = won
    const opening = kills[0]
    if (opening !== undefined) {
      seen.firstkill = opening.player in theirs
      seen[seen.firstkill ? 'ahead' : 'behind'] = won
    }
    if (side === 'attack') {
      seen.plant = r.plant !== null
      if (r.plant !== null) seen.postplant = won
    } else {
      seen.hold = r.plant === null
      if (r.plant !== null) seen.retake = won
    }
    const up = new Set(Object.keys(ours))
    const down = new Set(Object.keys(theirs))
    for (const { player } of kills) {
      up.delete(player)
      down.delete(player)
      if (up.size > 0 && up.size - down.size >= 2) seen.twoup = won
      if (up.size === 1 && down.size > 0) seen.clutch = won
    }
    const [gear, enemyGear] = [r.gear?.[team], r.gear?.[enemy]]
    if (gear != null && enemyGear != null && gear - enemyGear >= MORE_GEAR) seen.gear = won
    for (const [key, good] of Object.entries(seen) as [FactKey, boolean][]) {
      const count = (facts[key] ??= { attack: [0, 0], defense: [0, 0] })[side]
      count[0] += Number(good)
      count[1] += 1
    }

    seenRounds.push(seen)
    streak = won ? 0 : streak + 1
    longest = Math.max(longest, streak)
    if (opening !== undefined && opening.player in ours) add(firstAgents, ours[opening.player]!)
    for (const kill of kills) {
      if (!(kill.player in ours) || kill.at === null) continue
      const place = placeAt(finder.areas, finder.drawing, onMap(finder, kill.at))
      add(deaths[side], place)
      if (kill === opening) add(first[side], place)
    }
    if (side === 'defense' && r.plant?.at != null) {
      const site = siteAt(finder, r.plant.at)
      const count = (plants[site] ??= [0, 0])
      count[0] += 1
      count[1] += Number(!won)
    }
    if (!won) {
      const after = r.end! - r.live!
      const stage = r.plant !== null ? 'postplant' : after <= FAST_MS ? 'start' : after >= LATE_MS ? 'late' : 'mid'
      lostAt[stage] = (lostAt[stage] ?? 0) + 1
    }
  })

  const stories = rounds.map((r, number) => storyOf(r, number, team, ours, theirs, finder))
  const places = (side: Side) => most(deaths[side]).map(([place, n]) => [place, n, first[side].get(place) ?? 0] as const)
  return {
    facts, streak: longest, lostAt, plants,
    places: { attack: places('attack'), defense: places('defense') },
    firstDown: most(firstAgents)[0] ?? null,
    rounds: stories, habits: deathCounts(stories), seen: seenRounds,
  }
}
