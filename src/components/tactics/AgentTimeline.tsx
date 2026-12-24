import type { ReactNode } from 'react'

import type { Phase, Tactic } from '../../data/tactics.ts'
import { agentName, agentTimeline, MOMENTS, phaseHint, phaseLabel, STAGES } from '../../data/tactics.ts'
import type { Side } from '../../types/tactics.ts'
import { GameIcon } from '../common/GameIcons.tsx'
import { SpotRow } from './SpotRow.tsx'

const STEPS_PER_PHASE = 4
const STEPS_FOR_TEAM = 6

interface AgentTimelineProps {
  /** Null for the whole roster. */
  readonly agent: string | null
  readonly side: Side
  /** The phase scrolled to. */
  readonly near: Phase | null
  /** The agent's spots after the area, ability and combo filters. */
  readonly tactics: readonly Tactic[]
  readonly onSelect: (id: string) => void
  readonly onHover: (id: string | null) => void
  readonly onPhase: (phase: Phase) => void
  /** False leaves out the pro spots, so only `extra` shows. */
  readonly spotsShown: boolean
  /** Shown under each phase. */
  readonly extra: (phase: Phase) => ReactNode
}

/** What to do and when, phase by phase, then the moments that can happen at any time. */
export function AgentTimeline({ agent, side, near, tactics, onSelect, onHover, onPhase, spotsShown, extra }: AgentTimelineProps) {
  const section = (phases: readonly Phase[], rail: boolean) => (
    <ol className={rail ? 'tac-timeline tac-timeline--rail' : 'tac-timeline'}>
      {agentTimeline(tactics, phases, agent === null ? STEPS_FOR_TEAM : STEPS_PER_PHASE).map(({ phase, steps, spots }) => (
        <li key={phase} data-phase={phase} data-near={near === phase}>
          <h4><GameIcon name={phase} /> {phaseLabel(phase, side)}</h4>
          <p className="tac-dim">{phaseHint(phase)}</p>
          {!spotsShown ? null : steps.length === 0 ? (
            <p className="tac-dim">
              Not enough data.{' '}
              {phase !== 'setup' && agent !== null && (
                <button className="tac-link" onClick={() => onPhase(phase)}>See abilities</button>
              )}
            </p>
          ) : (
            <div className="stack">
              {steps.map(({ tactic, n, time }) => (
                <SpotRow key={tactic.id} tactic={tactic} phase={phase} n={n} time={time} showAgent={agent === null} onSelect={onSelect} onHover={onHover} />
              ))}
            </div>
          )}
          {spotsShown && spots > steps.length && (
            <button className="tac-link" onClick={() => onPhase(phase)}>
              Show all {spots}
            </button>
          )}
          {extra(phase)}
        </li>
      ))}
    </ol>
  )

  return (
    <section aria-label={`${agent === null ? 'Team' : agentName(agent)} round timeline`}>
      <h3 className="panel__title">Round timeline</h3>
      <p className="tac-dim">Scroll to light up one phase on the map.{spotsShown && ' Click a skill to see it.'}</p>
      {section(STAGES, true)}
      <h3 className="panel__title">If this happens</h3>
      {section(MOMENTS, false)}
    </section>
  )
}
