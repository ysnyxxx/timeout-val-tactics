/**
 * From one habit of the enemy to a call a coach can say in a timeout.
 *
 * Everything here is worked out from the scouted team's numbers, from pro spots
 * and from who plays what on Cloud9. A plan keeps the facts, and the words are
 * made from them, so the call always fits what is on the map.
 */
import type { ElevationPlane, OperatorNode, Side, Vec2 } from '../types/tactics.ts'
import { blockedPct, bestSmoke, guessOperator, makeSmoke } from '../engine/mapSight.ts'
import { nearestFloor, reachMap } from '../engine/reach.ts'
import { ABILITY_REACH } from './abilityReach.ts'
import { AGENT_SKILLS } from './agentSkills.ts'
import type { Gun, Insight, ScoutFilter, ScoutTeam, SkillGroup, Slice, SpotCount, TeamMapScout, TeamScout } from './scout.ts'
import { groupOf, gunName, gunReport, insights, isOwnTeam, pctText, siteCounts, spotPoint, spotsAimedAt, WINDOWS } from './scout.ts'
import type { AbilityFamily, MapTactics, TacticSite } from './tactics.ts'
import { abilityFamily, abilityName, agentName, toMap } from './tactics.ts'
import { mapName } from './teams.ts'

// --- who plays what for us --------------------------------------------------

export interface OurPlayer {
  readonly name: string
  readonly agent: string
  /** Rounds on this agent, on this map when `onMap`, else on every map we have. */
  readonly rounds: number
  readonly onMap: boolean
}

/** Cloud9 plays the VCT teams, Cloud9 GC the Game Changers teams. */
export const ourTeamId = (team: Pick<ScoutTeam, 'league'>) => (team.league === 'gc' ? '3429' : '79')

/**
 * Our five for a map, each on one agent, so every call works in the same match.
 *
 * It is the line-up we played most on this map. When we have no data for the
 * map, or never repeated a line-up, everyone gets the agent they play most.
 */
export function ourLineup(file: TeamScout, mapId: string): readonly OurPlayer[] {
  const here = file.maps[mapId]
  const onMap = here !== undefined
  const rows = new Map<string, { name: string; agent: string; rounds: number }>()
  for (const data of onMap ? [here] : Object.values(file.maps)) {
    for (const [, player, agent, rounds] of data.all.agents) {
      if (!data.current.includes(player)) continue
      const name = data.players[player]!
      const row = rows.get(`${name}|${agent}`) ?? { name, agent, rounds: 0 }
      row.rounds += rounds
      rows.set(`${name}|${agent}`, row)
    }
  }
  const wanted = here?.comps[0]?.agents
  const sorted = [...rows.values()].sort((a, b) =>
    Number(wanted?.includes(b.agent) ?? false) - Number(wanted?.includes(a.agent) ?? false) || b.rounds - a.rounds)
  const five: OurPlayer[] = []
  for (const row of sorted) {
    if (!five.some((p) => p.name === row.name || p.agent === row.agent)) five.push({ ...row, onMap })
  }
  return five
}

/** Fewer rounds than this is a one-off pick, not an agent they play. */
const MIN_AGENT_ROUNDS = 15

/** Every agent our current players play, on all maps together, most rounds first. */
export function ourAgents(file: TeamScout): readonly OurPlayer[] {
  const rows = new Map<string, OurPlayer>()
  for (const data of Object.values(file.maps)) {
    for (const [, player, agent, rounds] of data.all.agents) {
      if (!data.current.includes(player)) continue
      const name = data.players[player]!
      const key = `${name}|${agent}`
      rows.set(key, { name, agent, rounds: rounds + (rows.get(key)?.rounds ?? 0), onMap: false })
    }
  }
  return [...rows.values()].filter((p) => p.rounds >= MIN_AGENT_ROUNDS).sort((a, b) => b.rounds - a.rounds)
}

export interface Swap {
  readonly player: OurPlayer
  readonly from: string
  readonly ability: string
  readonly place: string
  readonly uses: number
}

/** One agent change that gives our five a skill for this habit, when they have none. */
export function swapFor(plan: CounterPlan, map: MapTactics, five: readonly OurPlayer[], pool: readonly OurPlayer[]): Swap | null {
  if (plan.kind === 'site' || plan.tools.length > 0) return null
  const ours: Side = plan.side === 'attack' ? 'defense' : 'attack'
  for (const t of spotsAimedAt(map, ours, plan.at, FAMILIES[plan.gun !== null ? 'gun' : groupOf(plan.ability!)!])) {
    const player = pool.find((p) => p.agent === t.agent && p.name !== plan.smoke?.who
      && !five.some((f) => f.agent === p.agent && f.name !== p.name))
    const now = five.find((f) => f.name === player?.name)
    if (player !== undefined && now !== undefined) return { player, from: now.agent, ability: t.ability, place: t.place, uses: t.n }
  }
  return null
}

