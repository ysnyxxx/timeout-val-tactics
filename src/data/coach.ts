/**
 * The coach: what went worse than usual in one lost map, what pro rounds show
 * about it, and what to do. `coach.json` holds league totals, built by
 * `scripts/build_coach.py`. With the AI on, an AI model on the server's side writes a
 * plan from the same facts; see `server/coach.ts`.
 */
import type { After, CoachAsk, CoachFact, CoachKey, CoachPlan } from '../coach/facts.ts'
import { isBad } from '../coach/facts.ts'
import type { HabitKey } from './deaths.ts'
import type { Count, Loss, LossesFile, ReasonKey } from './losses.ts'
import { costly, helpful, REASONS, reasons, total } from './losses.ts'
import type { League } from './teams.ts'

interface Habit { readonly usual: number; readonly of: number; readonly with?: After['with']; readonly without?: After['without'] }
export type CoachFile = Readonly<Record<League, { readonly maps: number; readonly habits: Readonly<Record<HabitKey, Habit>> }>>

export async function loadCoach(): Promise<CoachFile> {
  return (await import('./coach.json')).default as unknown as CoachFile
}

const HABITS: Readonly<Record<HabitKey, { readonly title: string; readonly good: string; readonly steps: readonly string[] }>> = {
  traded: {
    title: 'Deaths were not traded', good: 'Traded deaths well',
    steps: ['Move in twos. Stay close enough to shoot the killer right after.', 'When one player goes in, the next one follows at once.'],
  },
  reply: {
    title: 'Died without hitting back', good: 'Hit back before dying',
    steps: ['Check one corner at a time. Do not cross open ground alone.', 'Move after the enemy has seen you.'],
  },
  helped: {
    title: 'Their flashes and scans set up kills', good: 'Avoided their flashes and scans',
    steps: ['Turn away or step behind a wall when the flash comes.', 'Break scan tools, and move after you are scanned.'],
  },
  skillhit: {
    title: 'Their skills hurt us before the fight', good: 'Stayed out of their skills',
    steps: ['Do not wait in the usual spots where fire and grenades land.', 'Let them use those skills first, then go in.'],
  },
  operator: {
    title: 'Too many deaths to the Operator', good: 'Handled the Operator well',
    steps: ['Smoke or flash the long line before anyone looks down it.', 'Do not look down the same line twice.'],
  },
  plantalive: {
    title: 'Too few of us alive at the plant', good: 'Planted with enough players',
    steps: ['Use the skills to get in, not the players. Go in together.', 'After an early death, slow down and regroup before the site.'],
  },
  siteleft: {
    title: 'Too few of us alive when they planted', good: 'Kept enough players for the retake',
    steps: ['When the site is lost, step back and stay alive.', 'Wait for the team, then retake together.'],
  },
}

export interface Advice {
  readonly fact: CoachFact
  readonly title: string
  readonly steps: readonly string[]
  /** Rounds where it went wrong. */
  readonly rounds: readonly number[]
}
export interface Coaching {
  readonly fix: readonly Advice[]
  readonly keep: readonly Advice[]
  readonly killer: CoachAsk['killer']
}

const MIN_CHANCES = 8
/** How far from usual a habit must be: 1.5 times what chance alone moves it. */
const STANDS_OUT = 1.5
const MOST_REASONS = 3
const MOST_HABITS = 3

const isHabit = (key: CoachKey): key is HabitKey => key in HABITS

