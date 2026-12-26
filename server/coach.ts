/**
 * The AI coach: a language model writes a plan for the next match from the numbers of one
 * lost map and what pro rounds show about them.
 *
 * The browser sends numbers and short names, never text, and `readAsk` checks
 * every one. The sentences are built here. The answer is checked too: a step
 * must rest on facts it was given, and may not bring numbers of its own.
 */
import type { CoachAsk, CoachFact, CoachKey, CoachPlan, CoachStep } from '../src/coach/facts.ts'
import { COUNTS, factText, isBad, proText } from '../src/coach/facts.ts'

export const ASK_MAX_BYTES = 8 * 1024

/** Turns a request into a plan. */
export type Coach = (ask: CoachAsk) => Promise<CoachPlan>
/** Sends a prompt to a model and gives back its text. */
export type Model = (system: string, prompt: string) => Promise<string>

type Json = Readonly<Record<string, unknown>>
const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value)
const isInt = (value: unknown, most: number): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) <= most
const isShare = (value: unknown): value is number => typeof value === 'number' && value >= 0 && value <= 1
/** One short lowercase word, such as "jett" or "kay/o". */
const isName = (value: unknown): value is string => typeof value === 'string' && /^[a-z/]{2,12}$/.test(value)
const isPair = (value: unknown): value is readonly [unknown, unknown] => Array.isArray(value) && value.length === 2
const isRate = (value: unknown): value is readonly [number, number] => isPair(value) && isShare(value[0]) && isInt(value[1], 1e6)
const isTeam = (value: unknown): value is readonly string[] => Array.isArray(value) && value.length === 5 && value.every(isName)

function readFact(value: unknown): CoachFact | null {
  if (!isObject(value)) return null
  const { key, count, usual, after } = value
  if (typeof key !== 'string' || !Object.hasOwn(COUNTS, key) || !isShare(usual)) return null
  if (!isPair(count) || !isInt(count[1], 500) || !isInt(count[0], count[1]) || count[1] === 0) return null
  if (after !== null && !(isObject(after) && isRate(after.with) && isRate(after.without))) return null
  return {
    key: key as CoachKey, count: [count[0], count[1]], usual,
    after: after === null ? null : { with: after.with as [number, number], without: after.without as [number, number] },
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
  if ((league !== 'vct' && league !== 'gc') || !isName(map) || !isTeam(ours) || !isTeam(theirs)) return null
  if (!isPair(score) || !isInt(score[0], 60) || !isInt(score[1], 60)) return null
  if (!Array.isArray(facts) || facts.length === 0 || facts.length > 12) return null
  const read = facts.map(readFact)
  if (!read.every((f) => f !== null) || new Set(read.map((f) => f.key)).size < read.length) return null
  if (killer !== null && !(isObject(killer) && isName(killer.agent) && isInt(killer.kills, 200) && isInt(killer.of, 300))) return null
  return {
    league, map, score: [score[0], score[1]], ours, theirs, facts: read,
    killer: killer === null ? null : { agent: killer.agent as string, kills: killer.kills as number, of: killer.of as number },
  }
}

export const SYSTEM = `You are a VALORANT coach. Your team just lost a map. Write a plan for the next match.
Rules:
- Use very simple English. Short sentences. No jargon beyond names of agents, skills and map places.
- Use only the facts you are given. Every step names the ids of the facts it rests on.
- Do not write any number, percentage or time that is not in those facts.
- Do not say what happened in a single round, and do not name players or teams. You were not told.
- The pro numbers show what came together, not what caused it. Never promise a result.
- Say which of our agents does what, using skills that agent really has in VALORANT.
- Give 3 steps, the most important first. Each title has at most 8 words, each todo at most 3 sentences.
- Give 2 or 3 short things to practice before the next match.`

const factLine = (fact: CoachFact) => `[${fact.key}] ${isBad(fact) ? 'Worse than usual' : 'Better than usual'}: ${[factText(fact), proText(fact)].filter(Boolean).join(' ')}`

export function promptOf({ league, map, score, ours, theirs, facts, killer }: CoachAsk): string {
  return [
    `Map: ${map}. We lost ${score[0]} to ${score[1]}. League: ${league === 'vct' ? 'VCT' : 'Game Changers'}.`,
    `Our agents: ${ours.join(', ')}. Enemy agents: ${theirs.join(', ')}.`,
    ...(killer === null ? [] : [`The enemy ${killer.agent} got ${killer.kills} of our ${killer.of} deaths.`]),
    'Facts of this map. "Usual" is the average of the league:',
    ...facts.map(factLine),
  ].join('\n')
}

const text = (description: string) => ({ type: 'string', description })
export const SCHEMA = {
  type: 'object',
  properties: {
    summary: text('Why we lost, in 2 short sentences'),
    steps: {
      type: 'array', minItems: 1, maxItems: 4,
      items: {
        type: 'object',
        properties: {
          title: text('What to change, at most 8 words'),
          todo: text('Who does what, at most 3 sentences'),
          facts: { type: 'array', minItems: 1, maxItems: 3, items: { type: 'string', enum: Object.keys(COUNTS) } },
        },
        required: ['title', 'todo', 'facts'],
        additionalProperties: false,
      },
    },
    practice: { type: 'array', maxItems: 3, items: { type: 'string' } },
  },
  required: ['summary', 'steps', 'practice'],
  additionalProperties: false,
}

/** Small counts such as "2 players" are advice. Anything bigger, or a share, must come from the facts. */
const OWN_NUMBERS_UP_TO = 10
function numbersFrom(source: string, written: string): boolean {
  const given = new Set(source.match(/\d+(?:[.,]\d+)*%?/g))
  return (written.match(/\d+(?:[.,]\d+)*%?/g) ?? []).every((n) => given.has(n) || (!n.endsWith('%') && Number(n) <= OWN_NUMBERS_UP_TO))
}
const isLine = (value: unknown, most: number): value is string => typeof value === 'string' && value.trim() !== '' && value.length <= most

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
  const steps = plan.steps.flatMap((step: unknown): CoachStep[] => {
    if (!isObject(step) || !isLine(step.title, 120) || !isLine(step.todo, 600) || !Array.isArray(step.facts)) return []
    const facts = ask.facts.filter((f) => (step.facts as unknown[]).includes(f.key))
    const backed = facts.length > 0 && facts.length === new Set(step.facts).size
    if (!backed || !numbersFrom(facts.map(factLine).join('\n'), `${step.title} ${step.todo}`)) return []
    return [{ title: step.title, todo: step.todo, facts: facts.map((f) => f.key) }]
  }).slice(0, 4)
  if (steps.length === 0 || !isLine(plan.summary, 600) || !numbersFrom(prompt, plan.summary)) return null
  const practice = Array.isArray(plan.practice) ? plan.practice.filter((p): p is string => isLine(p, 240) && numbersFrom(prompt, p)).slice(0, 3) : []
  return { summary: plan.summary, steps, practice }
}

