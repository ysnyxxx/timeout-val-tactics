/**
 * One team's habits on one map: where they use skills, and who holds the
 * Operator or Odin where.
 *
 * `scout/<team>.json` is built by `scripts/build_scout.py` from the
 * hackathon's GRID data. It holds totals per team only. Everything is counted
 * in rounds, and a place is where the player stood, not where a skill landed.
 * Where it goes is an estimate, see `skillGoals.ts`.
 */
import type { Side, Vec2 } from '../types/tactics.ts'
import { INSUFFICIENT_DATA_THRESHOLD, LOW_SAMPLE_THRESHOLD } from '../types/tactics.ts'
import type { MapGeometry } from './maps/types.ts'
import type { AbilityFamily, MapTactics, Tactic } from './tactics.ts'
import { abilityFamily, abilityName, agentName, toMap } from './tactics.ts'
import { ABILITY_REACH } from './abilityReach.ts'
import index from './scout/index.json'

export interface ScoutTeam {
  readonly id: string
  readonly name: string
  readonly league: string
  /** Last month in the data, as 2025-08. */
  readonly to: string
  /** [map, maps played], most played first. */
  readonly maps: readonly (readonly [string, number])[]
}

type Row = readonly number[]
/**
 * side, player, agent, ability, rounds used, [place, rounds, won, one per window], [x, y, one per window],
 * and our estimate of where it goes: [place, from x, from y, to x, to y, rounds, one per window]
 */
type RawUse = readonly [Side, number, string, string, number, readonly Row[], readonly Row[], readonly Row[]]
/** gun, side, player, agent, rounds, won, bought, kept, alive per window, forward [rounds, one per window], places, cells */
type RawGun = readonly [Gun, Side, number, string, number, number | null, number, number, Row, Row, readonly Row[], readonly Row[]]

/** Totals over some of a team's maps. */
export interface Slice {
  readonly maps: number
  /** Null under 3 maps. Then every count of wins below is null too, since it would tell how a match ended. */
  readonly won: number | null
  readonly rounds: Readonly<Partial<Record<Side, Row>>>
  /** side, player, agent, rounds, won */
  readonly agents: readonly (readonly [Side, number, string, number, number | null])[]
  readonly uses: readonly RawUse[]
  readonly guns: readonly RawGun[]
  /** had it, won with it, could pay, had it then, carried on, new holder */
  readonly gunTeam: Readonly<Record<string, Row>>
  /** Like the last list of `guns`, for all players together. */
  readonly gunCells: Readonly<Record<string, readonly Row[]>>
  /** plants, rounds this team won, plants in the first 40 s */
  readonly plants: Readonly<Record<string, Row>>
}

export interface TeamMapScout {
  readonly players: readonly string[]
  /** Players in the last line-up seen. */
  readonly current: readonly number[]
  readonly places: readonly string[]
  readonly all: Slice
  readonly patches: readonly { readonly from: string; readonly to: string; readonly data: Slice }[]
  /** Line-ups used on 2 or more maps, most used first. */
  readonly comps: readonly { readonly agents: readonly string[]; readonly data: Slice }[]
  /** Line-ups used on one map, newest first. Only the agents, since counts of one map would be the story of one match. */
  readonly once: readonly (readonly string[])[]
}

export interface TeamScout {
  readonly id: string
  readonly maps: Readonly<Record<string, TeamMapScout>>
}

