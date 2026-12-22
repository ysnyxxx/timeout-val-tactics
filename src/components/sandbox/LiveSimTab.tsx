import { Send, Target } from 'lucide-react'

import type { OperatorNode, PredictionResult } from '../../types/tactics.ts'
import type { SightlineResult } from '../../engine/raycast.ts'
import { REACTION_LABELS } from '../../engine/reactionModel.ts'
import {
  CastOriginNote,
  ConfidencePill,
  ElevatedAngleWarning,
  SampleCountBadge,
} from '../common/SampleBadges.tsx'

interface LiveSimTabProps {
  readonly operator: OperatorNode | null
  readonly sightline: SightlineResult | null
  readonly predictions: readonly PredictionResult[]
  readonly counterTip: string
  readonly onSendToTimeout: () => void
}

/** Timing window is derived from the blocked share, and labelled as derived. */
function timingWindow(blockedPct: number): string {
  if (blockedPct <= 0) return 'None'
  return `${(1.2 + (blockedPct / 100) * 3.3).toFixed(1)}s`
}

export function LiveSimTab(props: LiveSimTabProps) {
  const blocked = props.sightline?.planarLosBlockedPct ?? 0
  const top = props.predictions[0]
  const n = top?.sampleCount ?? 0
  const showNumbers = top !== undefined && !top.insufficientData

  return (
    <div className="panel__body stack" style={{ gap: 12 }}>
      {props.sightline?.elevatedAngleUnblockedWarning === true && (
        <ElevatedAngleWarning
          operatorLabel={props.operator?.label ?? 'This operator'}
        />
      )}

      <div className="kpi-grid">
        <div className="kpi" title="Planar line-of-sight blocked, 2D planar approximation - not exact in-game occlusion">
          <div className="kpi__label">LOS Blocked</div>
          <div className="kpi__value" style={{ color: 'var(--sev-calm)' }}>
            {blocked.toFixed(1)}%
          </div>
          <div className="kpi__sub">2D approx. · area</div>
        </div>
        <div className="kpi" title={`Most likely reaction, from n=${n} matching rounds`}>
          <div className="kpi__label">Top Reaction</div>
          <div className={`kpi__value${showNumbers ? '' : ' kpi__value--text'}`}>
            {showNumbers ? REACTION_LABELS[top.reaction] : 'No estimate'}
          </div>
          <div className="kpi__sub">n={n}</div>
        </div>
        <div className="kpi" title="Derived from the blocked share - not a measured timing">
          <div className="kpi__label">Timing Window</div>
          <div className="kpi__value">{timingWindow(blocked)}</div>
          <div className="kpi__sub">derived</div>
        </div>
      </div>

      <section>
        <h3 className="panel__title">Predicted Reaction</h3>
        {props.predictions.map((result, index) => (
          <div className="reaction" key={result.reaction}>
            <div className="reaction__head">
              <span className="reaction__name">{REACTION_LABELS[result.reaction]}</span>
              <SampleCountBadge n={result.sampleCount} />
              <ConfidencePill result={result} />
              <span className="reaction__pct">
                {result.probability === null
                  ? '--'
                  : `${(result.probability * 100).toFixed(1)}%`}
              </span>
            </div>

            {result.probability === null ? (
              <p
                style={{
                  margin: '7px 0 0',
                  fontSize: 12,
                  color: 'var(--fg-1)',
                  lineHeight: 1.5,
                }}
              >
                Observed {result.observedCount} time(s) in {result.sampleCount}{' '}
                matching round(s). Below our 3-round minimum, so we show no
                number - this is a <strong>data gap</strong>, not a prediction
                of zero.
              </p>
            ) : (
              <div className="bar">
                <div
                  className={`bar__fill${index === 1 ? ' bar__fill--rank2' : ''}${
                    index === 2 ? ' bar__fill--rank3' : ''
                  }`}
                  style={{ width: `${result.probability * 100}%` }}
                />
              </div>
            )}

            <details className="evidence">
              <summary>Evidence</summary>
              <div className="evidence__body">{result.evidenceNote}</div>
            </details>
          </div>
        ))}
      </section>

      <div className="notice notice--info">
        <Target size={15} aria-hidden style={{ flex: '0 0 auto', marginTop: 1 }} />
        <span>
          <strong>Counter tip.</strong> {props.counterTip}
        </span>
      </div>

      <CastOriginNote />

      <button className="util-btn" onClick={props.onSendToTimeout}>
        <Send size={15} /> Send to Timeout
      </button>
    </div>
  )
}
