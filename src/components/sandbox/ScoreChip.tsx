import { formatClock } from '../../data/roster.ts'
import type { RoundPhase } from '../../data/roster.ts'

interface ScoreChipProps {
  readonly t: number
  readonly phase: RoundPhase
  readonly attackScore: number
  readonly defenseScore: number
}

/**
 * Broadcast-style score and phase strip.
 *
 * Team names are deliberately generic placeholders - this is synthetic sample
 * data, not a real fixture, and nothing here should imply otherwise.
 */
export function ScoreChip(props: ScoreChipProps) {
  return (
    <div className="scorechip" role="status" aria-live="off">
      <span className="scorechip__team scorechip__team--atk">TEAM A</span>
      <span className="scorechip__score mono">{props.attackScore}</span>
      <span className="scorechip__sep" aria-hidden />
      <span className="scorechip__clock mono">{formatClock(props.t)}</span>
      <span className="scorechip__phase">· {props.phase.short}</span>
      <span className="scorechip__sep" aria-hidden />
      <span className="scorechip__score mono">{props.defenseScore}</span>
      <span className="scorechip__team scorechip__team--def">TEAM B</span>
    </div>
  )
}
