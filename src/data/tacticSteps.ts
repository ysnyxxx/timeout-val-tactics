/**
 * Who does what in a pro spot: the agent, and the teammate of the combo that is
 * open. Ends are an ESTIMATE, as in `skillGoals.ts`. When only the aim is
 * known, the step has an example to drag, marked as not known.
 */
import { cast, proUse } from '../engine/cast.ts'
import type { Use } from '../engine/cast.ts'
import type { ReachMap } from '../engine/reach.ts'
import { angleTo, clampTarget, firstWall, nearestFloor, onFloor, step as move } from '../engine/reach.ts'
import type { Vec2 } from '../types/tactics.ts'
import { ABILITY_REACH } from './abilityReach.ts'
import { placeAt } from './mapAreas.ts'
import { goalKind } from './skillGoals.ts'
import type { Aim, Combo, Goal, MapTactics, Tactic } from './tactics.ts'
import { abilityFamily, abilityName, agentName, toMap } from './tactics.ts'

/** A combo skill used less than this apart counts as the same moment, in seconds. */
const TOGETHER_S = 0.5
/** An example may turn this far from the aim to find its place. */
const MOST_OFF = Math.PI / 12

export interface TacticStep {
  /** The agent of the spot itself, not the teammate. */
  readonly own: boolean
  readonly agent: string
  readonly ability: string
  /** Where the agent stands, or null when that changes too much. */
  readonly from: Vec2 | null
  readonly place: string | null
  readonly aim: Aim | null
  /** Where the skill goes, most used first. */
  readonly ends: readonly { readonly at: Vec2; readonly place: string; readonly n: number }[]
  /** Uses that stood at `place`, when it is not all of them. */
  readonly stands: number | null
  /** Uses behind `ends`. */
  readonly of: number
  /** The path, for skills that fly straight on. */
  readonly path: Use | null
  readonly pathEnd: Vec2 | null
  /** Only the aim is known. This is one way it could go, to look at and to drag. Never a landing spot from the data. */
  readonly example: Use | null
  /** Seconds after the step before, 0 when both happen together or for the first. */
  readonly after: number
  /** What the agent does, in one sentence. */
  readonly text: string
}

/** The steps in the order pros use them. */
export function tacticSteps(map: MapTactics, reach: ReachMap, t: Tactic, combo: Combo | null): readonly TacticStep[] {
  const step = (
    own: boolean, { agent, ability, at, place, aim }: Pick<Combo, 'agent' | 'ability' | 'at' | 'place' | 'aim'>,
    goals: readonly Goal[], of: number,
  ): TacticStep => {
    const from = at === null ? null : toMap(map.geometry, at)
    const angle = aim === null ? null : (aim.deg * Math.PI) / 180
    const spec = ABILITY_REACH[ability]!
    const use = from === null || goals.length > 0 ? null : proUse(spec, from, angle, reach.metre)
    const shown = use === null ? null : cast(reach, ability, spec, use)
    // A path that finds no place to go off here says nothing, so only the arrow is left.
    const works = shown !== null && shown.end !== null ? use : null
    const example = from === null || angle === null || goals.length > 0 || goalKind(ability) === 'path' ? null : exampleUse(reach, ability, from, angle)
    const path = example === null ? works : null
    const pathEnd = goalKind(ability) === 'path' && shown !== null && shown.end !== null ? shown.line.at(-1)! : null
    const base = {
      own, agent, ability, from, place, aim, of, path, pathEnd, example, after: 0,
      stands: !own && from !== null && combo!.stands < of ? combo!.stands : null,
      ends: goals.map((g) => ({ at: toMap(map.geometry, g.at), place: g.place, n: g.n })),
    }
    return { ...base, text: sayStep(base, map, reach) }
  }
  // In the combo the skill may go to another place than usual.
  const inCombo = combo !== null && combo.ownGoals.length > 0
  const mine = step(true, { ...t, at: t.pos }, inCombo ? combo.ownGoals : t.goals, inCombo ? combo.n : t.n)
  if (combo === null) return [mine]
  const mate = step(false, combo, combo.goals, combo.n)
  const gap = Math.abs(combo.offset) < TOGETHER_S ? 0 : Math.abs(combo.offset)
  return combo.offset < 0 && gap > 0 ? [mate, { ...mine, after: gap }] : [mine, { ...mate, after: gap }]
}

/** How far the example goes for skills that are not thrown, in metres. */
const EXAMPLE_M = 14

/** The skill used the way they aimed, at a flat throw's distance, or null when it can't work there. */
function exampleUse(reach: ReachMap, ability: string, at: Vec2, angle: number): Use | null {
  const spec = ABILITY_REACH[ability]!
  const from = nearestFloor(reach, at, 3 * reach.metre)
  if (from === null || spec.mode === 'self' || spec.mode === 'map') return null
  const wall = spec.mode === 'throw' ? (firstWall(reach, from, angle)?.d ?? Infinity) - reach.metre : Infinity
  const far = Math.max(reach.metre, Math.min((spec.flat ?? EXAMPLE_M) * reach.metre, wall))
  const to = clampTarget(reach, spec, from, move(from, angle, spec.floor ? spec.range * reach.metre : far))
  // The nearest wall can be to the side. Then it is not where they aimed.
  const off = Math.abs(Math.atan2(Math.sin(angleTo(from, to) - angle), Math.cos(angleTo(from, to) - angle)))
  if (off > MOST_OFF) return null
  const use = { from, to, choice: 0, bend: 0 }
  return cast(reach, ability, spec, use).end === null ? null : use
}

function sayStep(s: Omit<TacticStep, 'text'>, map: MapTactics, reach: ReachMap): string {
  const who = `${agentName(s.agent)}${s.place === null ? '' : ` stands at ${s.place} and`}`
  const skill = abilityName(s.ability)
  if (s.ends.length > 0) {
    const [a, b] = s.ends.map((e) => e.place)
    const places = b === undefined ? a : a === b ? `2 spots at ${a}` : `${a} and ${b}`
    return abilityFamily(s.ability) === 'smoke' ? `${who} smokes ${places} with ${skill}.` : `${who} uses ${skill} on ${places}.`
  }
  if (s.pathEnd !== null) {
    const to = placeAt(map.areas, map.geometry, s.pathEnd)
    return `${who} uses ${skill} ${to === s.place ? `inside ${to}` : `${onFloor(reach, s.pathEnd) ? 'to' : 'toward'} ${to}`}.`
  }
  return `${who} uses ${skill}${s.aim !== null && s.from !== null && goalKind(s.ability) !== 'near' ? s.example === null ? ' along the arrow' : ' along the line' : ''}.`
}

/** Why a step has no end on the map, or null when it has one. */
export function noEndText(s: TacticStep): string | null {
  if (s.ends.length > 0 || s.pathEnd !== null) return null
  const kind = goalKind(s.ability)
  if (s.example !== null) return 'The match data shows the aim, not where it lands. The line is an example. Drag the skill icon to your own spot.'
  if (kind === 'near') return null
  if (kind === 'screen') return 'It is placed on the map screen. The match data does not say where.'
  if (kind === 'spot') return 'No usual spot for it stands out in the match data.'
  return s.aim === null ? 'The aim changes from round to round.' : 'The match data does not say how far it goes.'
}

export const afterText = (after: number) => (after === 0 ? 'At the same time' : `${after.toFixed(1)} s later`)
