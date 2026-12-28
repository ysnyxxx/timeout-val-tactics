/**
 * The AI coach: Gemini writes a plan for the next match from the numbers of one
 * lost map and what pro rounds show about them.
 *
 * The browser sends numbers and short names, never text, and `readAsk` checks
 * every one. The sentences are built here. The answer is checked too: a step
 * must rest on facts it was given, and may not bring numbers or places of its own.
 */
import type { CoachAsk, CoachFact, CoachKey, CoachPlan, CoachStep, ProSpot, Where, NextStep, Task } from '../src/coach/facts.ts'
import { COUNTS, factText, isBad, MIN_TIMES, placeText, proText, spotText } from '../src/coach/facts.ts'
import { PLACES } from '../src/coach/places.ts'
import { AGENT_SKILLS } from '../src/data/agentSkills.ts'

export const ASK_MAX_BYTES = 8 * 1024

/** Turns a request into a plan. */
export type Coach = (ask: CoachAsk) => Promise<CoachPlan>
/** Sends a prompt to a model and gives back its text, which is JSON in the form of `schema`. */
export type Model = (system: string, prompt: string, schema: object) => Promise<string>

type Json = Readonly<Record<string, unknown>>
export const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value)
export const isInt = (value: unknown, most: number): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) <= most
const isShare = (value: unknown): value is number => typeof value === 'number' && value >= 0 && value <= 1
const isKey = (value: unknown, of: object): value is string => typeof value === 'string' && Object.hasOwn(of, value)
export const isAgent = (value: unknown): value is string => isKey(value, AGENT_SKILLS)
export const isSide = (value: unknown): value is 'attack' | 'defense' => value === 'attack' || value === 'defense'
const isPair = (value: unknown): value is readonly [unknown, unknown] => Array.isArray(value) && value.length === 2
const isRate = (value: unknown): value is readonly [number, number] => isPair(value) && isShare(value[0]) && isInt(value[1], 1e6)
const isTeam = (value: unknown): value is readonly string[] => Array.isArray(value) && value.length === 5 && value.every(isAgent)

/** Every item read, or null when one is bad or there are too many. */
export function readAll<T>(value: unknown, most: number, read: (item: Json) => T | null): T[] | null {
  if (!Array.isArray(value) || value.length > most) return null
  const items = value.map((item: unknown) => (isObject(item) ? read(item) : null))
  return items.every((item) => item !== null) ? items : null
}

function readFact(value: unknown, map: string): CoachFact | null {
  if (!isObject(value)) return null
  const { key, count, usual, after } = value
  if (!isKey(key, COUNTS) || !isShare(usual)) return null
  if (!isPair(count) || !isInt(count[1], 500) || !isInt(count[0], count[1]) || count[1] === 0) return null
  if (after !== null && !(isObject(after) && isRate(after.with) && isRate(after.without))) return null
  const isPlace = (place: unknown): place is string => PLACES[map]!.includes(place as string)
  const places = readAll(value.places, 3, ({ place, side, times }): Where | null =>
    (isPlace(place) && isSide(side) && isInt(times, 500) && times >= MIN_TIMES ? { place, side, times } : null))
  const spots = readAll(value.spots, 2, ({ agent, skill, place, side }): ProSpot | null =>
    (isAgent(agent) && typeof skill === 'string' && AGENT_SKILLS[agent]!.includes(skill) && isPlace(place) && isSide(side) ? { agent, skill, place, side } : null))
  if (places === null || spots === null) return null
  return {
    key: key as CoachKey, count: [count[0], count[1]], usual,
    after: after === null ? null : { with: after.with as [number, number], without: after.without as [number, number] },
    places, spots,
  }
}

/** The request, rebuilt from checked parts, or null. */
export function readAsk(text: string): CoachAsk | null {
  let ask: unknown
  try {
    ask = JSON.parse(text)
  } catch {
    return null
  }
  if (!isObject(ask)) return null
  const { league, map, score, ours, theirs, facts, killer } = ask
  if ((league !== 'vct' && league !== 'gc') || !isKey(map, PLACES) || !isTeam(ours) || !isTeam(theirs)) return null
  if (!isPair(score) || !isInt(score[0], 60) || !isInt(score[1], 60)) return null
  if (!Array.isArray(facts) || facts.length === 0 || facts.length > 12) return null
  const read = facts.map((fact) => readFact(fact, map))
  if (!read.every((f) => f !== null) || new Set(read.map((f) => f.key)).size < read.length) return null
  if (killer !== null && !(isObject(killer) && isAgent(killer.agent) && isInt(killer.kills, 200) && isInt(killer.of, 300))) return null
  return {
    league, map, score: [score[0], score[1]], ours, theirs, facts: read,
    killer: killer === null ? null : { agent: killer.agent as string, kills: killer.kills as number, of: killer.of as number },
  }
}