/** What these agents do on all maps of the team, whatever the other agents were. Without wins, which belong to other line-ups too. */
function onlyAgents(slice: Slice, agents: readonly string[]): Slice {
  const has = (row: { readonly 2: string }) => agents.includes(row[2])
  const noWins = (rows: readonly Row[]) => rows.map((r) => r.with(2, null as unknown as number))
  const guns = slice.guns.filter((g) => agents.includes(g[3]))
  const gunCells: Record<string, readonly Row[]> = {}
  for (const g of guns) gunCells[`${g[0]}-${g[1]}`] = [...(gunCells[`${g[0]}-${g[1]}`] ?? []), ...g[11]]
  return {
    ...slice, won: null, gunCells,
    agents: slice.agents.filter(has).map((a) => [a[0], a[1], a[2], a[3], null] as const),
    uses: slice.uses.filter(has).map((u) => [u[0], u[1], u[2], u[3], u[4], noWins(u[5]), u[6], u[7]] as const),
    guns: guns.map((g) => [g[0], g[1], g[2], g[3], g[4], null, g[6], g[7], g[8], g[9], noWins(g[10]), g[11]] as const),
  }
}

/** The matches to count: 'patch-0', 'comp-0', or 'once-0' for a line-up used on one map. */
export function sliceOf(data: TeamMapScout, matches: string): Slice {
  const [kind, i] = matches.split('-')
  if (kind === 'once') return onlyAgents(data.all, data.once[Number(i)]!)
  return kind === 'patch' ? data.patches[Number(i)]!.data : data.comps[Number(i)]!.data
}

export const SCOUT_TEAMS = index as unknown as readonly ScoutTeam[]
const FILES = import.meta.glob<{ default: TeamScout }>('./scout/[0-9]*.json')

export async function loadScout(teamId: string): Promise<TeamScout> {
  return (await FILES[`./scout/${teamId}.json`]!()).default
}

/** The coach's own teams, so the same screen shows what others can read in them. */
export const isOwnTeam = (team: Pick<ScoutTeam, 'name'>) => /^Cloud9\b/.test(team.name)

export type Gun = 'operator' | 'odin'
export const GUNS: readonly { readonly id: Gun; readonly name: string; readonly price: string }[] = [
  { id: 'operator', name: 'Operator', price: '4,700' },
  { id: 'odin', name: 'Odin', price: '3,200' },
]
export const gunName = (id: Gun) => GUNS.find((g) => g.id === id)!.name

/** Parts of the round. The number is the position in every per-window list. */
export const WINDOWS = ['Before the round', '0-20 s', '20-40 s', '40-60 s', 'After 60 s', 'After the plant'] as const
export const WINDOW_SHORT = ['Pre', '0-20', '20-40', '40-60', '60+', 'Plant'] as const

export type SkillGroup = 'trap' | 'recon' | 'smoke' | 'stall' | 'flash'
/** In the order a scout cares about: things that stay on the map first. */
export const GROUPS: readonly { readonly id: SkillGroup; readonly name: string }[] = [
  { id: 'trap', name: 'Traps' },
  { id: 'recon', name: 'Recon' },
  { id: 'smoke', name: 'Smokes' },
  { id: 'stall', name: 'Stall' },
  { id: 'flash', name: 'Flashes' },
]
const FAMILY_GROUP: Readonly<Record<AbilityFamily, SkillGroup | null>> = {
  trap: 'trap', recon: 'recon', smoke: 'smoke', flash: 'flash', wall: 'stall', control: 'stall', damage: 'stall', support: null,
}

export function groupOf(ability: string): SkillGroup | null {
  // Hidden on the floor until it goes off, so it is a trap to walk into.
  return ability === 'nanoswarm' ? 'trap' : FAMILY_GROUP[abilityFamily(ability)]
}

export interface ScoutFilter {
  readonly side: Side
  /** A skill type, or a gun, or every skill. */
  readonly show: SkillGroup | Gun | 'all'
  readonly ability: string | null
  readonly player: number | null
  readonly agent: string | null
  readonly window: number | null
}

export const isGun = (show: ScoutFilter['show']): show is Gun => show === 'operator' || show === 'odin'

/** "They were here in `rounds` of `of` rounds." */
export interface SpotCount {
  readonly key: string
  readonly player: number
  readonly agent: string
  /** Null for a gun. */
  readonly ability: string | null
  readonly gun: Gun | null
  readonly place: string
  readonly rounds: number
  readonly of: number
  /** Rounds the team won when they were here, whatever the window. Null when the wins are left out. */
  readonly won: number | null
  readonly wonOf: number
  /** One count per window. */
  readonly windows: Row
}

