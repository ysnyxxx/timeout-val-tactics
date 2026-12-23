import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  Copy,
  LogOut,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  Timer,
} from 'lucide-react'

import { GameIcon } from '../common/GameIcons.tsx'
import type { Adjustment, LossReason, Side } from '../../types/tactics.ts'
import {
  ADJUSTMENT_LABELS,
  LOSS_REASON_LABELS,
  resolveCallout,
} from '../../data/sampleData.ts'
import { TIMEOUT_SECONDS, useTimeoutClock } from '../../hooks/useTimeoutClock.ts'
import { MARK_GEOMETRY as G, cropViewBox } from '../../data/timeoutMapCrop.ts'
import {
  BlueprintBackground,
  BlueprintDefs,
  BlueprintRegions,
  BlueprintWalls,
  SiteTints,
} from '../map/BlueprintLayers.tsx'

interface TimeoutModeProps {
  readonly side: Side
  readonly onExit: () => void
  readonly onCopyCallout: (text: string) => void
  /** Sample size backing the pinned recommendation, for the confidence badge. */
  readonly sampleCount: number
}

const LOSS_REASONS: readonly LossReason[] = [
  'picked-by-op',
  'aggro-push',
  'utility-stalled',
  'retake-failed',
]

const ADJUSTMENTS: readonly Adjustment[] = ['fast-execute', 'default-bait', 'mid-split']

const PHASE_LABEL = {
  calm: 'Talk now',
  urgent: 'Wrap it up',
  critical: 'Final seconds',
  ended: 'Time is up',
} as const

/** SVG ids are document-global; the Timeout map namespaces its own. */
const TO_ID = 'to'

