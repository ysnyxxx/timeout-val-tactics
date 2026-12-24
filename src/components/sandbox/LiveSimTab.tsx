import { Info, Send, Target } from 'lucide-react'

import type { OperatorNode, PredictionResult } from '../../types/tactics.ts'
import type { SightlineResult } from '../../engine/raycast.ts'
import { REACTION_LABELS } from '../../engine/reactionModel.ts'
import { INSUFFICIENT_DATA_THRESHOLD, LOW_SAMPLE_THRESHOLD } from '../../types/tactics.ts'
import {
  CastOriginNote,
  ConfidencePill,
  ElevatedAngleWarning,
  SampleCountBadge,
} from '../common/SampleBadges.tsx'
import { GameIcon } from '../common/GameIcons.tsx'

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
        <ElevatedAngleWarning operatorLabel={props.operator?.label ?? 'This OP'} />
      )}

      {/* ---- Hero KPI ---- */}
      <section className="hero-kpi">
        <div className="hero-kpi__label"><GameIcon name="operator" size={14} /> OP view blocked</div>
        <div className="hero-kpi__value mono">
          {blocked.toFixed(0)}
          <span className="hero-kpi__unit">%</span>
        </div>
        <div className="hero-kpi__track">
          <div className="hero-kpi__fill" style={{ width: `${blocked}%` }} />
        </div>
        <div className="hero-kpi__foot">
          <span>2D approx. · area-based</span>
          <span>{props.operator?.label ?? 'No OP picked'}</span>
        </div>
      </section>

      <div className="kpi-grid" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
        <div className="kpi" title={`From ${n} rounds`}>
          <div className="kpi__label">They will likely</div>
          <div className={`kpi__value${showNumbers ? '' : ' kpi__value--text'}`}>
            {showNumbers ? REACTION_LABELS[top.reaction] : 'Not sure'}
          </div>
          <div className="kpi__sub">n={n}</div>
        </div>
        <div className="kpi" title="Our guess from how much is blocked">
          <div className="kpi__label">Time you get</div>
          <div className="kpi__value">{timingWindow(blocked)}</div>
          <div className="kpi__sub">estimate</div>
        </div>
      </div>

      {/* ---- Reaction bars: name, n, percentage. Nothing else. ---- */}
      <section>
        <h3 className="panel__title">What they do next</h3>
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
                Insufficient data (n={result.sampleCount}).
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
          <strong>Tip:</strong> {props.counterTip}
        </span>
      </div>

      {/* ---- Methodology: collapsed by default, never removed. ---- */}
      <details className="methodology">
        <summary>
          <Info size={13} aria-hidden /> Methodology &amp; evidence
        </summary>
        <div className="methodology__body">
          <p>
            <strong>Bars:</strong> what they did in past rounds, changed a bit by how much
            your smoke blocks. How much it changes is our guess, not match data.
          </p>
          <p>
            <strong>n</strong> is the number of rounds. Under {LOW_SAMPLE_THRESHOLD} shows &quot;Low sample&quot;.
            Under {INSUFFICIENT_DATA_THRESHOLD} shows no number.
          </p>
          <p>
            <strong>Blocked %:</strong> an estimate from a flat map. Only smokes block the view.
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
