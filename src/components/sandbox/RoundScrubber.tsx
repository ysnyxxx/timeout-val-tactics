import { Pause, Play } from 'lucide-react'

import {
  ROUND_LENGTH,
  ROUND_PHASES,
  formatClock,
  phaseSegments,
  scrubPct,
} from '../../data/roster.ts'
import type { RoundPhase } from '../../data/roster.ts'
import type { PlaybackSpeed } from '../../hooks/useRoundTimeline.ts'

interface RoundScrubberProps {
  readonly t: number
  readonly onSeek: (t: number) => void
  readonly playing: boolean
  readonly onTogglePlay: () => void
  readonly speed: PlaybackSpeed
  readonly onCycleSpeed: () => void
  readonly phase: RoundPhase
}

export function RoundScrubber(props: RoundScrubberProps) {
  const pct = scrubPct(props.t)

  return (
    <div className="scrub">
      <button
        className="scrub__play"
        onClick={props.onTogglePlay}
        aria-label={props.playing ? 'Pause playback' : 'Play round'}
        title={props.playing ? 'Pause' : 'Play the round'}
      >
        {props.playing ? <Pause size={14} /> : <Play size={14} />}
      </button>

      <span className="scrub__clock mono">
        {formatClock(props.t)}
        <span className="scrub__total"> / {formatClock(ROUND_LENGTH)}</span>
      </span>

      <div className="scrub__track">
        <div className="scrub__segments" aria-hidden>
          {phaseSegments().map(({ phase, pct: width }) => (
            <span
              key={phase.id}
              className={`scrub__seg scrub__seg--${phase.short.toLowerCase()}`}
              style={{ width: `${width}%` }}
              title={phase.label}
            />
          ))}
        </div>

        {/* Tick markers for the authored beats. */}
        {ROUND_PHASES.map((phase) => (
          <span
            key={`tick-${phase.id}`}
            className={`scrub__tick${props.t >= phase.at ? ' scrub__tick--passed' : ''}`}
            style={{ left: `${(phase.at / ROUND_LENGTH) * 100}%` }}
            aria-hidden
          />
        ))}

        <div className="scrub__head" style={{ left: `${pct}%` }} aria-hidden />

        {/* The real control: a range input, so keyboard and drag both work. */}
        <input
          className="scrub__input"
          type="range"
          min={0}
          max={ROUND_LENGTH}
          step={0.05}
          value={props.t}
          onChange={(event) => props.onSeek(Number(event.target.value))}
          aria-label="Scrub the round"
          aria-valuetext={`${formatClock(props.t)} — ${props.phase.label}`}
        />
      </div>

      <span className="scrub__phase" title={props.phase.label}>
        {props.phase.short}
      </span>

      <button
        className="scrub__speed mono"
        onClick={props.onCycleSpeed}
        title="Playback speed"
        aria-label={`Playback speed ${props.speed}x`}
      >
        {props.speed}&times;
      </button>
    </div>
  )
}