/** The rules for the four parts, the same for a round and a match. */
export const PARTS_RULES = `- Each step has a "title" of at most 8 words and four parts:
  - "say": the one sentence the coach says to the team, at most 20 words. It tells the team what to do, not what went wrong.
  - "who": 1 to 3 tasks. Each names one of our agents, the skill it uses from the list of that agent or "none", and what it does and where, in 1 short sentence. Do not give one agent two tasks.
  - "planB": what the team does when the first plan does not work, in 1 or 2 short sentences. It is a different way to play, such as the other site, not the same plan again.
  - "watch": what can go wrong with this plan, in 1 short sentence. No numbers here. The app shows the count itself.`

export const SYSTEM = `You are a VALORANT coach. Your team just lost a map. Write a plan for the next match.
Rules:
- Use very simple English. Short sentences. No jargon beyond names of agents, skills and map places.
- Use only the facts you are given. Every step names the ids of the 1 or 2 facts it fixes, and no others. Use each fact in one step only.
- Say where. Use the places in the facts of that step, spelled the same way. Never name another place or site. If those facts have no place, name none. Only plan B may name a site that is not in them.
- "We died most at" is where the enemy beat us. Say how to play that place better on that side. Use a pro spot when there is one.
- Do not write any number, percentage or time that is not in those facts.
- Do not say what happened in a single round, and do not name players or teams. You were not told.
- The pro numbers show what came together, not what caused it. Never promise a result.
- Give 3 steps, the most important first.
${PARTS_RULES}
- Give 2 or 3 short things to practice before the next match.`

export const titled = (id: string) => (id === 'kay/o' ? 'KAY/O' : id.replace(/(^|-)[a-z]/g, (letter) => letter.toUpperCase().replace('-', ' ')))
/** What each of these agents can use. */
export const skillList = (agents: readonly string[]) => `Skills: ${[...new Set(agents)].map((a) => `${titled(a)}: ${AGENT_SKILLS[a]!.map(titled).join(', ')}`).join('; ')}.`
export const factLine = (fact: CoachFact) => `[${fact.key}] ${isBad(fact) ? 'Worse than usual' : 'Better than usual'}: ${[
  factText(fact), placeText(fact), proText(fact), ...fact.spots.map((s) => spotText(s, titled(s.agent), titled(s.skill))),
].filter(Boolean).join(' ')}`

export function promptOf({ league, map, score, ours, theirs, facts, killer }: CoachAsk): string {
  return [
    `Map: ${map}. We lost ${score[0]} to ${score[1]}. League: ${league === 'vct' ? 'VCT' : 'Game Changers'}.`,
    `Our agents: ${ours.map(titled).join(', ')}. Enemy agents: ${theirs.join(', ')}.`,
    ...(killer === null ? [] : [`The enemy ${killer.agent} got ${killer.kills} of our ${killer.of} deaths.`]),
    'Facts of this map. "Usual" is the average of the league:',
    ...facts.map(factLine),
  ].join('\n')
}

const text = (description: string) => ({ type: 'string', description })
export const PARTS = {
  title: text('What to change, at most 8 words'),
  say: text('One sentence to tell the team'),
  who: {
    type: 'array', minItems: 1, maxItems: 3,
    items: {
      type: 'object',
      properties: { agent: text('One of our agents'), skill: text('A skill of that agent, or none'), todo: text('What it does and where, 1 short sentence') },
      required: ['agent', 'skill', 'todo'],
    },
  },
  planB: text('What to do when it does not work, 1 or 2 short sentences'),
  watch: text('What can go wrong, 1 short sentence'),
}
export const SCHEMA = {
  type: 'object',
  properties: {
    summary: text('Why we lost, in 2 short sentences'),
    steps: {
      type: 'array', minItems: 1, maxItems: 4,
      items: {
        type: 'object',
        properties: {
          ...PARTS,
          facts: { type: 'array', minItems: 1, maxItems: 2, items: { type: 'string', enum: Object.keys(COUNTS) } },
        },
        required: [...Object.keys(PARTS), 'facts'],
      },
    },
    practice: { type: 'array', maxItems: 3, items: { type: 'string' } },
  },
  required: ['summary', 'steps', 'practice'],
}

