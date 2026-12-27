/**
 * The AI coach for one round: Gemini reads how every player died in it, and
 * says what decided it and what to do instead. Each step names the deaths it is
 * about, and the app shows them under it.
 */
import { GUNS, OTHER_SKILLS } from '../src/coach/arms.ts'
import { PLACES } from '../src/coach/places.ts'
import type { Moment, Part, RoundAsk, RoundFacts, RoundPlan, RoundStep, Use } from '../src/coach/round.ts'
import { ENDINGS, SKILL_PARTS } from '../src/coach/round.ts'
import { AGENT_SKILLS } from '../src/data/agentSkills.ts'
import type { Model } from './coach.ts'
import { ASK_MAX_BYTES, isAgent, isInt, isLine, isObject, isSide, numbersFrom, placesFrom, readAll, readAsk, titled } from './coach.ts'

export const ROUND_MAX_BYTES = ASK_MAX_BYTES + 16 * 1024

export type RoundCoach = (ask: RoundAsk) => Promise<RoundPlan>

const SKILLS = new Set([...Object.values(AGENT_SKILLS).flat(), ...Object.keys(OTHER_SKILLS)])
const isArm = (value: unknown): value is string => typeof value === 'string' && (GUNS.has(value) || value === 'knife' || value === 'melee' || SKILLS.has(value))
const isClock = (value: unknown): value is string => typeof value === 'string' && /^(?:\d:\d\d|\+\d{1,3} s)$/.test(value)
const orNull = <T>(value: unknown, is: (v: unknown) => v is T): value is T | null => value === null || is(value)

/** One round, rebuilt from checked parts, or null. */
export function readRound(value: unknown, map: string): RoundFacts | null {
  if (!isObject(value) || !isObject(value.skills)) return null
  const isPlace = (place: unknown): place is string => PLACES[map]!.includes(place as string)
  const small = (v: unknown): v is number => isInt(v, 1000)
  const { number, side, won, how, seconds, planted, site, aliveAtPlant } = value
  const moments = readAll(value.moments, 24, (m): Moment | null => {
    const parts = readAll(m.parts, 12, (p): Part | null =>
      (isAgent(p.agent) && isArm(p.with) && SKILL_PARTS.includes(p.how as Part['how']) && small(p.amount) ? { agent: p.agent, with: p.with, how: p.how as Part['how'], amount: p.amount } : null))
    const { alive } = m
    if (parts === null || !isClock(m.clock) || typeof m.ours !== 'boolean' || typeof m.head !== 'boolean' || !isAgent(m.agent)) return null
    if (!orNull(m.place, isPlace) || !orNull(m.from, isPlace) || !orNull(m.killer, isAgent) || !orNull(m.with, isArm)) return null
    if (!orNull(m.metres, small) || !orNull(m.traded, small) || !small(m.back)) return null
    if (!Array.isArray(alive) || alive.length !== 2 || !isInt(alive[0], 5) || !isInt(alive[1], 5)) return null
    return {
      clock: m.clock, ours: m.ours, agent: m.agent, place: m.place, killer: m.killer, from: m.from, with: m.with, head: m.head,
      metres: m.metres, alive: [alive[0], alive[1]], traded: m.traded, back: m.back, parts,
    }
  })
  const uses = (list: unknown) => readAll(list, 40, (u): Use | null =>
    (isAgent(u.agent) && typeof u.skill === 'string' && SKILLS.has(u.skill) && isInt(u.times, 50) ? { agent: u.agent, skill: u.skill, times: u.times } : null))
  const [ours, theirs] = [uses(value.skills.ours), uses(value.skills.theirs)]
  if (moments === null || ours === null || theirs === null || !isInt(number, 60) || !isSide(side) || typeof won !== 'boolean' || !small(seconds)) return null
  if (how !== null && !ENDINGS.includes(how as never)) return null
  if (!orNull(planted, isClock) || !orNull(site, (v): v is string => typeof v === 'string' && /^[abc]$/.test(v)) || !orNull(aliveAtPlant, (v): v is number => isInt(v, 5))) return null
  return { number, side, won, how: how as RoundFacts['how'], seconds, planted, site, aliveAtPlant, moments, skills: { ours, theirs } }
}

export function readRoundAsk(text: string): RoundAsk | null {
  let ask: unknown
  try {
    ask = JSON.parse(text)
  } catch {
    return null
  }
  if (!isObject(ask)) return null
  const match = readAsk(JSON.stringify(ask.match ?? null))
  const round = match === null ? null : readRound(ask.round, match.map)
  return match === null || round === null || round.moments.length === 0 ? null : { match, round }
}

const END_TEXT: Readonly<Record<(typeof ENDINGS)[number], (won: boolean) => string>> = {
  bombDefused: (won) => (won ? 'We defused the bomb.' : 'They defused the bomb.'),
  bombExploded: (won) => (won ? 'Our bomb exploded.' : 'Their bomb exploded.'),
  timeExpired: () => 'The time ran out.',
  opponentEliminated: (won) => (won ? 'We killed them all.' : 'They killed us all.'),
}
const at = (place: string | null) => (place === null ? '' : ` at ${place}`)

