/**
 * TIMEOUT - honest reaction-probability model.
 *
 * Pure TypeScript. ZERO React / DOM / I/O imports. Deterministic: the same
 * input always yields the same output, with no randomness anywhere.
 *
 * WHY THIS FILE IS DELIBERATELY BORING
 *
 * The whole credibility of TIMEOUT rests on not fabricating numbers. GRID
 * gives us cast origin, view direction and movement - it does NOT give ability
 * landing locations, and a 15-game sample gives single-digit n per situation.
 * So this model:
 *
 *   1. always reports n (sampleCount),
 *   2. tags n < 8 as lowSample,
 *   3. REFUSES to emit a probability at all when n < 3,
 *   4. explains itself in evidenceNote, in plain language.
 *
 * A tool that says "not enough data" is worth more to a coach than one that
 * always produces a confident-looking bar.
 */

import type {
  PredictionResult,
  ReactionKind,
} from '../types/tactics.ts'
import {
  INSUFFICIENT_DATA_THRESHOLD,
  LOW_SAMPLE_THRESHOLD,
} from '../types/tactics.ts'

/** The reactions we rank, in stable tie-break order. */
export const REACTION_KINDS: readonly ReactionKind[] = [
  'retreat',
  'reposition',
  'repeek',
]

/** Human labels for the Evidence drawer and the OP Profiler. */
export const REACTION_LABELS: Readonly<Record<ReactionKind, string>> = {
  retreat: 'Retreat',
  reposition: 'Reposition',
  repeek: 'Re-peek',
}

/**
 * How each reaction responds to the share of the angle we have smoked off.
 *
 * This is a documented, hand-set prior - NOT a fitted model. We state it
 * openly rather than implying it was learned from data:
 *   - the more of the angle is blocked, the likelier a player gives it up
 *     (retreat) or rotates off it (reposition),
 *   - and the less likely they hold and re-peek through it.
 *
 * Applied as: weight = baseShare * (1 + sensitivity * blockedFraction)
 * With blockedFraction in [0, 1] and sensitivities in (-1, 1), weights stay
 * strictly non-negative.
 */
export const OCCLUSION_SENSITIVITY: Readonly<Record<ReactionKind, number>> = {
  retreat: 0.5,
  reposition: 0.25,
  repeek: -0.5,
}

/** One observed historical reaction. */
export interface ReactionSample {
  readonly roundId: string
  readonly reaction: ReactionKind
  readonly playerId?: string
}

export interface ReactionModelInput {
  readonly samples: readonly ReactionSample[]
  /** Current planar LOS blocked share, 0..100, from the raycast engine. */
  readonly planarLosBlockedPct: number
}

function roundTo(value: number, places: number): number {
  const f = 10 ** places
  return Math.round(value * f) / f
}

/**
 * Rank the three reactions from historical samples plus the current planar
 * LOS blocked share.
 *
 * Always returns one PredictionResult per reaction in REACTION_KINDS,
 * sorted most-likely first. Ordering is stable: equal probabilities fall back
 * to raw observed count, then to the fixed REACTION_KINDS order.
 *
 * Honesty contract (see module header):
 *   - n < 3  -> probability null, insufficientData true  (no bar is rendered)
 *   - n < 8  -> lowSample true                           (bar is tagged)
 */
export function computeReactionDistribution(
  input: ReactionModelInput,
): readonly PredictionResult[] {
  const { samples } = input

  const n = samples.length
  const lowSample = n < LOW_SAMPLE_THRESHOLD
  const insufficientData = n < INSUFFICIENT_DATA_THRESHOLD

  // Raw observed counts per reaction.
  const counts: Record<ReactionKind, number> = {
    retreat: 0,
    reposition: 0,
    repeek: 0,
  }
  for (const sample of samples) counts[sample.reaction]++

  // Clamp the blocked share defensively - it is UI-sourced.
  const rawPct = Number.isFinite(input.planarLosBlockedPct)
    ? input.planarLosBlockedPct
    : 0
  const blockedPct = Math.min(100, Math.max(0, rawPct))
  const blockedFraction = blockedPct / 100

  // --- Refusal path: too few samples to say anything at all. ---
  if (insufficientData) {
    const note =
      n === 0
        ? 'No historical samples match this situation. No estimate shown.'
        : `Only ${n} historical sample${n === 1 ? '' : 's'} match this ` +
          `situation (minimum ${INSUFFICIENT_DATA_THRESHOLD} required). ` +
          'No estimate shown - this is a data gap, not a prediction of zero.'

    return REACTION_KINDS.map((reaction) => ({
      reaction,
      probability: null,
      sampleCount: n,
      lowSample: true,
      insufficientData: true,
      observedCount: counts[reaction],
      evidenceNote: note,
    })).sort((a, b) => b.observedCount - a.observedCount)
  }

  // --- Estimate path. ---
  const weights: Record<ReactionKind, number> = {
    retreat: 0,
    reposition: 0,
    repeek: 0,
  }
  let totalWeight = 0

  for (const reaction of REACTION_KINDS) {
    const baseShare = counts[reaction] / n
    const adjusted =
      baseShare * (1 + OCCLUSION_SENSITIVITY[reaction] * blockedFraction)
    const weight = Math.max(0, adjusted)
    weights[reaction] = weight
    totalWeight += weight
  }

  const results: PredictionResult[] = REACTION_KINDS.map((reaction) => {
    const baseShare = counts[reaction] / n
    // totalWeight can only be 0 if every count is 0, impossible once n >= 3.
    const probability = totalWeight > 0 ? weights[reaction] / totalWeight : 0

    const basePctText = `${roundTo(baseShare * 100, 1)}%`
    const finalPctText = `${roundTo(probability * 100, 1)}%`
    const sensitivity = OCCLUSION_SENSITIVITY[reaction]
    const direction =
      sensitivity > 0 ? 'up' : sensitivity < 0 ? 'down' : 'unchanged'

    const evidenceNote =
      `${REACTION_LABELS[reaction]}: observed in ${counts[reaction]} of ` +
      `${n} matching round${n === 1 ? '' : 's'} (${basePctText} raw). ` +
      `Adjusted ${direction} to ${finalPctText} for ` +
      `${roundTo(blockedPct, 1)}% planar LOS blocked ` +
      `(hand-set prior, sensitivity ${sensitivity > 0 ? '+' : ''}` +
      `${sensitivity}; 2D approx., not fitted to data).` +
      (lowSample
        ? ` LOW SAMPLE: n=${n} is below ${LOW_SAMPLE_THRESHOLD} - treat as` +
          ' directional only.'
        : '')

    return {
      reaction,
      probability,
      sampleCount: n,
      lowSample,
      insufficientData: false,
      observedCount: counts[reaction],
      evidenceNote,
    }
  })

  return results.sort((a, b) => {
    const pa = a.probability ?? 0
    const pb = b.probability ?? 0
    if (pb !== pa) return pb - pa
    if (b.observedCount !== a.observedCount) {
      return b.observedCount - a.observedCount
    }
    return (
      REACTION_KINDS.indexOf(a.reaction) - REACTION_KINDS.indexOf(b.reaction)
    )
  })
}

/**
 * Convenience accessor for the Live Sim "Top Reaction" KPI card.
 * Returns null when the data is too thin to name a top reaction.
 */
export function topReaction(
  results: readonly PredictionResult[],
): PredictionResult | null {
  const first = results[0]
  if (first === undefined) return null
  if (first.insufficientData || first.probability === null) return null
  return first
}
