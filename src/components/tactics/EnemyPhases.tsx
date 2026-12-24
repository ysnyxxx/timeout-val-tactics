import type { Phase } from '../../data/tactics.ts'
import { agentName, MOMENTS, phaseHint, phaseLabel, STAGES } from '../../data/tactics.ts'
import type { ProPlay } from '../../data/proPlay.ts'
import { enemySpots } from '../../data/proPlay.ts'
import type { Side } from '../../types/tactics.ts'
import { GameIcon } from '../common/GameIcons.tsx'
import { AgentPortrait } from './AgentPortrait.tsx'

interface EnemyPhasesProps {
  readonly play: ProPlay
  readonly side: Side
  /** The phase on the map. */
  readonly phase: Phase
  readonly onPhase: (phase: Phase) => void
  readonly hovered: string | null
  readonly onHover: (place: string | null) => void
}

/** Where enemies usually are in each phase, and which agents. */
export function EnemyPhases({ play, side, phase: shown, onPhase, hovered, onHover }: EnemyPhasesProps) {
  const section = (phases: readonly Phase[], rail: boolean) => (
    <ol className={rail ? 'tac-timeline tac-timeline--rail' : 'tac-timeline'}>
      {phases.map((phase) => {
        const places = enemySpots(play, side, phase)
        return (
          <li key={phase} data-phase={phase} data-near={phase === shown}>
            <h4>
              <button className="tac-phase" aria-pressed={phase === shown} title="Show on the map" onClick={() => onPhase(phase)}>
                <GameIcon name={phase} /> {phaseLabel(phase, side)}
              </button>
            </h4>
            <p className="tac-dim">{phase === 'clutch' ? 'You are the last one alive' : phaseHint(phase)}</p>
            {places.length === 0 && <p className="tac-dim">Not enough data.</p>}
            <div className="stack">
              {places.map((spot) => (
                <div
                  key={spot.place} className="tac-enemy-row" data-on={phase === shown && spot.place === hovered}
                  onPointerEnter={() => phase === shown && onHover(spot.place)}
                  onPointerLeave={() => onHover(null)}
                >
                  <strong>{spot.place}</strong> <b className="mono">{spot.pct}%</b>
                  <span className="tac-enemy-row__agents">
                    {spot.agents.map((a) => (
                      <span key={a.agent}><AgentPortrait agent={a.agent} size={24} /> {agentName(a.agent)} {a.pct}%</span>
                    ))}
                  </span>
                </div>
              ))}
            </div>
          </li>
        )
      })}
    </ol>
  )
  return (
    <section aria-label="Where enemies are">
      <h2 className="tac-heading">Where {side === 'attack' ? 'defenders' : 'attackers'} usually are</h2>
      <p className="tac-dim">
        Scroll to change the phase on the map. Red % is how often an enemy is there. An agent's % is how often that agent is there, when picked and alive.
      </p>
      {section(STAGES, true)}
      <h3 className="panel__title">If this happens</h3>
      {section(MOMENTS, false)}
    </section>
  )
}