function momentText(m: Moment): string {
  const [mine, others] = m.ours ? ['our', 'enemy'] : ['enemy', 'our']
  const parts = m.parts.map((p) => {
    const who = `${others} ${titled(p.agent)}`
    if (p.how === 'damage') return `${who} had hit for ${p.amount} with ${titled(p.with)}.`
    return p.how === 'assist' ? `${who} got the assist with ${titled(p.with)}.` : `${who} used ${titled(p.with)} close by just before. It may not have hit.`
  })
  return [
    m.killer === null ? `${mine} ${titled(m.agent)} died${at(m.place)} without a killer.`
      : `${others} ${titled(m.killer)}${at(m.from)} killed ${mine} ${titled(m.agent)}${at(m.place)}${m.with === null ? '' : ` with ${titled(m.with)}`}${m.metres === null ? '' : ` from ${m.metres} m`}${m.head ? ', a headshot' : ''}.`,
    `Alive before: ${m.alive[0]} of us, ${m.alive[1]} of them.`,
    ...parts,
    ...(m.killer === null ? [] : [
      m.back > 0 ? `The dead player had hit the killer for ${m.back}.` : 'The dead player had not hit the killer.',
      m.traded === null ? 'The kill was not traded.' : `The kill was traded ${m.traded} s later.`,
    ]),
  ].join(' ')
}

const usesText = (uses: readonly Use[]) => uses.map((u) => `${titled(u.agent)} ${titled(u.skill)} x${u.times}`).join(', ') || 'none'

/** The round in sentences. Deaths are numbered from 1. */
export function roundText(round: RoundFacts): string {
  return [
    `Round ${round.number}. We were on ${round.side} and ${round.won ? 'won' : 'lost'} after ${round.seconds} seconds.${round.how === null ? '' : ` ${END_TEXT[round.how](round.won)}`}`,
    round.planted === null ? 'The spike was not planted.'
      : `The spike was planted${round.site === null ? '' : ` on ${round.site.toUpperCase()}`} with ${round.planted} on the clock.${round.aliveAtPlant === null ? '' : ` ${round.aliveAtPlant} of us were alive then.`}`,
    'Deaths in order. The time is what the round clock showed, or seconds after the plant with a +:',
    ...round.moments.map((m, i) => `[${i + 1}] ${m.clock}: ${momentText(m)}`),
    `Skills we used: ${usesText(round.skills.ours)}.`,
    `Skills they used: ${usesText(round.skills.theirs)}.`,
  ].join('\n')
}

export const skillList = (agents: readonly string[]) => `Skills: ${[...new Set(agents)].map((a) => `${titled(a)}: ${AGENT_SKILLS[a]!.map(titled).join(', ')}`).join('; ')}.`

export const ROUND_SYSTEM = `You are a VALORANT coach. You look at one round of your team with them, and say what decided it and what to do in the same situation next time.
Rules:
- Use very simple English and short sentences. No jargon beyond names of agents, skills and map places.
- "summary" is 2 or 3 sentences: how the round went, and the moment that decided it.
- Give 1 to 3 steps, the most important first. In a lost round they say what to do instead. In a won round they say what to keep doing and what was risky.
- Every step is about 1 to 3 deaths of the list. Put their numbers in "moments". Do not write [1] or "death 1" in the text. Say who died and where instead.
- Each title has at most 8 words. Each todo says who of our agents does what, where and when, in at most 3 sentences.
- Use a skill only when it is in the list of that agent. Look at which skills we did not use.
- Copy numbers and times exactly. Do not write a number that is not given, and do not guess what players saw, heard or thought.
- "It may not have hit" means nobody knows. Do not say that skill caused a death.
- This is one round. Do not say it always happens, and never promise a result.`

export const ROUND_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string', description: '2 or 3 short sentences' },
    steps: {
      type: 'array', minItems: 1, maxItems: 3,
      items: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'At most 8 words' },
          todo: { type: 'string', description: 'Who does what, where and when, at most 3 sentences' },
          moments: { type: 'array', minItems: 1, maxItems: 3, items: { type: 'integer', minimum: 1 } },
        },
        required: ['title', 'todo', 'moments'],
      },
    },
  },
  required: ['summary', 'steps'],
}

/** The sentences of a text that bring no number and no place of their own. */
export function backed(text: unknown, given: string, map: string, most = 1200): string {
  if (typeof text !== 'string') return ''
  const fits = (line: string) => numbersFrom(given, line) && placesFrom([...PLACES[map]!, 'Mid'], line)
  return text.split(/(?<=[.!?])\s+/).filter(fits).join(' ').slice(0, most).trim()
}

export const roundPrompt = ({ match, round }: RoundAsk) => [
  `Map: ${match.map}. Our agents: ${match.ours.map(titled).join(', ')}. Enemy agents: ${match.theirs.map(titled).join(', ')}.`,
  skillList(match.ours), roundText(round),
].join('\n')

export function readRoundPlan(answer: string, ask: RoundAsk): RoundPlan | null {
  const plan = JSON.parse(answer) as unknown
  if (!isObject(plan) || !Array.isArray(plan.steps)) return null
  const given = roundPrompt(ask)
  const check = (text: unknown) => backed(text, given, ask.match.map)
  const steps = plan.steps.flatMap((step: unknown): RoundStep[] => {
    if (!isObject(step) || !isLine(step.title, 120) || !Array.isArray(step.moments)) return []
    const [title, todo] = [check(step.title), check(step.todo)]
    const moments = [...new Set(step.moments)].filter((n): n is number => isInt(n, ask.round.moments.length) && n > 0).map((n) => n - 1)
    return title === '' || todo === '' || moments.length === 0 ? [] : [{ title, todo, moments: moments.slice(0, 3) }]
  }).slice(0, 3)
  const summary = check(plan.summary)
  return steps.length === 0 || summary === '' ? null : { summary, steps }
}

export function modelRound(model: Model): RoundCoach {
  return async (ask) => {
    const plan = readRoundPlan(await model(ROUND_SYSTEM, roundPrompt(ask), ROUND_SCHEMA), ask)
    if (plan === null) throw new Error('The AI gave no usable plan')
    return plan
  }
}