/** Rounds of our deaths, or plants, where a habit went wrong. */
function roundsOf(loss: Loss, key: CoachKey): readonly number[] {
  if (!isHabit(key)) return loss.seen.flatMap((seen, i) => (seen[key] === false ? [i + 1] : []))
  const wrong = (r: Loss['rounds'][number]): boolean => {
    const dead = r.deaths.filter((d) => d.who.ours && d.killer !== null)
    switch (key) {
      case 'traded': return dead.some((d) => d.alive[0] > 1 && d.traded === null)
      case 'reply': return dead.some((d) => d.back === 0)
      case 'helped': return dead.some((d) => d.helped.length > 0)
      case 'skillhit': return dead.some((d) => d.bySkill)
      case 'operator': return dead.some((d) => d.with === 'operator')
      case 'plantalive': return r.side === 'attack' && r.aliveAtPlant !== null && r.aliveAtPlant < 4
      case 'siteleft': return r.side === 'defense' && r.aliveAtPlant !== null && r.aliveAtPlant < 4
    }
  }
  return loss.rounds.filter((r) => !r.won && wrong(r)).map((r) => r.number)
}

export function coachOf(file: LossesFile, pros: CoachFile, loss: Loss): Coaching {
  const all = reasons(file, loss.league, loss.facts)
  const ofReason = (r: { key: ReasonKey; count: Count; usual: number }, title: string): Advice => ({
    fact: { key: r.key, count: r.count, usual: r.usual / r.count[1], after: null },
    title, steps: REASONS[r.key].steps, rounds: roundsOf(loss, r.key),
  })
  const habits = (Object.keys(HABITS) as HabitKey[]).flatMap((key) => {
    const pro = pros[loss.league].habits[key]
    const count = loss.habits[key]
    if (count[1] < MIN_CHANCES) return []
    const fact: CoachFact = {
      key, count, usual: pro.usual,
      after: pro.with === undefined || pro.without === undefined ? null : { with: pro.with, without: pro.without },
    }
    const chance = Math.sqrt((pro.usual * (1 - pro.usual)) / count[1])
    return [{ fact, far: Math.abs(count[0] / count[1] - pro.usual) / chance }]
  }).filter((h) => h.far >= STANDS_OUT).sort((a, b) => b.far - a.far)
  const ofHabit = ({ fact }: { fact: CoachFact }): Advice => {
    const { title, good, steps } = HABITS[fact.key as HabitKey]
    return { fact, title: isBad(fact) ? title : good, steps, rounds: roundsOf(loss, fact.key) }
  }
  const dead = loss.rounds.flatMap((r) => r.deaths).filter((d) => d.who.ours && d.killer !== null && !d.killer.ours)
  const by = new Map<string, number>()
  for (const d of dead) by.set(d.killer!.agent, (by.get(d.killer!.agent) ?? 0) + 1)
  const top = [...by].sort((a, b) => b[1] - a[1])[0]
  return {
    fix: [
      ...costly(all).slice(0, MOST_REASONS).map((r) => ofReason(r, REASONS[r.key].title)),
      ...habits.filter((h) => isBad(h.fact)).slice(0, MOST_HABITS).map(ofHabit),
    ],
    keep: [
      ...helpful(all).map((r) => ofReason(r, REASONS[r.key].good)),
      ...habits.filter((h) => !isBad(h.fact)).slice(0, 1).map(ofHabit),
    ],
    killer: top === undefined ? null : { agent: top[0], kills: top[1], of: dead.length },
  }
}

/** Only totals of the map: no names, teams, dates or single events. */
export function askOf(loss: Loss, coaching: Coaching): CoachAsk {
  const share = (n: number) => Math.round(n * 1000) / 1000
  return {
    league: loss.league, map: loss.map, score: [total(loss.facts, 'round')[0], loss.score[1]],
    ours: loss.agents, theirs: loss.enemies, killer: coaching.killer,
    facts: [...coaching.fix, ...coaching.keep].map(({ fact }) => ({ ...fact, usual: share(fact.usual) })),
  }
}

/** Asks our server for the AI's plan. */
export async function askCoach(ask: CoachAsk): Promise<CoachPlan> {
  const res = await fetch('/api/coach', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(ask) })
  if (res.status === 429) throw new Error('busy')
  if (!res.ok || !res.headers.get('content-type')?.startsWith('application/json')) throw new Error(`Bad answer (${res.status})`)
  return res.json() as Promise<CoachPlan>
}