export const share = (s: Pick<SpotCount, 'rounds' | 'of'>) => (s.of === 0 ? 0 : s.rounds / s.of)
/** A share in words. Under 3 rounds it says nothing, so there is no number then. */
export const pctText = (part: number, of: number) => (of < INSUFFICIENT_DATA_THRESHOLD ? '--' : `${Math.round((100 * part) / of)}%`)

/** Lowest share that still fits the rounds seen, so 3 of 3 doesn't beat 60 of 70. */
export function sureShare(part: number, of: number): number {
  if (of === 0) return 0
  const z = 1.64
  const p = part / of
  return (p + (z * z) / (2 * of) - z * Math.sqrt((p * (1 - p)) / of + (z * z) / (4 * of * of))) / (1 + (z * z) / of)
}

export type Evidence = 'good' | 'ok' | 'few' | 'low' | 'none'
export const evidence = (rounds: number): Evidence =>
  rounds >= 40 ? 'good' : rounds >= 20 ? 'ok' : rounds >= LOW_SAMPLE_THRESHOLD ? 'few' : rounds >= INSUFFICIENT_DATA_THRESHOLD ? 'low' : 'none'
export const EVIDENCE_TEXT: Readonly<Record<Evidence, string>> = { good: 'Good data', ok: 'Some data', few: 'Few rounds', low: 'Low sample', none: 'Insufficient data' }

const fits = (f: ScoutFilter, side: Side, player: number, agent: string) =>
  side === f.side && (f.player === null || f.player === player) && (f.agent === null || f.agent === agent)

export function usesFor(slice: Slice, f: ScoutFilter): readonly RawUse[] {
  return slice.uses.filter(([side, player, agent, ability]) =>
    fits(f, side, player, agent) && (f.ability === null ? f.show === 'all' || groupOf(ability) === f.show : ability === f.ability))
}

export function gunsFor(slice: Slice, f: ScoutFilter): readonly RawGun[] {
  return slice.guns.filter(([gun, side, player, agent]) => gun === f.show && fits(f, side, player, agent))
}

export function agentRounds(slice: Slice, side: Side, player: number, agent: string): number {
  return slice.agents.find((a) => a[0] === side && a[1] === player && a[2] === agent)?.[3] ?? 0
}

/** Every place that fits the filter, clearest habit first. */
export function spotCounts(data: TeamMapScout, slice: Slice, f: ScoutFilter): readonly SpotCount[] {
  const make = (raw: Row, base: Omit<SpotCount, 'key' | 'place' | 'rounds' | 'won' | 'wonOf' | 'windows'>): SpotCount => {
    const [place, all, won, ...windows] = raw as unknown as [number, number, number | null, ...number[]]
    return {
      ...base,
      key: [base.player, base.agent, base.ability ?? base.gun, place].join('|'),
      place: data.places[place]!,
      rounds: f.window === null ? all : windows[f.window]!,
      won, wonOf: all, windows,
    }
  }
  const rows = isGun(f.show)
    ? gunsFor(slice, f).flatMap(([gun, , player, agent, rounds, , , , alive, , spots]) =>
        spots.map((s) => make(s, { player, agent, ability: null, gun, of: f.window === null ? rounds : alive[f.window]! })))
    : usesFor(slice, f).flatMap(([side, player, agent, ability, , spots]) => {
        const of = agentRounds(slice, side, player, agent)
        return spots.map((s) => make(s, { player, agent, ability, gun: null, of }))
      })
  return rows
    .filter((r) => r.rounds >= 2)
    .sort((a, b) => sureShare(b.rounds, b.of) - sureShare(a.rounds, a.of) || b.rounds - a.rounds)
}

const CELL_CM = 300

export interface HeatCell {
  /** Middle of a 3 m square, in GRID x, y. */
  readonly pos: readonly [number, number]
  readonly rounds: number
}

