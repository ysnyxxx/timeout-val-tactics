import type { Phase, Stage, Tactic } from '../../data/tactics.ts'
import {
  LATE_BEGINS, markerPhase, markerSeconds, MOMENTS, phaseHint, phaseLabel, ROUND_SECONDS, STAGES, START_ENDS,
} from '../../data/tactics.ts'
import type { Side } from '../../types/tactics.ts'
import { GameIcon } from '../common/GameIcons.tsx'

const SPIKE_SECONDS = 45

/** Seconds each part of the line covers, and the time written where it begins. */
const PARTS: Readonly<Record<Stage, { from: number; to: number; time: string }>> = {
  setup: { from: 0, to: 1, time: 'Buy' },
  start: { from: 0, to: START_ENDS, time: '1:40' },
  mid: { from: START_ENDS, to: LATE_BEGINS, time: '1:25' },
  late: { from: LATE_BEGINS, to: ROUND_SECONDS, time: '0:30' },
  postplant: { from: 0, to: SPIKE_SECONDS, time: 'Plant, then 45 s' },
}

interface RoundBarProps {
  readonly side: Side
  readonly phase: Phase | null
  /** The phase scrolled to in the list on the right. It is marked, but filters nothing. */
  readonly near: Phase | null
  readonly onPhase: (phase: Phase | null) => void
  /** Spots on the map; each gets a dot at its usual time. */
  readonly tactics: readonly Tactic[]
  readonly hoveredId: string | null
}

/** The round as one coloured line. Click a part to see only the skills used then. */
export function RoundBar({ side, phase, near, onPhase, tactics, hoveredId }: RoundBarProps) {
  const button = (p: Phase) => (
    <button
      key={p} data-phase={p} aria-pressed={phase === p} data-near={near === p} title={phaseHint(p)}
      onClick={() => onPhase(phase === p ? null : p)}
    >
      <GameIcon name={p} size={13} /> {phaseLabel(p, side)}
    </button>
  )
  const dots = tactics.map((t) => ({ id: t.id, stage: markerPhase(t, phase), seconds: markerSeconds(t, phase) }))

  return (
    <div className="round-bar" data-guide="round" role="group" aria-label="Round timeline" data-picked={(phase ?? near) !== null}>
      <div className="round-bar__line">
        {STAGES.map(button)}
        {STAGES.map((stage) => {
          const { from, to, time } = PARTS[stage]
          return (
            <span key={stage} data-phase={stage}>
              <span className="round-bar__dots" aria-hidden>
                {dots.map(({ id, stage: at, seconds }) =>
                  at === stage && seconds !== null ? (
                    <i
                      key={id} data-on={id === hoveredId}
                      style={{ left: `${Math.min(100, Math.max(0, (100 * (seconds - from)) / (to - from)))}%` }}
                    />
                  ) : null,
                )}
              </span>
              <span className="round-bar__time">{time}</span>
            </span>
          )
        })}
      </div>
      <div className="round-bar__any">
        Any time: {MOMENTS.map(button)}
      </div>
    </div>
  )
}