// --- a plan -----------------------------------------------------------------

export interface PlanTool {
  /** The pro spot on the tactics map. */
  readonly tacticId: string
  readonly agent: string
  readonly ability: string
  /** Our player on that agent. */
  readonly who: string
  readonly from: Vec2
  readonly place: string
  readonly uses: number
  readonly matches: number
}

export interface PlanSmoke {
  readonly agent: string
  readonly ability: string
  readonly who: string | null
  readonly radius: number
  readonly center: Vec2
  readonly pct: number
}

/** Go at the habit, or play away from it. */
export type Route = 'through' | 'around'

export interface CounterPlan {
  readonly id: string
  readonly teamId: string
  readonly teamName: string
  readonly mapId: string
  /** The enemy's side. We play the other one. */
  readonly side: Side
  readonly kind: 'skill' | 'gun' | 'site'
  readonly player: string
  readonly agent: string
  readonly ability: string | null
  readonly gun: Gun | null
  readonly place: string
  readonly at: Vec2
  readonly rounds: number
  readonly of: number
  /** Part of the round it mostly happens in, or null. */
  readonly window: number | null
  readonly habit: string
  readonly proof: string
  readonly op: OperatorNode | null
  readonly smoke: PlanSmoke | null
  readonly tools: readonly PlanTool[]
  /** Where the round goes: the site next to the habit, or their weakest when it is in the middle. */
  readonly near: string | null
  /** The best other site. */
  readonly other: string | null
  /** Why `other`, in numbers. */
  readonly otherProof: string | null
  readonly route: Route
}

const MIN_PLANTS = 8

/** Their weakest site after a plant, without the one to stay away from. */
function weakSite(slice: Slice, side: Side, sites: readonly TacticSite[], not: string | null): { readonly site: string | null; readonly proof: string | null } {
  const counts = side === 'defense' ? siteCounts(slice, side).filter((s) => s.site !== not && s.plants >= MIN_PLANTS) : []
  if (counts.length > 0) {
    const weak = counts.reduce((a, b) => (b.won / b.plants < a.won / a.plants ? b : a))
    return { site: weak.site, proof: `They won ${weak.won} of ${weak.plants} rounds after a plant at ${weak.site.toUpperCase()}` }
  }
  return { site: sites.find((s) => s !== 'mid' && s !== not) ?? null, proof: null }
}

const FAMILIES: Readonly<Record<SkillGroup | 'gun', readonly AbilityFamily[]>> = {
  trap: ['recon', 'damage'],
  recon: ['recon', 'damage', 'flash'],
  smoke: ['recon', 'damage', 'flash'],
  stall: ['recon', 'damage', 'flash'],
  flash: ['recon', 'damage', 'flash'],
  gun: ['flash', 'recon'],
}

/** Two skills at most, from two different players of ours. */
function pickTools(map: MapTactics, ours: Side, target: Vec2, families: readonly AbilityFamily[], players: readonly OurPlayer[], taken: string | null): readonly PlanTool[] {
  const out: PlanTool[] = []
  // The most used pro spot comes first.
  for (const t of spotsAimedAt(map, ours, target, families)) {
    const who = players.find((p) => p.agent === t.agent && p.name !== taken)
    if (who === undefined || out.some((o) => o.who === who.name)) continue
    out.push({
      tacticId: t.id, agent: t.agent, ability: t.ability, who: who.name,
      from: toMap(map.geometry, t.pos), place: t.place, uses: t.n, matches: t.matches,
    })
    if (out.length === 2) break
  }
  return out
}

/** Smokes placed from the map screen, so they reach any angle. */
const smokeOf = (agent: string) =>
  (AGENT_SKILLS[agent] ?? []).find((a) => abilityFamily(a) === 'smoke' && ABILITY_REACH[a]?.mode === 'map') ?? null

const DEFAULT_SMOKER = 'omen'

export interface CounterInput {
  readonly team: ScoutTeam
  readonly mapId: string
  readonly data: TeamMapScout
  readonly slice: Slice
  readonly map: MapTactics
  readonly side: Side
  readonly insight: Insight
  readonly players: readonly OurPlayer[]
}

