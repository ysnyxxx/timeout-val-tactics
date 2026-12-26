/**
 * Agent tactics: where pros set up or throw each ability, and when.
 *
 * `tactics/<map>.json` is built by `scripts/build_tactics.py` from the
 * hackathon's GRID data. It holds group statistics only. Every number shown in
 * the UI comes from that file; nothing here invents a tactic.
 */
import { AGENT_SKILLS } from './agentSkills.ts'
import type { MapCallout, Side, Vec2 } from '../types/tactics.ts'
import type { MapAreas } from './mapAreas.ts'
import type { MapGeometry } from './maps/types.ts'
import type { ProPlay } from './proPlay.ts'
import abilityInfo from './tactics/abilities.json'

export type AbilityFamily =
  | 'smoke' | 'flash' | 'recon' | 'trap' | 'wall' | 'control' | 'damage' | 'support'

/** Exactly one stage applies to a cast; any number of moments can. */
export type Stage = 'setup' | 'start' | 'mid' | 'late' | 'postplant'
export type Moment = 'clutch' | 'overtime' | 'rush' | 'firstblood'
export type Phase = Stage | Moment
type Counts = Partial<Record<Phase | 'fb-up' | 'fb-down', number>>

export interface Aim {
  /** Degrees on the map, 0 = right, 90 = down. */
  readonly deg: number
  /** Degrees above the horizon. */
  readonly pitch: number
}

export interface Outcome {
  readonly n: number
  readonly killPct: number
  readonly lossPct: number
}

/** Where a skill goes, our estimate from `scripts/skill_ends.py`. */
export interface Goal {
  /** GRID x, y. */
  readonly at: readonly number[]
  readonly place: string
  /** Uses that went there. */
  readonly n: number
}

export interface Combo {
  readonly agent: string
  readonly ability: string
  readonly n: number
  readonly matches: number
  readonly sharePct: number
  /** How many times more often than at the same clock time in other rounds. */
  readonly times: number
  /** Seconds the teammate acts after (+) or before (-) this agent. */
  readonly offset: number
  /** Where the teammate stands, or null when that varies too much. */
  readonly at: readonly number[] | null
  readonly place: string | null
  readonly aim: Aim | null
  /** Uses that stood at `at`. */
  readonly stands: number
  /** Where the teammate's skill goes, up to 2 places, from `n` uses. Empty when no place is clear. */
  readonly goals: readonly Goal[]
  /** Where the agent's own skill goes in this combo. */
  readonly ownGoals: readonly Goal[]
  readonly when: Counts
}

/** Haven and Lotus have a C site, which the sandbox's Ascent doesn't. */
export type TacticSite = 'a' | 'b' | 'c' | 'mid'

export interface Tactic {
  readonly id: string
  readonly agent: string
  readonly side: Side
  readonly ability: string
  readonly pos: readonly number[]
  readonly place: string
  readonly site: TacticSite
  readonly aim: Aim | null
  /** Where it goes, up to 2 places, from `n` uses. Empty when no place is clear. */
  readonly goals: readonly Goal[]
  readonly n: number
  readonly matches: number
  readonly when: Counts
  readonly timing: { readonly n: number; readonly from: number; readonly median: number; readonly to: number } | null
  /**
   * First quartile, median and third quartile of when it is used in a phase, for
   * phases with 5 or more timed uses. Seconds into the round, except "postplant",
   * which is seconds since the plant.
   */
  readonly times: Partial<Record<Phase, readonly number[]>>
  readonly outcome: Outcome | null
  readonly combos: readonly Combo[]
}

export interface Baseline {
  readonly n: number
  readonly when: Counts
  readonly outcome: Outcome | null
  readonly solo: Outcome | null
  readonly withTeammate: Outcome | null
}

export interface TacticPlace extends Omit<MapCallout, 'site'> {
  readonly site: TacticSite
}

/** Everything the tactics mode needs for one map. */
export interface MapTactics {
  readonly id: string
  readonly name: string
  readonly geometry: MapGeometry
  readonly areas: MapAreas
  readonly places: readonly TacticPlace[]
  readonly sites: readonly TacticSite[]
  readonly source: { readonly rounds: number; readonly matches: number; readonly events: readonly string[] }
  readonly baselines: Readonly<Record<string, Baseline>>
  readonly spots: readonly Tactic[]
  readonly proPlay: ProPlay
}