export function TimeoutMode(props: TimeoutModeProps) {
  const clock = useTimeoutClock(true)
  const [side, setSide] = useState<Side>(props.side)
  const [lossReason, setLossReason] = useState<LossReason>('picked-by-op')
  const [adjustment, setAdjustment] = useState<Adjustment>('fast-execute')

  const resolved = useMemo(
    () => resolveCallout(side, lossReason, adjustment),
    [side, lossReason, adjustment],
  )
  const script = resolved.script

  const mapViewBox = useMemo(() => cropViewBox(script), [script])

  const pct = (clock.remaining / TIMEOUT_SECONDS) * 100
  const seconds = Math.ceil(clock.remaining)

  return (
    <div className="timeout" role="region" aria-label="60 second tactical timeout">
      <header className="to-header">
        <div className="to-timer-row">
          <Timer size={24} aria-hidden style={{ color: 'var(--fg-1)' }} />
          <span className="to-clock" aria-live="off">
            {String(Math.floor(seconds / 60)).padStart(2, '0')}:
            {String(seconds % 60).padStart(2, '0')}
          </span>
          <span className={`to-phase to-phase--${clock.phase}`} role="status">
            {clock.phase === 'critical' && <AlertTriangle size={13} aria-hidden />}
            {PHASE_LABEL[clock.phase]}
          </span>

          <span style={{ flex: '1 1 auto' }} />

          <button onClick={clock.togglePause} title="Pause (Space)">
            {clock.paused ? <Play size={14} /> : <Pause size={14} />}
            {clock.paused ? 'Resume' : 'Pause'}
          </button>
          <button onClick={clock.reset} title="Restart the timer">
            <RotateCcw size={14} /> Reset 60s
          </button>
          <button onClick={props.onExit} title="Back to sandbox">
            <LogOut size={14} /> Exit Timeout
          </button>
        </div>

        <div
          className="to-bar"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={TIMEOUT_SECONDS}
          aria-valuenow={seconds}
          aria-label="Seconds remaining"
        >
          <div
            className={`to-bar__fill to-bar__fill--${clock.phase}`}
            style={{ width: `${Math.max(0, pct)}%` }}
          />
        </div>
      </header>

      <div className="to-triggers">
        <div>
          <div className="to-trigger__label">1 · Side</div>
          <div className="to-trigger__options">
            {(['attack', 'defense'] as const).map((s) => (
              <button key={s} aria-pressed={side === s} onClick={() => setSide(s)}>
                <GameIcon name={s} /> {s === 'attack' ? 'Attack' : 'Defense'}
              </button>
            ))}
          </div>
        </div>
        <div>
          <div className="to-trigger__label">2 · Why we lost</div>
          <div className="to-trigger__options">
            {LOSS_REASONS.map((reason) => (
              <button
                key={reason}
                aria-pressed={lossReason === reason}
                onClick={() => setLossReason(reason)}
              >
                {LOSS_REASON_LABELS[reason]}
              </button>
            ))}
          </div>
        </div>
        <div>
          <div className="to-trigger__label">3 · Next plan</div>
          <div className="to-trigger__options">
            {ADJUSTMENTS.map((adj) => (
              <button
                key={adj}
                aria-pressed={adjustment === adj}
                onClick={() => setAdjustment(adj)}
              >
                {ADJUSTMENT_LABELS[adj]}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="to-output">
        <div className="to-map">
          <span className="to-map__badge">{script.siteLabel}</span>

          <svg
            viewBox={mapViewBox}
            preserveAspectRatio="xMidYMid meet"
            style={{ width: '100%', height: '100%' }}
            role="img"
            aria-label={`Tactical map for ${script.siteLabel}: one route, two utility marks, one warning`}
          >
            <BlueprintDefs idPrefix={TO_ID} />
            <defs>
              <marker
                id={`${TO_ID}-route`}
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="4.5"
                markerHeight="4.5"
                orient="auto-start-reverse"
              >
                <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--sev-calm)" />
              </marker>
            </defs>

            <BlueprintBackground idPrefix={TO_ID} />
            <BlueprintRegions />
            <SiteTints idPrefix={TO_ID} opacity={0.6} />
            <BlueprintWalls />

            {/* 1 bold route arrow, with a flowing dashed overlay. */}
            <line
              x1={script.routeArrow[0].x}
              y1={script.routeArrow[0].y}
              x2={script.routeArrow[1].x}
              y2={script.routeArrow[1].y}
              stroke="var(--sev-calm)"
              strokeWidth={G.arrowStroke}
              strokeLinecap="round"
              strokeOpacity="0.4"
            />
            <line
              className="to-route"
              x1={script.routeArrow[0].x}
              y1={script.routeArrow[0].y}
              x2={script.routeArrow[1].x}
              y2={script.routeArrow[1].y}
              stroke="var(--sev-calm)"
              strokeWidth={G.arrowStroke}
              strokeLinecap="round"
              strokeDasharray="34 26"
              markerEnd={`url(#${TO_ID}-route)`}
            />

            {/* Exactly 2 numbered utility circles, each captioned. */}
            {script.utilityMarks.map((mark, index) => (
              <g key={`util-${index}`}>
                <circle
                  cx={mark.x}
                  cy={mark.y}
                  r={G.utilityRadius}
                  fill="var(--fg-0)"
                  fillOpacity="0.14"
                  stroke="var(--fg-0)"
                  strokeWidth={G.utilityStroke}
                />
                <text
                  x={mark.x}
                  y={mark.y + 9}
                  textAnchor="middle"
                  fontSize="26"
                  fontWeight="800"
                  fill="var(--fg-0)"
                >
                  {index + 1}
                </text>
                <text
                  x={mark.x}
                  y={mark.y + G.utilityRadius + G.labelGap + G.labelFontSize * 0.8}
                  textAnchor="middle"
                  fontSize={G.labelFontSize}
                  fontWeight="800"
                  letterSpacing="0.08em"
                  fill="var(--fg-0)"
                  stroke="var(--bp-bg)"
                  strokeWidth="6"
                  paintOrder="stroke"
                >
                  {script.utilityLabels[index]}
                </text>
              </g>
            ))}

            {/* 1 warning X - shape-coded, captioned, never colour alone. */}
            <g>
              <line
                x1={script.warningMark.x - G.warningArm}
                y1={script.warningMark.y - G.warningArm}
                x2={script.warningMark.x + G.warningArm}
                y2={script.warningMark.y + G.warningArm}
                stroke="var(--sev-critical)"
                strokeWidth={G.warningStroke}
                strokeLinecap="round"
              />
              <line
                x1={script.warningMark.x + G.warningArm}
                y1={script.warningMark.y - G.warningArm}
                x2={script.warningMark.x - G.warningArm}
                y2={script.warningMark.y + G.warningArm}
                stroke="var(--sev-critical)"
                strokeWidth={G.warningStroke}
                strokeLinecap="round"
              />
              <text
                x={script.warningMark.x}
                y={script.warningMark.y + G.warningArm + G.labelGap + G.labelFontSize * 0.8}
                textAnchor="middle"
                fontSize={G.labelFontSize}
                fontWeight="800"
                letterSpacing="0.08em"
                fill="var(--sev-critical)"
                stroke="var(--bp-bg)"
                strokeWidth="6"
                paintOrder="stroke"
              >
                {script.warningLabelShort}
              </text>
            </g>
          </svg>

          <div className="to-map__legend">
            <span><i className="lg lg--route" /> Route</span>
            <span><i className="lg lg--util" /> Skill</span>
            <span><i className="lg lg--warn" /> Danger</span>
          </div>
        </div>

        <div className="to-callout">
          <div className="row row--wrap" style={{ gap: 6 }}>
            <span
              className={`pill ${
                resolved.quality === 'exact' ? 'pill--ok' : 'pill--low'
              }`}
              title={resolved.matchNote}
            >
              {resolved.quality === 'exact' ? 'Made for this' : 'Closest plan'}
            </span>
            <span className="reaction__n">{props.sampleCount} rounds</span>
            {props.sampleCount < 8 && (
              <span className="pill pill--low">
                <AlertTriangle size={11} aria-hidden /> Few rounds
              </span>
            )}
            <span style={{ flex: '1 1 auto' }} />
            <button onClick={() => props.onCopyCallout(script.script)}>
              <Copy size={14} /> Copy
            </button>
          </div>

          {resolved.quality !== 'exact' && (
            <p style={{ margin: 0, fontSize: 11.5, color: 'var(--fg-2)', lineHeight: 1.5 }}>
              {resolved.matchNote}
            </p>
          )}

          <div className="to-script">{script.script}</div>

          <ol className="to-checklist">
            {script.checklist.map((item, index) => (
              <li key={item}>
                <span className="to-checklist__num">{index + 1}.</span>
                <span>{item}</span>
              </li>
            ))}
          </ol>

          <div className="notice notice--warn">
            <ShieldAlert size={15} aria-hidden style={{ flex: '0 0 auto', marginTop: 1 }} />
            <span>
              <strong>Danger:</strong> {script.warningLabel}
            </span>
          </div>
        </div>
      </div>

      {clock.ended && (
        <div className="to-ended" role="alertdialog" aria-label="Timeout ended">
          <div className="to-ended__title">Time is up. Back to the game</div>
          <div className="row" style={{ gap: 9 }}>
            <button onClick={clock.reset} className="cta-timeout">
              <RotateCcw size={15} /> Restart 60s
            </button>
            <button onClick={props.onExit}>
              <LogOut size={15} /> Back
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