export function heatCells(slice: Slice, f: ScoutFilter): readonly HeatCell[] {
  const cells = new Map<string, { pos: readonly [number, number]; rounds: number }>()
  const lists = isGun(f.show)
    ? f.player === null && f.agent === null ? [slice.gunCells[`${f.show}-${f.side}`] ?? []] : gunsFor(slice, f).map((g) => g[11])
    : usesFor(slice, f).map((u) => u[6])
  for (const [x, y, ...windows] of lists.flat() as unknown as readonly [number, number, ...number[]][]) {
    const rounds = f.window === null ? windows.reduce((a, b) => a + b, 0) : windows[f.window]!
    if (rounds === 0) continue
    const cell = cells.get(`${x}|${y}`) ?? { pos: [(x + 0.5) * CELL_CM, (y + 0.5) * CELL_CM] as const, rounds: 0 }
    cell.rounds += rounds
    cells.set(`${x}|${y}`, cell)
  }
  return [...cells.values()]
}

/** Where on the map a spot is: its busiest square, or the place's own marker. */
export function spotPoint(map: MapTactics, slice: Slice, side: Side, spot: SpotCount): Vec2 {
  const cells = heatCells(slice, {
    side, show: spot.gun ?? 'all', ability: spot.ability, player: spot.player, agent: spot.agent, window: null,
  }).map((c) => ({ at: toMap(map.geometry, c.pos), rounds: c.rounds }))
  const near = (p: Vec2) =>
    map.places.reduce((a, b) => (gap(b.position, p) < gap(a.position, p) ? b : a))
  const here = cells.filter((c) => near(c.at).name === spot.place)
  if (here.length > 0) return here.reduce((a, b) => (b.rounds > a.rounds ? b : a)).at
  return map.places.find((p) => p.name === spot.place)!.position
}

/** A spot with its place on the map and its text. */
export interface MapSpot {
  readonly spot: SpotCount
  readonly at: Vec2
  readonly player: string
  readonly label: string
}

export function mapSpots(map: MapTactics, data: TeamMapScout, slice: Slice, side: Side, spots: readonly SpotCount[]): readonly MapSpot[] {
  return spots.map((spot) => ({
    spot, at: spotPoint(map, slice, side, spot), player: data.players[spot.player]!,
    label: `${data.players[spot.player]!}, ${agentName(spot.agent)} ${spot.ability === null ? gunName(spot.gun!) : abilityName(spot.ability)}, ${spot.place}: ${spot.rounds} of ${spot.of} rounds`,
  }))
}

const gap = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y)

// --- the Operator and Odin --------------------------------------------------

export interface GunWindow {
  readonly window: number
  /** Rounds alive with the gun in this part. */
  readonly of: number
  readonly place: string | null
  readonly rounds: number
  readonly forward: number
}

export interface GunHolder {
  readonly player: number
  readonly agent: string
  readonly rounds: number
  readonly won: number | null
  readonly bought: number
  readonly kept: number
  readonly windows: readonly GunWindow[]
}

export interface GunReport {
  readonly gun: Gun
  readonly side: Side
  readonly rounds: number
  /** Rounds won, in all and with the gun. Null when the wins are left out. */
  readonly wins: { readonly all: number; readonly withGun: number } | null
  readonly had: number
  readonly couldPay: number
  readonly hadWhenPaying: number
  readonly carried: number
  readonly newHolder: number
  /** Holder rounds of every player, also those left out by a filter. Two holders in one round count twice. */
  readonly held: number
  /** Most rounds first. */
  readonly holders: readonly GunHolder[]
}

