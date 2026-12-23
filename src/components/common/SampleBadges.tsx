import { AlertTriangle, CircleSlash, Info, Layers } from 'lucide-react'

import type { PredictionResult } from '../../types/tactics.ts'

/**
 * The round-count chip. Shown next to EVERY percentage in the app - a coach must
 * always be able to see how many rounds a number rests on.
 */
export function SampleCountBadge({ n }: { readonly n: number }) {
  return (
    <span className="reaction__n" title={`From ${n} rounds`}>
      {n} rounds
    </span>
  )
}

/**
 * Confidence pill. Three distinct states, each with its own ICON, BORDER STYLE
 * and TEXT - deuteranopia-safe by construction.
 */
export function ConfidencePill({ result }: { readonly result: PredictionResult }) {
  if (result.insufficientData) {
    return (
      <span className="pill pill--none">
        <CircleSlash size={11} aria-hidden /> Not enough data
      </span>
    )
  }
  if (result.lowSample) {
    return (
      <span className="pill pill--low">
        <AlertTriangle size={11} aria-hidden /> Few rounds
      </span>
    )
  }
  return (
    <span className="pill pill--ok">
      <Info size={11} aria-hidden /> Good data
    </span>
  )
}

/**
 * The elevated-angle honesty warning.
 *
 * Fires when a ground smoke is sitting under an elevated observer and
 * therefore does NOT block that angle. This is the single most important
 * correctness message in the product.
 */
export function ElevatedAngleWarning({ operatorLabel }: { readonly operatorLabel: string }) {
  return (
    <div className="notice notice--warn" role="alert">
      <AlertTriangle size={15} aria-hidden style={{ flex: '0 0 auto', marginTop: 1 }} />
      <span>
        <strong>OP can still see.</strong> {operatorLabel} is up high and your smoke is too
        low. Raise the smoke if it can really reach.
      </span>
    </div>
  )
}

/** Reminder that cast origins are real GRID data and landings are simulated. */
export function CastOriginNote() {
  return (
    <div className="notice notice--elevated">
      <Layers size={15} aria-hidden style={{ flex: '0 0 auto', marginTop: 1 }} />
      <span>
        Cones show where players stood and aimed. Where your skill lands is your guess, not
        match data.
      </span>
    </div>
  )
}