/** Null when there is nothing to do about it, such as where OTHER teams plant. */
export function buildCounter({ team, mapId, data, slice, map, side, insight, players }: CounterInput): CounterPlan | null {
  if (isOwnTeam(team)) return null
  const ours: Side = side === 'attack' ? 'defense' : 'attack'
  const base = {
    id: [team.id, mapId, side, insight.id].join('|'), teamId: team.id, teamName: team.name, mapId, side,
    habit: insight.text, proof: insight.proof, route: 'through' as Route,
  }
  /** Which site to go to, and the best other one. */
  const sitesFor = (place: string) => {
    const at = map.places.find((p) => p.name === place)!
    // Nobody hits a site from a spawn, and the middle leads to more than one.
    const beside = at.site === 'mid' || /spawn/i.test(at.name) ? null : at.site
    const near = beside ?? (side === 'defense' ? weakSite(slice, side, map.sites, null).site : null)
    const weak = weakSite(slice, side, map.sites, near)
    return { near, other: weak.site, otherProof: weak.proof }
  }
  if (insight.kind === 'site') {
    if (side === 'defense') return null
    const top = siteCounts(slice, side)[0]!
    const spot = map.places.find((p) => p.name === `${top.site.toUpperCase()} Site`)
    if (spot === undefined) return null
    return {
      ...base, kind: 'site', player: team.name, agent: '', ability: null, gun: null, place: spot.name, at: spot.position,
      rounds: top.plants, of: insight.basis, window: null, op: null, smoke: null, tools: [], near: top.site, other: null, otherProof: null,
    }
  }
  if (insight.kind === 'skill') {
    const spot = insight.spot!
    const at = spotPoint(map, slice, side, spot)
    return {
      ...base, kind: 'skill', player: data.players[spot.player]!, agent: spot.agent, ability: spot.ability, gun: null,
      place: spot.place, at, rounds: spot.rounds, of: spot.of, window: mostIn(spot), op: null, smoke: null,
      tools: pickTools(map, ours, at, FAMILIES[groupOf(spot.ability!)!], players, null),
      ...sitesFor(spot.place),
    }
  }
  const gun = insight.show!.show as Gun
  const all: ScoutFilter = { side, show: gun, ability: null, player: null, agent: null, window: null }
  const holder = gunReport(data, slice, gun, all).holders.find((h) => h.player === insight.show!.player && h.agent === insight.show!.agent)!
  // Early is when we meet them first. Later parts only count when early says nothing.
  const seen = holder.windows.find((w) => w.place !== null)
  if (seen === undefined) return null
  const place = map.places.find((p) => p.name === seen.place)!
  const at = spotPoint(map, slice, side, {
    key: '', player: holder.player, agent: holder.agent, ability: null, gun, place: place.name,
    rounds: 0, of: 0, won: 0, wonOf: 0, windows: [],
  })
  const smoker = players.find((p) => smokeOf(p.agent) !== null)
  const sight = smokeFor(map, at, place.plane, ours, smoker ?? null)
  return {
    ...base, kind: 'gun', player: data.players[holder.player]!, agent: holder.agent, ability: null, gun,
    place: place.name, at: sight.op.position, rounds: seen.rounds, of: seen.of, window: seen.window, ...sight,
    tools: pickTools(map, ours, at, FAMILIES.gun, players, smoker?.name ?? null),
    ...sitesFor(place.name),
  }
}

function smokeFor(map: MapTactics, at: Vec2, plane: ElevationPlane, ours: Side, smoker: OurPlayer | null) {
  const spawn = map.places.find((p) => p.name.toLowerCase() === (ours === 'attack' ? 'attacker spawn' : 'defender spawn'))
  const op = guessOperator(map.geometry, at, plane, spawn?.position ?? { x: 500, y: 500 })
  const agent = smoker?.agent ?? DEFAULT_SMOKER
  const ability = smokeOf(agent)!
  const radius = ABILITY_REACH[ability]!.size * map.geometry.unitsPerMeter
  const best = bestSmoke(map.geometry, op, radius)
  const smoke: PlanSmoke | null = best === null ? null : { agent, ability, who: smoker?.name ?? null, radius, center: best.center, pct: best.pct }
  return { op, smoke }
}

