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

import type { Adjustment, LossReason, Side } from '../../types/tactics.ts'
import {
  ADJUSTMENT_LABELS,
  LOSS_REASON_LABELS,
  SCHEMATIC_WALLS,
  resolveCallout,
} from '../../data/sampleData.ts'
import { TIMEOUT_SECONDS, useTimeoutClock } from '../../hooks/useTimeoutClock.ts'
import { cropViewBox } from '../../data/timeoutMapCrop.ts'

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
  calm: 'On the board',
  urgent: 'Wrap it up',
  critical: 'Final seconds',
  ended: 'Time expired',
} as const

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

          <button onClick={clock.togglePause} title="Pause or resume (Spacebar)">
            {clock.paused ? <Play size={14} /> : <Pause size={14} />}
            {clock.paused ? 'Resume' : 'Pause'}
          </button>
          <button onClick={clock.reset} title="Reset the countdown to 60 seconds">
            <RotateCcw size={14} /> Reset 60s
          </button>
          <button onClick={props.onExit} title="Return to the Pre-Match Sandbox">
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
                {s === 'attack' ? 'Attack' : 'Defense'}
              </button>
            ))}
          </div>
        </div>
        <div>
          <div className="to-trigger__label">2 · Last Round Loss Reason</div>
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
          <div className="to-trigger__label">3 · Target Adjustment</div>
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
          <svg
            viewBox={mapViewBox}
            preserveAspectRatio="xMidYMid meet"
            style={{ width: '100%', height: '100%' }}
            role="img"
            aria-label="Minimal tactical map: one route, two utility marks, one warning"
          >
            <defs>
              <marker
                id="to-route"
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

            {/* Decluttered geometry: full-height shell only. */}
            {SCHEMATIC_WALLS.filter((w) => w.blocks.includes('elevated')).map((w) => (
              <line
                key={w.id}
                x1={w.a.x}
                y1={w.a.y}
                x2={w.b.x}
                y2={w.b.y}
                stroke="#33415c"
                strokeWidth="4"
                strokeLinecap="round"
              />
            ))}

            {/* 1 bold route arrow */}
            <line
              x1={script.routeArrow[0].x}
              y1={script.routeArrow[0].y}
              x2={script.routeArrow[1].x}
              y2={script.routeArrow[1].y}
              stroke="var(--sev-calm)"
              strokeWidth="11"
              strokeLinecap="round"
              markerEnd="url(#to-route)"
            />

            {/* Exactly 2 numbered utility circles */}
            {script.utilityMarks.map((mark, index) => (
              <g key={`util-${index}`}>
                <circle
                  cx={mark.x}
                  cy={mark.y}
                  r="46"
                  fill="var(--fg-0)"
                  fillOpacity="0.17"
                  stroke="var(--fg-0)"
                  strokeWidth="4"
                />
                <text
                  x={mark.x}
                  y={mark.y + 13}
                  textAnchor="middle"
                  fontSize="38"
                  fontWeight="800"
                  fill="var(--fg-0)"
                >
                  {index + 1}
                </text>
              </g>
            ))}

            {/* 1 warning X - shape-coded, not colour-coded alone */}
            <g>
              <line
                x1={script.warningMark.x - 26}
                y1={script.warningMark.y - 26}
                x2={script.warningMark.x + 26}
                y2={script.warningMark.y + 26}
                stroke="var(--sev-critical)"
                strokeWidth="11"
                strokeLinecap="round"
              />
              <line
                x1={script.warningMark.x + 26}
                y1={script.warningMark.y - 26}
                x2={script.warningMark.x - 26}
                y2={script.warningMark.y + 26}
                stroke="var(--sev-critical)"
                strokeWidth="11"
                strokeLinecap="round"
              />
            </g>
          </svg>
        </div>

        <div className="to-callout">
          <div className="row row--wrap" style={{ gap: 6 }}>
            <span
              className={`pill ${
                resolved.quality === 'exact' ? 'pill--ok' : 'pill--low'
              }`}
              title={resolved.matchNote}
            >
              {resolved.quality === 'exact' ? 'Exact match' : 'Closest match'}
            </span>
            <span className="reaction__n">n={props.sampleCount}</span>
            {props.sampleCount < 8 && (
              <span className="pill pill--low">
                <AlertTriangle size={11} aria-hidden /> Low sample
              </span>
            )}
            <span style={{ flex: '1 1 auto' }} />
            <button onClick={() => props.onCopyCallout(script.script)}>
              <Copy size={14} /> Copy Callout
            </button>
          </div>

          <p style={{ margin: 0, fontSize: 11.5, color: 'var(--fg-2)', lineHeight: 1.5 }}>
            {resolved.matchNote}
          </p>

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
              <strong>Warning X:</strong> {script.warningLabel}
            </span>
          </div>
        </div>
      </div>

      {clock.ended && (
        <div className="to-ended" role="alertdialog" aria-label="Timeout ended">
          <div className="to-ended__title">Timeout Ended — Back to Live</div>
          <div className="row" style={{ gap: 9 }}>
            <button onClick={clock.reset} className="cta-timeout">
              <RotateCcw size={15} /> Restart 60s
            </button>
            <button onClick={props.onExit}>
              <LogOut size={15} /> Back to Sandbox
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