export function gunReport(data: TeamMapScout, slice: Slice, gun: Gun, f: ScoutFilter): GunReport {
  const [rounds, won] = (slice.rounds[f.side] ?? [0, 0]) as [number, number]
  const [had, wonWith, couldPay, hadWhenPaying, carried, newHolder] =
    (slice.gunTeam[`${gun}-${f.side}`] ?? [0, 0, 0, 0, 0, 0]) as [number, number, number, number, number, number]
  const holders = gunsFor(slice, { ...f, show: gun }).map(([, , player, agent, n, w, bought, kept, alive, front, spots]): GunHolder => ({
    player, agent, rounds: n, won: w, bought, kept,
    windows: [1, 2, 3, 4, 5].map((window) => {
      const best = spots.reduce<Row | null>((a, b) => (b[3 + window]! > (a?.[3 + window] ?? 1) ? b : a), null)
      return {
        window, of: alive[window]!, forward: front[1 + window]!,
        place: best === null ? null : data.places[best[0]!]!, rounds: best?.[3 + window] ?? 0,
      }
    }),
  })).sort((a, b) => b.rounds - a.rounds)
  const held = slice.guns.reduce((sum, g) => sum + (g[0] === gun && g[1] === f.side ? g[4] : 0), 0)
  return { gun, side: f.side, held, rounds, wins: slice.won === null ? null : { all: won, withGun: wonWith }, had, couldPay, hadWhenPaying, carried, newHolder, holders }
}

// --- what stands out --------------------------------------------------------

export interface Insight {
  readonly id: string
  readonly kind: 'skill' | 'gun' | 'site'
  /** The habit in one sentence. */
  readonly text: string
  /** The same habit in a few words, for the list. */
  readonly short: string
  /** The numbers behind it. */
  readonly proof: string
  /** Only the counts, for the list. */
  readonly count: string
  /** Rounds, or plants, the sentence is counted from. */
  readonly basis: number
  readonly spot: SpotCount | null
  /** Filter to show it on the map, or null when it isn't a place on the heatmap. */
  readonly show: Partial<ScoutFilter> | null
}

/** The part of the round a spot is used in most, when that says something. */
function mainWindow(spot: SpotCount): { readonly window: number; readonly pct: number } | null {
  const total = spot.windows.reduce((a, b) => a + b, 0)
  const top = spot.windows.indexOf(Math.max(...spot.windows))
  const pct = total === 0 ? 0 : spot.windows[top]! / total
  return pct >= 0.6 && total >= 5 ? { window: top, pct } : null
}

const MIN_SHARE = 0.2
const MIN_ROUNDS = 5

