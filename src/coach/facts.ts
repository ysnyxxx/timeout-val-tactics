/**
 * The facts a coach works from, and how they are said. The app and the server
 * both use this file: the browser sends only numbers and short names,
 * and the server turns them into the same sentences. So nobody can send the AI
 * a text of their own, and no single event of a match leaves the browser.
 *
 * No imports, so the server can run it as it is.
 */

/** Put after "8 of 23". */
export const COUNTS = {
  pistol: 'opening rounds won (first 2 of each half)',
  firstkill: 'rounds with the first kill',
  ahead: 'rounds won after getting the first kill',
  behind: 'rounds won after losing the first player',
  plant: 'attack rounds with a plant',
  postplant: 'rounds won after the plant',
  hold: 'defense rounds without a plant',
  retake: 'rounds won after they planted',
  twoup: 'rounds won with 2 or more extra players',
  clutch: 'rounds won with one player left',
  gear: 'rounds won with clearly better guns',
  traded: 'deaths traded within 5 seconds',
  reply: 'deaths where we hurt the killer too',
  helped: 'deaths after an enemy flash, scan or stun got an assist',
  skillhit: 'deaths with damage from an enemy skill',
  operator: 'deaths to an Operator',
  plantalive: 'plants with 4 or 5 of us alive',
  siteleft: 'enemy plants with 4 or 5 of us alive',
} as const
export type CoachKey = keyof typeof COUNTS

/** More of these is bad. */
const LESS_IS_BETTER: ReadonlySet<CoachKey> = new Set(['helped', 'skillhit', 'operator'])
export const isBad = ({ key, count: [n, of], usual }: CoachFact) => (LESS_IS_BETTER.has(key) ? n / of > usual : n / of < usual)

/** What followed in the league when it did and did not happen, as [share, how often it was counted]. */
export interface After { readonly with: readonly [number, number]; readonly without: readonly [number, number] }
/** A named place where it went wrong, on our side of the map, with how often. */
export interface Where { readonly place: string; readonly side: 'attack' | 'defense'; readonly times: number }
/** Where pros use a skill of one of our agents for this. */
export interface ProSpot { readonly agent: string; readonly skill: string; readonly place: string; readonly side: 'attack' | 'defense' }
/** Fewer than this says too little, and would be close to telling single events. */
export const MIN_TIMES = 3

export interface CoachFact {
  readonly key: CoachKey
  readonly count: readonly [times: number, of: number]
  /** The usual share in the league, 0 to 1. */
  readonly usual: number
  readonly after: After | null
  readonly places: readonly Where[]
  readonly spots: readonly ProSpot[]
}

/** What the app sends for one lost map. */
export interface CoachAsk {
  readonly league: 'vct' | 'gc'
  readonly map: string
  readonly score: readonly [ours: number, theirs: number]
  readonly ours: readonly string[]
  readonly theirs: readonly string[]
  readonly facts: readonly CoachFact[]
  /** The enemy agent with the most kills. */
  readonly killer: { readonly agent: string; readonly kills: number; readonly of: number } | null
}

/** What one of our agents does. `skill` is null for a move without one. */
export interface Task { readonly agent: string; readonly skill: string | null; readonly todo: string }
/** One piece of advice, ready to say. The app shows the four parts under the same names each time. */
export interface NextStep {
  readonly title: string
  /** Say this. */
  readonly say: string
  /** Who does what. */
  readonly who: readonly Task[]
  readonly planB: string
  /** Watch out. */
  readonly watch: string
}
export interface CoachStep extends NextStep { readonly facts: readonly CoachKey[] }
export interface CoachPlan { readonly summary: string; readonly steps: readonly CoachStep[]; readonly practice: readonly string[] }

const pct = (share: number) => `${Math.round(100 * share)}%`

const AFTER: Readonly<Partial<Record<CoachKey, readonly [yes: string, no: string]>>> = {
  traded: ['when they traded their first death', 'when they did not'],
  plantalive: ['after a plant with 4 or 5 alive', 'with fewer alive'],
  siteleft: ['after an enemy plant with 4 or 5 alive', 'with fewer alive'],
}

/** "We died there most at: A Main on defense (5), Tree on defense (3)." Null when no place stands out. */
export function placeText({ key, places }: CoachFact): string | null {
  if (places.length === 0) return null
  const what = key === 'hold' || key === 'retake' ? 'They planted most on' : key === 'firstkill' || key === 'behind' ? 'Our first player died most at' : 'We died most at'
  return `${what}: ${places.map((p) => `${p.place} on ${p.side} (${p.times} times)`).join(', ')}.`
}

/** "Pro spot: Sova Recon Bolt from B Tower on defense." */
export const spotText = ({ place, side }: ProSpot, agent: string, skill: string) => `Pro spot: ${agent} ${skill} from ${place} on ${side}.`

/** "15 of 77 deaths traded within 5 seconds. Usual: 28%." */
export const factText = ({ key, count: [n, of], usual }: CoachFact) => `${n} of ${of} ${COUNTS[key]}. Usual: ${pct(usual)}.`

const FEW = 8
/** How often it was not like that, so nobody takes a habit for a rule. "In this match, this was not the problem in 57 of 77 deaths." */
export function exceptionText(fact: CoachFact): string {
  const { key, count: [n, of] } = fact
  const [, what] = /^((?:\w+ )?(?:deaths|rounds|plants))/.exec(COUNTS[key])!
  const well = LESS_IS_BETTER.has(key) ? of - n : n
  const text = !isBad(fact) ? `In this match, this still went wrong in ${of - well} of ${of} ${what}.`
    : well === 0 ? `In this match, this was the problem in all ${of} ${what}.` : `In this match, this was not the problem in ${well} of ${of} ${what}.`
  return of < FEW ? `${text} Low sample.` : text
}

/** What pro rounds show about it, or null. */
export function proText({ key, after }: CoachFact): string | null {
  const words = AFTER[key]
  if (after === null || words === undefined) return null
  const n = (after.with[1] + after.without[1]).toLocaleString('en-US')
  return `Teams of this league won ${pct(after.with[0])} of rounds ${words[0]}, and ${pct(after.without[0])} ${words[1]} (from ${n} rounds).`
}
