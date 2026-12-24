import type { ReactNode } from 'react'

import type { Phase } from '../../data/tactics.ts'
import { agentName, MOMENTS, phaseHint, phaseLabel, STAGES } from '../../data/tactics.ts'
import type { AgentPlaces, UsualSpot } from '../../data/proPlay.ts'
import type { Side } from '../../types/tactics.ts'
import { SampleCountBadge } from '../common/SampleBadges.tsx'
import { GameIcon } from '../common/GameIcons.tsx'
import { FewRounds } from '../scout/ScoutReport.tsx'
import { hint } from '../common/hint.ts'
import { TeamBadge } from '../common/TeamBadge.tsx'
import { AgentPortrait } from './AgentPortrait.tsx'

interface EnemyPhasesProps {
  /** Whose places these are, as in "Where defenders usually are". */
  readonly who: string
  /** The team, when one is picked. */
  readonly badge: string | undefined
  /** Cloud9's own places. */
  readonly mine: boolean
  /** The five agents of the picked roster, or null when line-ups are mixed. */
  readonly roster: readonly string[] | null
  readonly agentsIn: (phase: Phase) => Readonly<Record<string, AgentPlaces>>
  readonly placesIn: (phase: Phase) => readonly UsualSpot[]
  /** Rounds the numbers are counted from. */
  readonly roundsIn: (phase: Phase) => number
  /** The user's side. */
  readonly side: Side
  /** The phase on the map. */
  readonly phase: Phase
  readonly onPhase: (phase: Phase) => void
  readonly hovered: string | null
  readonly onHover: (place: string | null) => void
  /** Shown under each phase. */
  readonly extra: (phase: Phase) => ReactNode
}

/** Where enemies usually are in each phase, and which agents. */
export function EnemyPhases({ who, badge, mine, roster, agentsIn, placesIn, roundsIn, side, phase: shown, onPhase, hovered, onHover, extra }: EnemyPhasesProps) {
  const section = (phases: readonly Phase[], rail: boolean) => (
    <ol className={rail ? 'tac-timeline tac-timeline--rail' : 'tac-timeline'}>
      {phases.map((phase) => {
        const places = placesIn(phase)
        return (
          <li key={phase} data-phase={phase} data-near={phase === shown}>
            <h4>
              <button className="tac-phase" aria-pressed={phase === shown} title="Show on the map" onClick={() => onPhase(phase)}>
                <GameIcon name={phase} /> {phaseLabel(phase, side)}
              </button>
            </h4>
            <p className="tac-dim">{phase === 'clutch' && !mine ? 'You are the last one alive' : phaseHint(phase)}</p>
            {places.length > 0 && <FewRounds rounds={roundsIn(phase)} />}
            {places.length === 0 && <p className="tac-dim">Insufficient data</p>}
            <div className="stack">
              {places.length > 0 && roster?.map((agent) => {
                const usual = agentsIn(phase)[agent]
                const [top, ...others] = usual?.places ?? []
                return (
                  <div
                    key={agent} className="tac-enemy-row" data-on={phase === shown && agent === hovered}
                    data-hint={top !== undefined && hint(`${agentName(agent)}: ${top[1]}% at ${top[0]}`, `It is here ${top[1]}% of the time in this part of the round, while alive.`, 'Below are the other places it goes to.')}
                    onPointerEnter={() => phase === shown && onHover(agent)}
                    onPointerLeave={() => onHover(null)}
                  >
                    <strong className="with-badge"><AgentPortrait agent={agent} size={28} /> {agentName(agent)}</strong>
                    {usual === undefined || top === undefined ? <span className="tac-dim">Insufficient data</span> : (
                      <span>{top[0]} <b className="mono">{top[1]}%</b> <SampleCountBadge n={usual.n} /> <FewRounds rounds={usual.n} /></span>
                    )}
                    {others.length > 0 && <span className="tac-enemy-row__agents tac-dim">Also {others.map(([name, pct]) => `${name} ${pct}%`).join(', ')}</span>}
                  </div>
                )
              })}
              {roster === null && places.map((spot) => (
                <div
                  key={spot.place} className="tac-enemy-row" data-on={phase === shown && spot.place === hovered}
                  data-hint={hint(`${spot.pct}% at ${spot.place}`, `At least one of them is here ${spot.pct}% of the time in this part of the round.`, 'The small % is one agent, when picked and alive.')}
                  onPointerEnter={() => phase === shown && onHover(spot.place)}
                  onPointerLeave={() => onHover(null)}
                >
                  <strong>{spot.place}</strong> <span><b className="mono">{spot.pct}%</b> <SampleCountBadge n={roundsIn(phase)} /></span>
                  <span className="tac-enemy-row__agents">
                    {spot.agents.map((a) => (
                      <span key={a.agent}><AgentPortrait agent={a.agent} size={24} /> {agentName(a.agent)} {a.pct}% <SampleCountBadge n={a.n} /></span>
                    ))}
                  </span>
                </div>
              ))}
            </div>
            {extra(phase)}
          </li>
        )
      })}
    </ol>
  )
  return (
    <section className={mine ? 'tac-mine' : undefined} aria-label={mine ? 'Where Cloud9 is' : 'Where enemies are'}>
      <h2 className="tac-heading">{badge !== undefined && <TeamBadge name={badge} size={26} />} Where {who} usually are</h2>
      <p className="tac-dim">
        Scroll to change the phase on the map. {roster !== null
          ? 'The same five agents in every phase, each at the place where it is most. The % is how often it is there while alive.'
          : "The big % is how often at least one of them is there. An agent's % is how often that agent is there, when picked and alive."}
      </p>
      {section(STAGES, true)}
      <h3 className="panel__title">If this happens</h3>
      {section(MOMENTS, false)}
    </section>
  )
}