/** The plan after the coach moves the OP, turns it, or drags the smoke. */
export function withSight(plan: CounterPlan, map: MapTactics, change: { readonly aim?: number; readonly center?: Vec2; readonly best?: boolean }): CounterPlan {
  const { op, smoke } = plan
  if (op === null || smoke === null) return plan
  const turned: OperatorNode = change.aim === undefined ? op : { ...op, aimAngle: change.aim }
  const found = change.best === true ? bestSmoke(map.geometry, turned, smoke.radius) : null
  const wanted = change.center ?? found?.center ?? smoke.center
  const center = nearestFloor(reachMap(map.geometry), wanted, 8 * map.geometry.unitsPerMeter) ?? smoke.center
  return { ...plan, op: turned, smoke: { ...smoke, center, pct: blockedPct(map.geometry, turned, makeSmoke(turned, center, smoke.radius)) } }
}

function mostIn(spot: SpotCount): number | null {
  const total = spot.windows.reduce((a, b) => a + b, 0)
  const top = spot.windows.indexOf(Math.max(...spot.windows))
  return total >= 5 && spot.windows[top]! / total >= 0.6 ? top : null
}

/** The clearest habits a plan can be made for, best first. */
export function topPlans(input: Omit<CounterInput, 'insight'>, most: number): readonly CounterPlan[] {
  const found = insights(input.data, input.slice, { side: input.side, show: 'all', ability: null, player: null, agent: null, window: null })
  const plans: CounterPlan[] = []
  for (const insight of found) {
    if (plans.length === most) break
    const plan = buildCounter({ ...input, insight })
    // Two calls about one player at one place would say the same thing.
    if (plan !== null && !plans.some((p) => p.player === plan.player && p.place === plan.place)) plans.push(plan)
  }
  return plans
}

/** Saved plans first, then the clearest habits, so there is always something to say. */
export function plansFor(
  match: Omit<CounterInput, 'insight' | 'players' | 'side' | 'slice'>, players: readonly OurPlayer[], saved: readonly CounterPlan[], side: Side, most: number,
): readonly CounterPlan[] {
  const mine = saved.filter((p) => p.side === side && p.teamId === match.team.id && p.mapId === match.mapId)
  const more = topPlans({ team: match.team, mapId: match.mapId, data: match.data, map: match.map, slice: match.data.all, side, players }, most)
  return [...mine, ...more.filter((p) => !mine.some((m) => m.id === p.id))].slice(0, Math.max(most, mine.length))
}

/** Plans from this browser's storage, which an older version may have written. */
export const isSavedPlans = (value: unknown): value is readonly CounterPlan[] => Array.isArray(value) && value.every((p: unknown) => {
  const plan = p as Partial<CounterPlan> | null
  return typeof plan === 'object' && plan !== null && typeof plan.id === 'string' && typeof plan.habit === 'string'
    && typeof plan.of === 'number' && typeof plan.at?.x === 'number' && Array.isArray(plan.tools) && (plan.route === 'through' || plan.route === 'around')
})

// --- the words --------------------------------------------------------------

export interface Call {
  /** What the coach says. */
  readonly say: string
  readonly steps: readonly string[]
  /** What can go wrong, from the same numbers. */
  readonly danger: string
}

const letter = (site: string | null) => (site === null ? 'the site' : site.toUpperCase())
const smoker = (smoke: PlanSmoke) => smoke.who ?? agentName(smoke.agent)
const planPct = (plan: Pick<CounterPlan, 'rounds' | 'of'>) => pctText(plan.rounds, plan.of)
/** Below this a place is only their favourite, not where they usually are. */
const USUAL = 0.4

/** The habit without the numbers, for a button. */
export function shortHabit(plan: CounterPlan): string {
  if (plan.kind === 'site') return `They plant ${letter(plan.near)}`
  return `${plan.player}: ${plan.gun !== null ? gunName(plan.gun) : abilityName(plan.ability!)}, ${plan.place}`
}

export const planTitle = (plan: Pick<CounterPlan, 'teamName' | 'mapId'>) => `${plan.teamName}, ${mapName(plan.mapId)}`

/** The two ways to answer a habit, as button words. */
export function routeNames(plan: CounterPlan): Readonly<Record<Route, string>> | null {
  if (plan.kind === 'site') return null
  if (plan.side === 'attack') return { through: 'Fight it', around: 'Fall back and retake' }
  return plan.other === null ? null : { through: `Break it, hit ${letter(plan.near)}`, around: `Leave it, hit ${letter(plan.other)}` }
}