/** Habits that fit the filter. With one skill picked, its best places. */
export function insights(data: TeamMapScout, slice: Slice, f: ScoutFilter): readonly Insight[] {
  const base: ScoutFilter = { ...f, window: null }
  const out: Insight[] = []
  for (const { id } of GROUPS) {
    if (f.ability === null ? f.show !== 'all' && f.show !== id : groupOf(f.ability) !== id) continue
    const all = spotCounts(data, slice, { ...base, show: id }).filter((r) => r.rounds >= MIN_ROUNDS && share(r) >= MIN_SHARE)
    // Habits of players who have left only count when there is nothing else.
    const now = all.filter((r) => data.current.includes(r.player))
    const rows = now.length > 0 ? now : all
    // Traps matter most, so the two best skills show.
    const picked = f.ability !== null ? rows : rows.filter((r, i) => rows.findIndex((o) => o.ability === r.ability && o.player === r.player) === i)
    for (const spot of picked.slice(0, f.ability !== null ? 3 : id === 'trap' ? 2 : 1)) {
      const when = mainWindow(spot)
      out.push({
        id: `skill-${spot.key}`, kind: 'skill', spot, basis: spot.of,
        text: `${data.players[spot.player]!} uses ${agentName(spot.agent)}'s ${abilityName(spot.ability!)} from ${spot.place} in ${pctText(spot.rounds, spot.of)} of rounds`,
        short: `${data.players[spot.player]!}: ${abilityName(spot.ability!)} from ${spot.place}, ${pctText(spot.rounds, spot.of)}`,
        count: `${spot.rounds} of ${spot.of} rounds`,
        proof: `${spot.rounds} of ${spot.of} rounds${when === null ? '' : `. Mostly ${WINDOWS[when.window]!.toLowerCase()} (${Math.round(100 * when.pct)}%)`}`,
        show: { show: id, ability: spot.ability, player: spot.player, agent: spot.agent, window: null },
      })
    }
  }
  const guns = GUNS.flatMap(({ id, name }): Insight[] => {
    if (f.ability !== null || (f.show !== 'all' && f.show !== id)) return []
    const report = gunReport(data, slice, id, base)
    const top = report.holders.find((h) => data.current.includes(h.player) && h.rounds >= MIN_ROUNDS) ?? report.holders[0]
    if (top === undefined || top.rounds < MIN_ROUNDS) return []
    const [early, next] = top.windows as [GunWindow, GunWindow]
    const place = early.place
    // The same place a bit later, to see if they stay or fall back.
    const row = slice.guns.find((g) => g[0] === id && g[1] === f.side && g[2] === top.player && g[3] === top.agent)!
    const later = row[10].find((s) => data.places[s[0]!] === place)?.[5] ?? 0
    return [{
      id: `gun-${id}`, kind: 'gun', spot: null, basis: early.of,
      text: place === null || early.of === 0
        ? `${data.players[top.player]!} (${agentName(top.agent)}) holds the ${name}`
        : `${data.players[top.player]!} (${agentName(top.agent)}) holds the ${name} at ${place} in ${pctText(early.rounds, early.of)} of rounds in the first 20 s`
          + (next.of >= MIN_ROUNDS ? `, then ${pctText(later, next.of)} at 20-40 s` : ''),
      short: place === null || early.of === 0
        ? `${data.players[top.player]!}: ${name}`
        : `${data.players[top.player]!}: ${name} at ${place}, ${pctText(early.rounds, early.of)}${next.of >= MIN_ROUNDS ? `, then ${pctText(later, next.of)}` : ''}`,
      count: place === null || early.of === 0
        ? `Holds ${top.rounds} of ${report.held} rounds`
        : `${early.rounds} of ${early.of} rounds${next.of >= MIN_ROUNDS ? `, then ${later} of ${next.of}` : ''}`,
      proof: `${early.rounds} of ${early.of} rounds${next.of >= MIN_ROUNDS ? `, then ${later} of ${next.of}` : ''}. Holds ${top.rounds} of the team's ${report.held} ${name} rounds`,
      show: { show: id, ability: null, player: top.player, agent: top.agent, window: 1 },
    }]
  })
  const sites = siteCounts(slice, f.side)
  const plants = sites.reduce((sum, s) => sum + s.plants, 0)
  const site = sites[0]
  const siteCard: Insight[] = f.show !== 'all' || f.ability !== null || site === undefined || plants < 10 ? [] : [{
    id: 'site', kind: 'site', spot: null, basis: plants, show: null,
    text: `${f.side === 'attack' ? 'Most plants go to' : 'Attackers plant most at'} ${site.site.toUpperCase()}, ${pctText(site.plants, plants)} of plants`,
    short: `Most plants at ${site.site.toUpperCase()}, ${pctText(site.plants, plants)}`,
    count: `${site.plants} of ${plants} plants`,
    proof: sites.map((s) => `${s.site.toUpperCase()}: ${s.plants}`).join(', '),
  }]
  const traps = out.filter((i) => groupOf(i.spot!.ability!) === 'trap')
  return [...traps, ...guns, ...out.filter((i) => !traps.includes(i)), ...siteCard]
}

export interface SiteCount {
  readonly site: string
  readonly plants: number
  /** Rounds the scouted team won after a plant here. Null when the wins are left out. */
  readonly won: number | null
  readonly fast: number
}

/** Most plants first. */
export function siteCounts(slice: Slice, side: Side): readonly SiteCount[] {
  return Object.entries(slice.plants)
    .filter(([key]) => key.startsWith(`${side}-`))
    .map(([key, [plants, won, fast]]) => ({ site: key.slice(side.length + 1), plants: plants!, won: slice.won === null ? null : won!, fast: fast! }))
    .sort((a, b) => b.plants - a.plants)
}