/** Small counts such as "2 players" are advice. Anything bigger, or a share, must come from the facts. */
const OWN_NUMBERS_UP_TO = 10
export function numbersFrom(source: string, written: string): boolean {
  const given = new Set(source.match(/\d+(?:[.,]\d+)*%?/g))
  return (written.match(/\d+(?:[.,]\d+)*%?/g) ?? []).every((n) => given.has(n) || (!n.endsWith('%') && Number(n) <= OWN_NUMBERS_UP_TO))
}

const EVERYWHERE = [...new Set(Object.values(PLACES).flat())].sort((a, b) => b.length - a.length)
/** "Tree" is a place, "tree" may not be, and neither may the first word of a sentence. "A main" is one, "a main" is not. */
const NAMED = new RegExp(EVERYWHERE.map((name) => {
  const [first, ...rest] = name.split(' ')
  return rest.length === 0 ? `(?<!(?:^|[.!?]) ?)\\b${first}\\b` : `\\b${first} ${rest.map((w) => `[${w[0]!.toUpperCase()}${w[0]!.toLowerCase()}]${w.slice(1)}`).join(' ')}\\b`
}).join('|'), 'g')
const SITE = /\b[BC]\b|(?<=\b(?:at|for|from|hit|hold|into|on|onto|on to|take|to)\s)A\b(?= (?:site|together|with|and|or)\b|[.,]|$)/g
const MIDDLE = /\b[Mm]id\b(?![- ]?(?:round|game|fight|air))/

/** Whether every place in a text is one of those given, or the site one of them belongs to. */
export function placesFrom(given: readonly string[], written: string): boolean {
  const known = new Set(given.map((name) => name.toLowerCase()))
  const named = written.match(NAMED) ?? []
  const rest = written.replace(NAMED, ' ')
  const sites = new Set(given.map((name) => name.split(' ')[0]))
  return named.every((name) => known.has(name.toLowerCase()) || (/^[ABC] [Ss]ite$/.test(name) && sites.has(name[0]!)))
    && (rest.match(SITE) ?? []).every((site) => sites.has(site))
    && (!MIDDLE.test(rest) || given.some((name) => name.startsWith('Mid')))
}
const placesIn = (facts: readonly CoachFact[]) => facts.flatMap((f) => [...f.places, ...f.spots].map((p) => p.place))

export const isLine = (value: unknown, most: number): value is string => typeof value === 'string' && value.trim() !== '' && value.length <= most

/** The sentences of a text that bring no number and no place of their own. */
export function backedBy(given: string, places: readonly string[], value: unknown, most: number): string {
  if (typeof value !== 'string') return ''
  return value.split(/(?<=[.!?])\s+/).filter((line) => numbersFrom(given, line) && placesFrom(places, line)).join(' ').slice(0, most).trim()
}

/** Agents and skills by the names the model reads and writes. */
const idOf = (ids: readonly string[], name: unknown) => ids.find((id) => typeof name === 'string' && titled(id).toLowerCase() === titled(name.trim().toLowerCase().replaceAll(' ', '-')).toLowerCase())

/** The four parts, or null when nothing is left to say or to do. A task for an agent we don't have, or with a skill it doesn't have, is dropped. */
export function readParts(step: Json, ours: readonly string[], check: (text: unknown) => string, checkB = check): NextStep | null {
  const [title, say] = [check(step.title), check(step.say)]
  const busy = new Set<string>()
  const who = (Array.isArray(step.who) ? step.who : []).flatMap((task: unknown): Task[] => {
    if (!isObject(task)) return []
    const agent = idOf(ours, task.agent)
    const todo = check(task.todo)
    if (agent === undefined || busy.has(agent) || todo === '') return []
    const none = task.skill === null || /^(?:none)?$/i.test(String(task.skill).trim())
    const skill = none ? null : idOf(AGENT_SKILLS[agent]!, task.skill)
    if (skill === undefined) return []
    busy.add(agent)
    return [{ agent, skill, todo }]
  }).slice(0, 3)
  return title === '' || say === '' || who.length === 0 ? null : { title, say, who, planB: checkB(step.planB), watch: check(step.watch) }
}