export function planCall(plan: CounterPlan): Call {
  if (plan.kind === 'site') {
    const site = letter(plan.near)
    return {
      say: `They plant ${site} in ${planPct(plan)} of plants. Best stall skills on ${site}, and call the hit early.`,
      steps: [`Put the best stall skills on ${site}`, `Say it as soon as ${site} gets loud`, 'Keep one player ready to rotate'],
      danger: `${plan.of - plan.rounds} of ${plan.of} plants were at another site. Don't leave them empty`,
    }
  }
  const defending = plan.side === 'attack'
  const thing = plan.gun !== null ? gunName(plan.gun) : abilityName(plan.ability!)
  const habit = plan.gun === null ? `${plan.player} uses ${thing} from ${plan.place} in ${planPct(plan)} of rounds.`
    : plan.rounds / plan.of >= USUAL ? `${plan.player} holds the ${thing} at ${plan.place}.`
      : `${plan.player} has their ${thing}, most often at ${plan.place}.`
  const elsewhere = `In ${plan.of - plan.rounds} of ${plan.of} rounds`
  const danger = plan.rounds === plan.of ? 'It was there every time so far. They can still change it'
    : plan.gun !== null ? `${elsewhere} the ${thing} was somewhere else. Check other angles`
      : `${elsewhere} it was somewhere else or not used. Stay ready`

  if (plan.route === 'around') {
    return defending
      ? {
        say: `${habit} Don't fight there. Fall back, keep your skills, and retake together.`,
        steps: [`Leave ${plan.place} early`, 'Keep two skills for the retake', 'Go back in together, not one by one'],
        danger,
      }
      : {
        say: `${habit} We leave it. Make noise there, then all go ${letter(plan.other)}.`,
        steps: [`One player makes noise near ${plan.place}`, `The other four go ${letter(plan.other)} together`, 'Plant, then watch for the rotate'],
        danger,
      }
  }

  const [first, second] = plan.tools
  const uses = [
    ...(plan.smoke === null ? [] : [`${smoker(plan.smoke)} smokes the view`]),
    ...(first === undefined ? [] : [`${first.who} ${verb(plan, first)}`]),
  ]
  const alone = answer(plan, defending)
  const end = !defending ? `Then we all go ${letter(plan.near)}.` : plan.near === null ? 'Stay in pairs.' : `Two hold ${letter(plan.near)}.`
  return {
    say: `${habit} ${uses.length === 0 ? `${alone}.` : `${uses.join(', then ')}.`} ${end}`,
    steps: [
      ...(plan.smoke === null ? [] : [`${smoker(plan.smoke)}: ${abilityName(plan.smoke.ability)} on the ${thing} view`]),
      ...(first === undefined ? [] : [toolStep(first)]),
      ...(plan.smoke === null && second !== undefined ? [toolStep(second)] : []),
      ...(uses.length === 0 ? [alone] : []),
      !defending ? `All five go ${letter(plan.near)} together. Trade the first kill`
        : `${plan.near === null ? 'Stay in pairs' : `Two players hold ${letter(plan.near)}`}. Trade the first kill`,
    ],
    danger,
  }
}

const toolStep = (t: PlanTool) => `${t.who}: ${abilityName(t.ability)} from ${t.place}`

function verb(plan: CounterPlan, tool: PlanTool): string {
  const family = abilityFamily(tool.ability)
  const trap = plan.ability !== null && groupOf(plan.ability) === 'trap'
  const does = family === 'flash' ? 'flashes it' : family === 'damage' ? (trap ? 'breaks it' : 'hits it') : trap ? 'finds it' : 'checks it'
  return `${does} with ${abilityName(tool.ability)}`
}

/** What everyone does when none of our five has a skill for it. */
function answer(plan: CounterPlan, defending: boolean): string {
  if (plan.ability === null) return "Don't peek one by one"
  const time = ABILITY_REACH[plan.ability]?.time
  const group = groupOf(plan.ability)
  if (group === 'flash') return 'Turn away when it comes'
  if (group === 'trap') return defending ? "Don't flank through there" : 'Shoot it before we go in'
  if (time?.[0] === 'Lasts') return `${defending ? 'Hold back' : 'Wait'} about ${Math.round(time[1])} seconds until it ends`
  return 'Stay hidden until it is used'
}

export const windowText = (window: number | null) => (window === null ? null : WINDOWS[window]!.toLowerCase())

/** Plain text, for a chat. */
export function planText(plan: CounterPlan): string {
  const call = planCall(plan)
  return [call.say, ...call.steps.map((s, i) => `${i + 1}. ${s}`), `Danger: ${call.danger}.`].join('\n')
}