// --- what to do about it ----------------------------------------------------

export interface Idea {
  readonly id: string
  readonly text: string
  readonly proof: string
  /** A pro spot to open on the tactics map. */
  readonly tactic: Tactic | null
}

const MIN_AIM_M = 4
/** How far beside the target the aim may pass. */
const MISS_M = 3.5
const MAX_AIM_M = 40

/** Pro spots on our side whose aim passes over a point, most used first. */
export function spotsAimedAt(map: MapTactics, side: Side, target: Vec2, families: readonly AbilityFamily[]): readonly Tactic[] {
  const metre = map.geometry.unitsPerMeter
  return map.spots
    .filter((t) => {
      if (t.side !== side || t.aim === null || !families.includes(abilityFamily(t.ability))) return false
      const from = toMap(map.geometry, t.pos)
      const a = (t.aim.deg * Math.PI) / 180
      const dx = (target.x - from.x) / metre
      const dy = (target.y - from.y) / metre
      const along = dx * Math.cos(a) + dy * Math.sin(a)
      const beside = Math.abs(dx * Math.sin(a) - dy * Math.cos(a))
      return along >= MIN_AIM_M && along <= Math.min(MAX_AIM_M, ABILITY_REACH[t.ability]?.range ?? 0) && beside <= MISS_M
    })
    .sort((a, b) => b.n - a.n)
}

/** One spot per agent, so the ideas suit different line-ups. */
function perAgent(tactics: readonly Tactic[], most: number): readonly Tactic[] {
  return tactics.filter((t, i) => tactics.findIndex((o) => o.agent === t.agent) === i).slice(0, most)
}

const MIN_PLANTS = 8
/** A smaller difference in win rate than this is most likely luck. */
const CLEAR_GAP = 0.1

interface IdeaInput {
  readonly data: TeamMapScout
  readonly slice: Slice
  readonly map: MapTactics
  readonly side: Side
  /** The habit being looked at. */
  readonly insight: Insight
  readonly own: boolean
}

