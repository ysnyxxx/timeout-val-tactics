import { Info, Send, Target } from 'lucide-react'

import type { OperatorNode, PredictionResult } from '../../types/tactics.ts'
import type { SightlineResult } from '../../engine/raycast.ts'
import { OCCLUSION_SENSITIVITY, REACTION_LABELS } from '../../engine/reactionModel.ts'
import { INSUFFICIENT_DATA_THRESHOLD, LOW_SAMPLE_THRESHOLD } from '../../types/tactics.ts'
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
    <div className="panel__body stack" style={{ gap: 11 }}>
      {props.sightline?.elevatedAngleUnblockedWarning === true && (
        <ElevatedAngleWarning operatorLabel={props.operator?.label ?? 'This operator'} />
      )}

      {/* ---- Hero KPI ---- */}
      <section className="hero-kpi">
        <div className="hero-kpi__label">Planar LOS Blocked</div>
        <div className="hero-kpi__value mono">
          {blocked.toFixed(0)}
          <span className="hero-kpi__unit">%</span>
        </div>
        <div className="hero-kpi__track">
          <div className="hero-kpi__fill" style={{ width: `${blocked}%` }} />
        </div>
        <div className="hero-kpi__foot">
          <span>2D approx. · area-based</span>
          <span>{props.operator?.label ?? 'No operator selected'}</span>
        </div>
      </section>

      <div className="kpi-grid" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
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

      {/* ---- Reaction bars: name, n, percentage. Nothing else. ---- */}
      <section>
        <h3 className="panel__title">Predicted Reaction</h3>
        {props.predictions.map((result, index) => (
          <div className="reaction" key={result.reaction}>
            <div className="reaction__head">
              <span className="reaction__name">{REACTION_LABELS[result.reaction]}</span>
              <SampleCountBadge n={result.sampleCount} />
              {(result.insufficientData || result.lowSample) && (
                <ConfidencePill result={result} />
              )}
              <span className="reaction__pct">
                {result.probability === null
                  ? '--'
                  : `${(result.probability * 100).toFixed(0)}%`}
              </span>
            </div>

            {result.probability === null ? (
              <p className="reaction__refusal">
                Observed {result.observedCount} of {result.sampleCount} rounds — below
                our {INSUFFICIENT_DATA_THRESHOLD}-round minimum, so no bar is drawn.
                This is a <strong>data gap</strong>, not a prediction of zero.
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
          </div>
        ))}
      </section>

      <div className="notice notice--info">
        <Target size={15} aria-hidden style={{ flex: '0 0 auto', marginTop: 1 }} />
        <span>
          <strong>Counter tip.</strong> {props.counterTip}
        </span>
      </div>

      {/* ---- Methodology: collapsed by default, never removed. ---- */}
      <details className="methodology">
        <summary>
          <Info size={13} aria-hidden /> Methodology &amp; evidence
        </summary>
        <div className="methodology__body">
          <p>
            <strong>How the bars are produced.</strong> We take each reaction&apos;s raw
            share of the matching rounds, then adjust it for how much of the angle is
            currently smoked off. The adjustment is a <strong>hand-set prior</strong>,
            not a model fitted to data:{' '}
            {Object.entries(OCCLUSION_SENSITIVITY)
              .map(([k, v]) => `${k} ${v > 0 ? '+' : ''}${v}`)
              .join(', ')}
            .
          </p>
          <p>
            <strong>Sample-size rules.</strong> Every percentage carries its{' '}
            <code>n</code>. Below {LOW_SAMPLE_THRESHOLD} rounds an estimate is tagged{' '}
            <em>Low sample</em>. Below {INSUFFICIENT_DATA_THRESHOLD} we show no number
            at all.
          </p>
          <p>
            <strong>Geometry.</strong> Blocked share is a 2D planar approximation over
            two elevation planes, not exact in-game occlusion. Only Smoke occludes;
            Flash and Recon Dart are coverage aids.
          </p>
          {props.predictions.map((result) => (
            <p key={result.reaction} className="methodology__evidence">
              {result.evidenceNote}
            </p>
          ))}
        </div>
      </details>

      <CastOriginNote />

      <button className="util-btn" onClick={props.onSendToTimeout}>
        <Send size={15} /> Send to Timeout
      </button>
    </div>
  )
}