export function modelCoach(model: Model): Coach {
  return async (ask) => {
    const plan = readPlan(await model(SYSTEM, promptOf(ask)), ask)
    if (plan === null) throw new Error('The AI gave no usable plan')
    return plan
  }
}

/** Asks the next coach when one has no usable plan, such as when a free plan's daily limit is reached. */
export function firstOf(coaches: readonly Coach[]): Coach {
  return async (ask) => {
    const errors: string[] = []
    for (const coach of coaches) {
      try {
        return await coach(ask)
      } catch (error) {
        errors.push(String(error))
      }
    }
    throw new Error(errors.join('; '))
  }
}

/**
 * An open model on Groq, whose free plan needs no card. Groq may not train on what it gets, which the
 * hackathon's data licence asks for. The free plan of Gemini does train on it, so it can't be used here.
 */
export function groq(key: string, name = 'openai/gpt-oss-120b'): Model {
  return async (system, prompt) => {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST', signal: AbortSignal.timeout(20_000),
      headers: { 'Authorization': `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: name,
        messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }],
        reasoning_effort: 'low',
        max_completion_tokens: 4000,
        response_format: { type: 'json_schema', json_schema: { name: 'plan', strict: true, schema: withoutCounts(SCHEMA) } },
      }),
    })
    if (!res.ok) throw new Error(`Groq answered ${res.status}: ${(await res.text()).slice(0, 300)}`)
    const answer = await res.json() as { choices?: { message?: { content?: string | null } }[] }
    return answer.choices?.[0]?.message?.content ?? ''
  }
}

/** Groq's strict mode does not list minItems and maxItems. `readPlan` checks the answer anyway. */
export function withoutCounts(schema: object): unknown {
  return JSON.parse(JSON.stringify(schema, (key, value: unknown) => (key === 'minItems' || key === 'maxItems' ? undefined : value)))
}

const TOKEN_URL = 'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token'
const TIMEOUT_MS = 45_000

/** Gemini on Google Cloud, signed in as the account Cloud Run gives the app. No key is stored. */
export function gemini(project: string, name = 'gemini-3.8-flash'): Model {
  const url = `https://aiplatform.googleapis.com/v1/projects/${project}/locations/global/publishers/google/models/${name}:generateContent`
  return async (system, prompt) => {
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
          maxOutputTokens: 4000,
          thinkingConfig: { thinkingLevel: 'LOW' },
          responseFormat: [{ text: { mimeType: 'APPLICATION_JSON', schema: SCHEMA } }],
        },
      }),
    })
    if (!res.ok) throw new Error(`Gemini answered ${res.status}: ${(await res.text()).slice(0, 300)}`)
    const answer = await res.json() as { candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[] }
    return (answer.candidates?.[0]?.content?.parts ?? []).filter((p) => p.thought !== true).map((p) => p.text ?? '').join('')
  }
}
