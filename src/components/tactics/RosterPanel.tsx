import { X } from 'lucide-react'

import { AGENT_SKILLS } from '../../data/agentSkills.ts'
import type { MapTactics } from '../../data/tactics.ts'
import { abilitiesOf, abilityName, agentName, ROSTER_SIZE } from '../../data/tactics.ts'
import { GameIcon } from '../common/GameIcons.tsx'
import { AbilityIcon } from './AbilityIcon.tsx'
import { AgentPortrait } from './AgentPortrait.tsx'

export interface Armed {
  readonly agent: string
  readonly ability: string
}

interface RosterPanelProps {
  readonly map: MapTactics
  readonly roster: readonly string[]
  readonly onRoster: (roster: readonly string[]) => void
  /** Agent shown alone, or null for the whole team. */
  readonly focus: string | null
  readonly onFocus: (agent: string | null) => void
  readonly armed: Armed | null
  readonly onArm: (armed: Armed | null) => void
}

export function RosterPanel({ map, roster, onRoster, focus, onFocus, armed, onArm }: RosterPanelProps) {
  const agents = Object.keys(AGENT_SKILLS).sort()
  const full = roster.length >= ROSTER_SIZE
  return (
    <>
      <section className="panel__section">
        <h3 className="panel__title">Your team {roster.length}/{ROSTER_SIZE}</h3>
        <div className="tac-roster">
          <button aria-pressed={focus === null} disabled={roster.length === 0} onClick={() => onFocus(null)}>
            <GameIcon name="combo" /> Whole team
          </button>
          {roster.map((id) => (
            <div key={id} className="tac-slot" data-on={focus === id}>
              <button className="tac-slot__agent" aria-pressed={focus === id} onClick={() => onFocus(id)} title={`Show only ${agentName(id)}`}>
                <AgentPortrait agent={id} size={42} />
                <span className="visually-hidden">{agentName(id)}</span>
              </button>
              <div>
                <span className="tac-slot__name">{agentName(id)}</span>
                <div className="tac-slot__skills">
                  {abilitiesOf(map, id).map((ability) => {
                    const on = armed?.agent === id && armed.ability === ability
                    return (
                      <button
                        key={ability} aria-pressed={on} title={`Place ${abilityName(ability)}`}
                        aria-label={`Place ${agentName(id)} ${abilityName(ability)}`}
                        onClick={() => onArm(on ? null : { agent: id, ability })}
                      >
                        <AbilityIcon ability={ability} size={24} />
                      </button>
                    )
                  })}
                </div>
              </div>
              <button className="tac-slot__remove" aria-label={`Remove ${agentName(id)}`} onClick={() => onRoster(roster.filter((a) => a !== id))}>
                <X size={13} />
              </button>
            </div>
          ))}
        </div>
        <p className="tac-dim">
          {armed === null ? 'Click a skill, then the map, to place it.' : `Click where ${agentName(armed.agent)} stands. Esc to cancel.`}
        </p>
      </section>

      <section className="panel__section">
        <h3 className="panel__title">{full ? 'Agents (remove one to swap)' : 'Add an agent'}</h3>
        <div className="tac-agents">
          {agents.map((id) => {
            const picked = roster.includes(id)
            return (
              <button
                key={id} aria-pressed={picked} disabled={full && !picked}
                onClick={() => onRoster(picked ? roster.filter((a) => a !== id) : [...roster, id])}
              >
                <AgentPortrait agent={id} size={40} />
                {agentName(id)}
              </button>
            )
          })}
        </div>
      </section>
    </>
  )
}