/** The shape written by `scripts/build_tactics.py`. */
interface TacticsFile {
  readonly source: MapTactics['source']
  readonly places: readonly { name: string; x: number; y: number; site: string; upper: boolean }[]
  readonly baselines: object
  readonly spots: readonly object[]
}

export function makeMapTactics(id: string, name: string, file: TacticsFile, geometry: MapGeometry, areas: MapAreas, proPlay: object): MapTactics {
  const places = file.places.map((p): TacticPlace => ({
    id: `${id}-${p.name}`,
    name: p.name,
    position: { x: p.x * geometry.scale + geometry.offset.x, y: p.y * geometry.scale + geometry.offset.y },
    plane: p.upper ? 'elevated' : 'ground',
    site: p.site as TacticSite,
  }))
  return {
    id,
    name,
    geometry,
    areas,
    places,
    sites: (['a', 'mid', 'b', 'c'] as const).filter((s) => places.some((p) => p.site === s)),
    source: file.source,
    baselines: file.baselines as MapTactics['baselines'],
    spots: file.spots as readonly Tactic[],
    proPlay: proPlay as ProPlay,
  }
}

export interface TacticMapOption {
  readonly id: string
  readonly name: string
  /** In the competitive pool when last checked (23 December 2026). */
  readonly current: boolean
  /** Null when there are too few pro matches to show. */
  readonly load: (() => Promise<MapTactics>) | null
}

/** Each map's data is its own chunk, fetched when the map is opened. */
export const TACTIC_MAPS: readonly TacticMapOption[] = [
  {
    id: 'haven', name: 'Haven', current: true,
    load: async () => {
      const [d, g, a, p] = await Promise.all([import('./tactics/haven.json'), import('./maps/havenGeometry.ts'), import('./maps/areas/haven.json'), import('./proplay/haven.json')])
      return makeMapTactics('haven', 'Haven', d.default, g.HAVEN_GEOMETRY, a.default, p.default)
    },
  },
  {
    id: 'lotus', name: 'Lotus', current: true,
    load: async () => {
      const [d, g, a, p] = await Promise.all([import('./tactics/lotus.json'), import('./maps/lotusGeometry.ts'), import('./maps/areas/lotus.json'), import('./proplay/lotus.json')])
      return makeMapTactics('lotus', 'Lotus', d.default, g.LOTUS_GEOMETRY, a.default, p.default)
    },
  },
  {
    id: 'bind', name: 'Bind', current: true,
    load: async () => {
      const [d, g, a, p] = await Promise.all([import('./tactics/bind.json'), import('./maps/bindGeometry.ts'), import('./maps/areas/bind.json'), import('./proplay/bind.json')])
      return makeMapTactics('bind', 'Bind', d.default, g.BIND_GEOMETRY, a.default, p.default)
    },
  },
  {
    id: 'sunset', name: 'Sunset', current: true,
    load: async () => {
      const [d, g, a, p] = await Promise.all([import('./tactics/sunset.json'), import('./maps/sunsetGeometry.ts'), import('./maps/areas/sunset.json'), import('./proplay/sunset.json')])
      return makeMapTactics('sunset', 'Sunset', d.default, g.SUNSET_GEOMETRY, a.default, p.default)
    },
  },
  {
    id: 'corrode', name: 'Corrode', current: true,
    load: async () => {
      const [d, g, a, p] = await Promise.all([import('./tactics/corrode.json'), import('./maps/corrodeGeometry.ts'), import('./maps/areas/corrode.json'), import('./proplay/corrode.json')])
      return makeMapTactics('corrode', 'Corrode', d.default, g.CORRODE_GEOMETRY, a.default, p.default)
    },
  },
  {
    id: 'abyss', name: 'Abyss', current: true,
    load: async () => {
      const [d, g, a, p] = await Promise.all([import('./tactics/abyss.json'), import('./maps/abyssGeometry.ts'), import('./maps/areas/abyss.json'), import('./proplay/abyss.json')])
      return makeMapTactics('abyss', 'Abyss', d.default, g.ABYSS_GEOMETRY, a.default, p.default)
    },
  },
  { id: 'summit', name: 'Summit', current: true, load: null },
  {
    id: 'ascent', name: 'Ascent', current: false,
    load: async () => {
      const [d, g, a, p] = await Promise.all([import('./tactics/ascent.json'), import('./maps/ascentGeometry.ts'), import('./maps/areas/ascent.json'), import('./proplay/ascent.json')])
      return makeMapTactics('ascent', 'Ascent', d.default, g.ASCENT_GEOMETRY, a.default, p.default)
    },
  },
]