export function ideas({ data, slice, map, side, insight, own }: IdeaInput): readonly Idea[] {
  const ours: Side = side === 'attack' ? 'defense' : 'attack'
  const out: Idea[] = []
  const spot = insight.spot
  if (spot !== null) {
    if (own) {
      const others = spotCounts(data, slice, {
        side, show: 'all', ability: spot.ability, player: spot.player, agent: spot.agent, window: null,
      }).filter((s) => s.place !== spot.place)
      const next = others.reduce<SpotCount | null>((a, b) => (a === null || b.rounds > a.rounds ? b : a), null)
      out.push({
        id: 'mix', tactic: null,
        text: next === null
          ? `Easy to read. Use ${abilityName(spot.ability!)} from another place in some rounds`
          : `Easy to read. Mix in ${next.place} more often`,
        proof: next === null ? 'No other place was used in 2 or more rounds' : `${next.place} was used in ${next.rounds} of ${next.of} rounds`,
      })
    } else {
      const trap = groupOf(spot.ability!) === 'trap'
      const point = spotPoint(map, slice, side, spot)
      const tools = perAgent(spotsAimedAt(map, ours, point, trap ? ['recon', 'damage'] : ['recon', 'damage', 'flash']), 2)
      for (const t of tools) {
        out.push({
          id: t.id, tactic: t,
          text: `${trap ? 'Clear' : 'Check'} ${spot.place} with ${agentName(t.agent)}'s ${abilityName(t.ability)} from ${t.place}`,
          proof: `Aims over that spot. Pros used it ${t.n} times in ${t.matches} matches`,
        })
      }
    }
  }
  if (insight.kind === 'gun') {
    const gun = insight.show!.show as Gun
    const report = gunReport(data, slice, gun, { side, show: gun, ability: null, player: null, agent: null, window: null })
    const top = report.holders.find((h) => h.player === insight.show!.player && h.agent === insight.show!.agent)!
    const early = top.windows[0]!
    if (own) {
      out.push({
        id: 'gun-mix', tactic: null,
        text: early.place === null ? 'Hard to read. Keep moving it' : `Start from another place than ${early.place} in some rounds`,
        proof: early.place === null ? 'No place was used in 2 or more rounds' : `${early.rounds} of ${early.of} rounds start there`,
      })
    } else {
      if (early.place !== null) {
        const at = spotPoint(map, slice, side, {
          key: '', player: top.player, agent: top.agent, ability: null, gun, place: early.place,
          rounds: 0, of: 0, won: 0, wonOf: 0, windows: [],
        })
        for (const t of perAgent(spotsAimedAt(map, ours, at, ['flash', 'recon']), 2)) {
          out.push({
            id: t.id, tactic: t,
            text: `${abilityFamily(t.ability) === 'flash' ? 'Flash' : 'Scan'} ${early.place} with ${agentName(t.agent)}'s ${abilityName(t.ability)} from ${t.place}`,
            proof: `Aims over that spot. Pros used it ${t.n} times in ${t.matches} matches`,
          })
        }
      }
    }
    const without = report.rounds - report.had
    if (report.wins !== null && report.had >= 10 && without >= 10) {
      const { all, withGun } = report.wins
      const better = withGun / report.had - (all - withGun) / without
      out.push({
        id: 'gun-worth', tactic: null,
        text: Math.abs(better) < CLEAR_GAP
          ? `The ${gunName(gun)} makes no clear difference to their win rate`
          : better > 0 ? `They win more with it. ${own ? 'Buy it when we can' : 'Kill the holder first'}` : `They win less with it. ${own ? 'Check if it is worth the credits' : "Don't change your plan for it"}`,
        proof: `Won ${withGun} of ${report.had} with it (${pctText(withGun, report.had)}), ${all - withGun} of ${without} without (${pctText(all - withGun, without)})`,
      })
    }
  }
  const sites = siteCounts(slice, side)
  const enough = sites.flatMap((s) => (s.won !== null && s.plants >= MIN_PLANTS ? [{ ...s, won: s.won }] : []))
  const list = (rows: typeof enough) => rows.map((s) => `${s.site.toUpperCase()}: won ${s.won} of ${s.plants}`).join(', ')
  if (side === 'defense' && enough.length > 1) {
    const rate = (s: (typeof enough)[number]) => s.won / s.plants
    const worst = Math.min(...enough.map(rate))
    // Sites this close to the worst one are just as good to hit.
    const weak = enough.filter((s) => rate(s) < worst + CLEAR_GAP)
    if (weak.length < enough.length) {
      const names = weak.map((s) => s.site.toUpperCase()).sort().join(' or ')
      out.push({
        id: 'weak-site', tactic: null,
        text: own ? `Practise retakes at ${names}. We win fewest there` : `Plant at ${names}. They win fewest rounds there`,
        proof: `Defense rounds won after a plant. ${list(enough)}`,
      })
    }
  } else if (side === 'attack' && sites.length > 0 && sites[0]!.plants >= MIN_PLANTS) {
    const top = sites[0]!
    const plants = sites.reduce((sum, s) => sum + s.plants, 0)
    out.push({
      id: 'top-site', tactic: null,
      text: own
        ? `We plant at ${top.site.toUpperCase()} most. Show other sites more`
        : `Put your best stall on ${top.site.toUpperCase()}${top.fast / top.plants >= 0.4 ? ', and be ready early' : ''}`,
      proof: `${top.plants} of ${plants} plants (${pctText(top.plants, plants)}). ${top.fast} of them in the first 40 s`,
    })
  }
  return out
}

export const cellRadius = (geometry: MapGeometry) => (CELL_CM / 100) * geometry.unitsPerMeter