/** The model's answer without anything the facts don't back, or null when too little is left. */
export function readPlan(answer: string, ask: CoachAsk): CoachPlan | null {
  let plan: unknown
  try {
    plan = JSON.parse(answer)
  } catch {
    return null
  }
  if (!isObject(plan) || !Array.isArray(plan.steps)) return null
  const prompt = promptOf(ask)
  const used = new Set<CoachKey>()
  // Plan B can go to the other site.
  const placesB = [...placesIn(ask.facts), ...PLACES[ask.map]!.filter((place) => place.endsWith(' Site'))]
  const steps = plan.steps.flatMap((step: unknown): CoachStep[] => {
    if (!isObject(step) || !isLine(step.title, 120) || !isLine(step.say, 300) || !Array.isArray(step.facts)) return []
    const cited = ask.facts.filter((f) => (step.facts as unknown[]).includes(f.key))
    if (cited.length !== new Set(step.facts).size) return []
    const words = `${step.title}. ${step.say}`
    // A number stands under one step only, and one about the Operator only where the step is about it.
    const facts = cited.filter((f) => !used.has(f.key) && (f.key !== 'operator' || /operator|sniper/i.test(words))).slice(0, 2)
    const given = facts.map(factLine).join('\n')
    if (facts.length === 0 || !numbersFrom(given, words) || !placesFrom(placesIn(facts), words)) return []
    const parts = readParts(step, ask.ours, (part) => backedBy(given, placesIn(facts), part, 300), (part) => backedBy(given, placesB, part, 300))
    if (parts === null) return []
    for (const fact of facts) used.add(fact.key)
    return [{ ...parts, facts: facts.map((f) => f.key) }]
  }).slice(0, 4)
  if (steps.length === 0 || !isLine(plan.summary, 600)) return null
  const fits = (line: string) => numbersFrom(prompt, line) && placesFrom(placesIn(ask.facts), line)
  if (!fits(plan.summary)) return null
  const practice = Array.isArray(plan.practice) ? plan.practice.filter((p): p is string => isLine(p, 240) && fits(p)).slice(0, 3) : []
  return { summary: plan.summary, steps, practice }
}

export function modelCoach(model: Model): Coach {
  return async (ask) => {
    const plan = readPlan(await model(SYSTEM, `${promptOf(ask)}\n${skillList(ask.ours)}`, SCHEMA), ask)
    if (plan === null) throw new Error('The AI gave no usable plan')
    return plan
  }
}

const TOKEN_URL = 'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token'
const TIMEOUT_MS = 45_000

/** Gemini on Google Cloud, signed in as the account Cloud Run gives the app. No key is stored. */
export function gemini(project: string, name = 'gemini-3.8-flash'): Model {
  const url = `https://aiplatform.googleapis.com/v1/projects/${project}/locations/global/publishers/google/models/${name}:generateContent`
  return async (system, prompt, schema) => {
    const signal = AbortSignal.timeout(TIMEOUT_MS)
    const signIn = await fetch(TOKEN_URL, { headers: { 'Metadata-Flavor': 'Google' }, signal })
    if (!signIn.ok) throw new Error(`Could not sign in to Google (${signIn.status})`)
    const { access_token: token } = await signIn.json() as { access_token: string }
    const res = await fetch(url, {
      method: 'POST', signal,
      headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          maxOutputTokens: 6000,
          thinkingConfig: { thinkingLevel: 'LOW' },
          responseFormat: [{ text: { mimeType: 'APPLICATION_JSON', schema } }],
        },
      }),
    })
    if (!res.ok) throw new Error(`Gemini answered ${res.status}: ${(await res.text()).slice(0, 300)}`)
    const answer = await res.json() as { candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[] }
    return (answer.candidates?.[0]?.content?.parts ?? []).filter((p) => p.thought !== true).map((p) => p.text ?? '').join('')
  }
}