const ABILITIES: Readonly<Record<string, { name: string; kind: string }>> = abilityInfo

export const STAGES: readonly Stage[] = ['setup', 'start', 'mid', 'late', 'postplant']
/** Clutches are left out: where the last player stands changes too much to show a usual place. */
export const MOMENTS: readonly Moment[] = ['overtime', 'rush', 'firstblood']

/** A phase needs this many uses at a spot before the spot is listed under it. */
export const MIN_PHASE_USES = 5
/** ...and this many before we call it a recommendation. */
export const MIN_RECOMMEND_USES = 8
/** A moment stands out when it is this much more common than usual. */
const STANDOUT = 1.25
export const ROUND_SECONDS = 100
/** Where round start ends and time end begins, in seconds. Same as build_tactics.py. */
export const START_ENDS = 15
export const LATE_BEGINS = 70

export function phaseLabel(phase: Phase, side: Side): string {
  switch (phase) {
    case 'setup': return 'Preparing'
    case 'start': return 'Round start'
    case 'mid': return 'Mid round'
    case 'late': return 'Time end'
    case 'postplant': return 'Bomb planted'
    case 'rush': return side === 'attack' ? 'Team rush' : 'Enemy rush'
    case 'firstblood': return 'After first blood'
    case 'clutch': return 'Clutch time'
    case 'overtime': return 'Overtime'
  }
}

export function phaseHint(phase: Phase): string {
  switch (phase) {
    case 'setup': return 'Barriers still up'
    case 'start': return 'First 15 s'
    case 'mid': return '1:25 to 0:30, no plant yet'
    case 'late': return 'Last 30 s, no plant yet'
    case 'postplant': return 'Spike is down'
    case 'rush': return '3 or more run in together'
    case 'firstblood': return '10 s after the first kill'
    case 'clutch': return 'Last one alive'
    case 'overtime': return 'After 12-12'
  }
}

const AGENT_NAMES: Readonly<Record<string, string>> = { 'kay/o': 'KAY/O' }

export function agentName(id: string): string {
  return AGENT_NAMES[id] ?? id.charAt(0).toUpperCase() + id.slice(1)
}

export function abilityName(id: string): string {
  return ABILITIES[id]?.name ?? id
}

export function abilityFamily(id: string): AbilityFamily {
  return (ABILITIES[id]?.kind ?? 'control') as AbilityFamily
}

export function baselineFor(map: MapTactics, t: Pick<Tactic, 'agent' | 'side' | 'ability'>): Baseline | null {
  return map.baselines[`${t.agent}|${t.side}|${t.ability}`] ?? null
}

export function agentsFor(map: MapTactics, side: Side): readonly { id: string; spots: number }[] {
  const counts = new Map<string, number>()
  for (const t of map.spots) {
    if (t.side === side) counts.set(t.agent, (counts.get(t.agent) ?? 0) + 1)
  }
  return [...counts].map(([id, spots]) => ({ id, spots })).sort((a, b) => a.id.localeCompare(b.id))
}

export interface TacticFilter {
  readonly agent: string
  readonly side: Side
  readonly site: TacticSite | 'all'
  readonly ability: string | null
  readonly phase: Phase | null
  readonly combosOnly: boolean
}

export function filterTactics(map: MapTactics, f: TacticFilter): readonly Tactic[] {
  return map.spots.filter(
    (t) =>
      t.agent === f.agent &&
      t.side === f.side &&
      (f.site === 'all' || t.site === f.site) &&
      (f.ability === null || t.ability === f.ability) &&
      (f.phase === null || (t.when[f.phase] ?? 0) >= MIN_PHASE_USES) &&
      (!f.combosOnly || t.combos.length > 0),
  )
}

export const ROSTER_SIZE = 5

/** The agents used most on a side, to start a roster with. */
export function topAgents(map: MapTactics, side: Side): readonly string[] {
  const uses = new Map<string, number>()
  for (const t of map.spots) {
    if (t.side === side) uses.set(t.agent, (uses.get(t.agent) ?? 0) + t.n)
  }
  return [...uses].sort((a, b) => b[1] - a[1]).slice(0, ROSTER_SIZE).map(([id]) => id)
}

