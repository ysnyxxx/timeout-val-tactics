import { AlertTriangle, CircleSlash, Info, Layers } from 'lucide-react'

import type { PredictionResult } from '../../types/tactics.ts'

/**
 * The "n=" chip. Shown next to EVERY percentage in the app - a coach must
 * always be able to see how many rounds a number rests on.
 */
export function SampleCountBadge({ n }: { readonly n: number }) {
  return (
    <span className="reaction__n" title={`Based on ${n} matching round(s)`}>
      n={n}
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
        <CircleSlash size={11} aria-hidden /> Insufficient data
      </span>
    )
  }
  if (result.lowSample) {
    return (
      <span className="pill pill--low">
        <AlertTriangle size={11} aria-hidden /> Low sample
      </span>
    )
  }
  return (
    <span className="pill pill--ok">
      <Info size={11} aria-hidden /> n ok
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
        <strong>Angle still open.</strong> {operatorLabel} is on an{' '}
        <strong>elevated</strong> plane. Your ground-level smoke does{' '}
        <strong>not</strong> block this sightline. Use the{' '}
        <em>Elevate</em> control on the smoke only if it genuinely reaches that
        height.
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
        <strong>Cast Origin + Aim Cone</strong> is real recorded data (where the
        player stood and looked). The <strong>landing zone</strong> you place in
        the sandbox is your own simulation - GRID does not record where an
        ability landed.
      </span>
    </div>
  )
}
