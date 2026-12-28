/**
 * One round of a lost map, as the app sends it to the AI: agents, places,
 * weapons and times. Never names of players or teams, dates or the match.
 *
 * Only types are imported, so the server can run it as it is.
 */
import type { Side } from './chat.ts'
import type { CoachAsk, CoachKey, NextStep } from './facts.ts'

export const ENDINGS = ['bombDefused', 'bombExploded', 'timeExpired', 'opponentEliminated'] as const
export const SKILL_PARTS = ['damage', 'assist', 'near'] as const

/** An enemy skill or gun around a death: it did damage, got the assist, or was only used close by. */
export interface Part { readonly agent: string; readonly with: string; readonly how: (typeof SKILL_PARTS)[number]; readonly amount: number }

export interface Moment {
  /** As the app shows it: "1:08", or "+5 s" after the plant. */
  readonly clock: string
  readonly ours: boolean
  readonly agent: string
  readonly place: string | null
  readonly killer: string | null
  readonly from: string | null
  readonly with: string | null
  readonly head: boolean
  readonly metres: number | null
  /** Players left of [our team, the enemy], before this death. */
  readonly alive: readonly [number, number]
  /** Seconds until a teammate got the killer. */
  readonly traded: number | null
  /** Damage done to the killer. */
  readonly back: number
  readonly parts: readonly Part[]
}

export interface RoundFacts {
  readonly number: number
  readonly side: Side
  readonly won: boolean
  readonly how: (typeof ENDINGS)[number] | null
  readonly seconds: number
  /** The round clock at the plant, or null without one. */
  readonly planted: string | null
  readonly site: string | null
  readonly aliveAtPlant: number | null
  readonly moments: readonly Moment[]
  readonly skills: { readonly ours: readonly Use[]; readonly theirs: readonly Use[] }
}
export interface Use { readonly agent: string; readonly skill: string; readonly times: number }

export interface RoundAsk { readonly match: CoachAsk; readonly round: RoundFacts }
/** `moments` are positions in `RoundFacts.moments`, so the app can show what a step is about. */
export interface RoundStep extends NextStep {
  readonly moments: readonly number[]
  /** The part of the whole match it belongs to, for how often it happened. */
  readonly fact: CoachKey | null
}
export interface RoundPlan { readonly summary: string; readonly steps: readonly RoundStep[] }