/** An agent's abilities: the ones pros use on this map first, most used first. */
export function abilitiesOf(map: MapTactics, agent: string): readonly string[] {
  const uses = new Map<string, number>()
  for (const [key, b] of Object.entries(map.baselines)) {
    const [a, , ability] = key.split('|') as [string, string, string]
    if (a === agent) uses.set(ability, (uses.get(ability) ?? 0) + b.n)
  }
  const used = [...uses].sort((a, b) => b[1] - a[1]).map(([id]) => id)
  return [...new Set([...used, ...(AGENT_SKILLS[agent] ?? [])])]
}

/** Only the combos a roster can run together. */
export function rosterCombos(tactics: readonly Tactic[], roster: readonly string[]): readonly Tactic[] {
  return tactics.map((t) =>
    t.combos.every((c) => roster.includes(c.agent)) ? t : { ...t, combos: t.combos.filter((c) => roster.includes(c.agent)) },
  )
}

/** The best spot for each ability of each agent, so five agents fit on one map. */
export function bestPerAbility(tactics: readonly Tactic[], phase: Phase | null): readonly Tactic[] {
  const uses = (t: Tactic) => (phase === null ? t.n : (t.when[phase] ?? 0))
  const best = new Map<string, Tactic>()
  for (const t of tactics) {
    const key = `${t.agent}|${t.ability}`
    const other = best.get(key)
    if (other === undefined || uses(t) > uses(other)) best.set(key, t)
  }
  return [...best.values()]
}

export function phaseShare(t: Tactic, phase: Phase): number {
  return (t.when[phase] ?? 0) / t.n
}

export function mainStage(t: Tactic): Stage {
  return STAGES.reduce((best, s) => ((t.when[s] ?? 0) > (t.when[best] ?? 0) ? s : best))
}

/** Moments that are clearly more common at this spot than for the ability overall. */
export function standoutMoments(map: MapTactics, t: Tactic): readonly { moment: Moment; n: number; times: number }[] {
  const base = baselineFor(map, t)
  if (base === null) return []
  return MOMENTS.flatMap((moment) => {
    const n = t.when[moment] ?? 0
    const usual = (base.when[moment] ?? 0) / base.n
    if (n < MIN_RECOMMEND_USES || usual === 0) return []
    const times = n / t.n / usual
    return times >= STANDOUT ? [{ moment, n, times }] : []
  })
}

