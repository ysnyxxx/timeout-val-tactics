import { ArrowRight, CircleSlash, X, Zap } from 'lucide-react'

import type { AutoCounterResult } from '../../engine/autoCounter.ts'

interface AutoCounterPillProps {
  readonly result: AutoCounterResult
  readonly onDismiss: () => void
}

function pct(value: number): string {
  return `${value.toFixed(0)}%`
}

/**
 * The before -> after readout for a solver run.
 *
 * Shows the LOS delta, which is pure geometry, and the re-peek delta, which is
 * behavioural and therefore governed by the sample-size rules. When the sample
 * is too thin the re-peek row renders "Insufficient data" rather than a
 * number - the same refusal the Live Sim panel makes.
 */
export function AutoCounterPill({ result, onDismiss }: AutoCounterPillProps) {
  const { before, after, rePeekDelta } = result
  const losDelta = result.losBlockedDelta

  return (
    <div className="auto-pill" role="status">
      <div className="auto-pill__head">
        <Zap size={14} aria-hidden />
        <strong>Auto-Counter</strong>
        <button className="auto-pill__close" onClick={onDismiss} aria-label="Dismiss result">
          <X size={13} />
        </button>
      </div>

      <div className="auto-pill__row">
        <span className="auto-pill__label">LOS blocked</span>
        <span className="mono">{pct(before.losBlockedPct)}</span>
        <ArrowRight size={12} aria-hidden />
        <span className="mono auto-pill__after">{pct(after.losBlockedPct)}</span>
        <span className={`auto-pill__delta${losDelta > 0 ? ' auto-pill__delta--up' : ''}`}>
          {losDelta >= 0 ? '+' : ''}
          {losDelta.toFixed(0)}
        </span>
      </div>

      <div className="auto-pill__row">
        <span className="auto-pill__label">Re-peek</span>
        {rePeekDelta === null || before.rePeekPct === null || after.rePeekPct === null ? (
          <span className="pill pill--none">
            <CircleSlash size={11} aria-hidden /> Insufficient data
          </span>
        ) : (
          <>
            <span className="mono">{pct(before.rePeekPct)}</span>
            <ArrowRight size={12} aria-hidden />
            <span className="mono auto-pill__after">{pct(after.rePeekPct)}</span>
            <span
              className={`auto-pill__delta${rePeekDelta < 0 ? ' auto-pill__delta--up' : ''}`}
            >
              {rePeekDelta >= 0 ? '+' : ''}
              {rePeekDelta.toFixed(0)}
            </span>
          </>
        )}
        <span className="reaction__n">n={before.sampleCount}</span>
      </div>

      <p className="auto-pill__verdict">{result.verdict}</p>
    </div>
  )
}