/** Round clock as players read it: 100 seconds counting down. */
export function clock(secondsIn: number): string {
  const left = Math.max(0, ROUND_SECONDS - Math.round(secondsIn))
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`
}

export function timingText(t: Tactic): string | null {
  if (t.timing === null) return null
  const { from, to } = t.timing
  if (to <= 2) return 'When barriers drop'
  return `${clock(from)} to ${clock(to)}`
}

/** How the time of a phase is written: a round clock, or a count from the plant. */
export function phaseTime(phase: Phase, seconds: number): string {
  return phase === 'postplant' ? `+${Math.round(seconds)} s` : clock(seconds)
}

/**
 * The short time on a map marker: "Pre" before the round, the round clock during
 * it, or "+12 s" after the plant. Without a phase it is the spot's usual time.
 */
export function markerTime(t: Tactic, phase: Phase | null): string | null {
  const shown = phase ?? mainStage(t)
  if (shown === 'setup') return 'Pre'
  const seconds = markerSeconds(t, phase)
  return seconds === null ? null : phaseTime(shown, seconds)
}

/** Seconds behind `markerTime`: into the round, or since the plant. */
export function markerSeconds(t: Tactic, phase: Phase | null): number | null {
  const shown = phase ?? mainStage(t)
  if (shown === 'setup') return null
  if (phase === null && shown !== 'postplant' && t.timing !== null) return t.timing.median
  return t.times[shown]?.[1] ?? null
}

/** The phase whose colour a marker's time gets. */
export function markerPhase(t: Tactic, phase: Phase | null): Phase {
  if (phase !== null) return phase
  const stage = mainStage(t)
  const seconds = markerSeconds(t, null)
  if (stage === 'setup' || stage === 'postplant' || seconds === null) return stage
  return seconds <= START_ENDS ? 'start' : seconds >= LATE_BEGINS ? 'late' : 'mid'
}

export interface TimelineStep {
  readonly tactic: Tactic
  /** Uses in this phase. */
  readonly n: number
  readonly time: string | null
}

export interface TimelinePhase {
  readonly phase: Phase
  readonly steps: readonly TimelineStep[]
  /** Spots used in this phase, including those not listed as steps. */
  readonly spots: number
}

/**
 * What an agent does in each phase, in the order pros use them: the top spot of
 * each ability first, then the next ones, up to `limit`. A phase without a spot
 * backed by enough uses has no steps.
 */
export function agentTimeline(tactics: readonly Tactic[], phases: readonly Phase[], limit: number): readonly TimelinePhase[] {
  return phases.map((phase) => {
    const used = tactics.filter((t) => (t.when[phase] ?? 0) >= MIN_PHASE_USES)
    const byUse = [...used].sort((a, b) => b.when[phase]! - a.when[phase]!)
    const rank = new Map(byUse.map((t) => [t, byUse.filter((o) => o.ability === t.ability).indexOf(t)]))
    const top = [...byUse].sort((a, b) => rank.get(a)! - rank.get(b)!).slice(0, limit)
    const at = (t: Tactic) => t.times[phase]?.[1] ?? Infinity
    return {
      phase,
      spots: used.length,
      steps: top
        .sort((a, b) => (at(a) === at(b) ? 0 : at(a) - at(b)))
        .map((tactic) => ({ tactic, n: tactic.when[phase]!, time: phase === 'setup' ? null : markerTime(tactic, phase) })),
    }
  })
}

export function aimText(aim: Aim): string {
  if (aim.pitch >= 20) return 'Aim up'
  if (aim.pitch <= -20) return 'Aim down'
  return 'Aim straight'
}

export function offsetText(offset: number): string {
  if (Math.abs(offset) < 0.5) return 'same time'
  return `${Math.abs(offset).toFixed(1)} s ${offset > 0 ? 'after' : 'before'}`
}

/** What an agent falls back on in a phase, for phases too rare to pin to a spot. */
export function phaseGuide(map: MapTactics, agent: string, side: Side, phase: Phase): {
  readonly total: number
  readonly abilities: readonly { ability: string; n: number; pct: number }[]
} {
  const rows = Object.entries(map.baselines)
    .map(([key, b]) => ({ key: key.split('|'), n: b.when[phase] ?? 0 }))
    .filter((r) => r.key[0] === agent && r.key[1] === side && r.n > 0)
    .sort((a, b) => b.n - a.n)
  const total = rows.reduce((sum, r) => sum + r.n, 0)
  return {
    total,
    abilities: rows.slice(0, 3).map((r) => ({
      ability: r.key[2]!, n: r.n, pct: Math.round((100 * r.n) / total),
    })),
  }
}

/** GRID x, y (centimetres) -> the map's 1000x1000 space, attack side up. */
export function toMap(geometry: MapGeometry, pos: readonly number[]): Vec2 {
  const [a, b, c, d, e, f] = geometry.gridToMap as [number, number, number, number, number, number]
  const [x, y] = pos as [number, number]
  return { x: a * x + b * y + c, y: d * x + e * y + f }
}

/**
 * Nudge markers apart so stacked spots stay clickable. Nothing moves further
 * than `maxShift`, which is smaller than the area a spot covers.
 */
export function spreadPoints(points: readonly Vec2[], gap: number, maxShift: number): readonly Vec2[] {
  const out = points.map((p) => ({ x: p.x, y: p.y }))
  for (let pass = 0; pass < 40; pass++) {
    for (let i = 0; i < out.length; i++) {
      for (let j = i + 1; j < out.length; j++) {
        const a = out[i]!
        const b = out[j]!
        let dx = b.x - a.x
        let dy = b.y - a.y
        let d = Math.hypot(dx, dy)
        if (d >= gap) continue
        if (d < 0.01) {
          dx = Math.cos(i + j)
          dy = Math.sin(i + j)
          d = 1
        }
        const push = (gap - Math.min(d, gap)) / 2 / d
        a.x -= dx * push
        a.y -= dy * push
        b.x += dx * push
        b.y += dy * push
      }
    }
    out.forEach((p, i) => {
      const o = points[i]!
      const shift = Math.hypot(p.x - o.x, p.y - o.y)
      if (shift > maxShift) {
        p.x = o.x + ((p.x - o.x) * maxShift) / shift
        p.y = o.y + ((p.y - o.y) * maxShift) / shift
      }
    })
  }
  return out
}
