import { useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { MapPin, X } from 'lucide-react'

import { AGENT_SKILLS } from '../../data/agentSkills.ts'
import type { MapTactics, Phase } from '../../data/tactics.ts'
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
  /** The phase shown, and the agents pros use in it. The others fade. */
  readonly phase: Phase | null
  readonly busy: readonly string[]
  /** An agent is being dragged to the map. */
  readonly onDrag: (dragging: boolean) => void
  readonly onDrop: (agent: string, at: { clientX: number; clientY: number }) => void
  /** Puts the agent where the user clicks next, for when dragging is hard. */
  readonly onPut: (agent: string) => void
}

/** An agent's picture: click to see only that agent, drag to put it on the map. */
function AgentHandle({ agent, pressed, onClick, onDrag, onDrop }: {
  readonly agent: string
  readonly pressed: boolean
  readonly onClick: () => void
} & Pick<RosterPanelProps, 'onDrag' | 'onDrop'>) {
  const start = useRef<{ x: number; y: number } | null>(null)
  const dragged = useRef(false)
  const [at, setAt] = useState<{ x: number; y: number } | null>(null)
  const stop = () => {
    start.current = null
    setAt(null)
    onDrag(false)
  }
  return (
    <button
      className="tac-slot__agent" aria-pressed={pressed}
      title={`Click: show only ${agentName(agent)}. Drag: put on the map`}
      onClick={() => !dragged.current && onClick()}
      onPointerDown={(event: PointerEvent) => {
        dragged.current = false
        if (event.button !== 0) return
        event.currentTarget.setPointerCapture(event.pointerId)
        start.current = { x: event.clientX, y: event.clientY }
      }}
      onPointerMove={(event) => {
        if (start.current === null) return
        if (!dragged.current) {
          if (Math.hypot(event.clientX - start.current.x, event.clientY - start.current.y) < 5) return
          dragged.current = true
          onDrag(true)
        }
        setAt({ x: event.clientX, y: event.clientY })
      }}
      onPointerUp={(event) => {
        const drop = start.current !== null && dragged.current
        stop()
        if (drop) onDrop(agent, event)
      }}
      onPointerCancel={stop}
      onKeyDown={() => {
        dragged.current = false
      }}
    >
      <AgentPortrait agent={agent} size={42} />
      <span className="visually-hidden">{agentName(agent)}</span>
      {at !== null && createPortal(
        <span className="tac-ghost" style={{ left: at.x, top: at.y }}><AgentPortrait agent={agent} size={44} /></span>,
        document.body,
      )}
    </button>
  )
}

export function RosterPanel({ map, roster, onRoster, focus, onFocus, armed, onArm, phase, busy, onDrag, onDrop, onPut }: RosterPanelProps) {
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
            <div key={id} className="tac-slot" data-on={focus === id}
              data-phase={phase ?? undefined} data-busy={phase === null ? undefined : busy.includes(id)}
            >
              <AgentHandle agent={id} pressed={focus === id} onClick={() => onFocus(id)} onDrag={onDrag} onDrop={onDrop} />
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
          {armed === null ? 'Drag a picture onto the map. Or click a skill, then the map, to place it.' : `Click where ${agentName(armed.agent)} stands. Esc to cancel.`}
        </p>
        {focus !== null && (
          <button className="tac-add" onClick={() => onPut(focus)}><MapPin size={14} /> Put {agentName(focus)} on the map</button>
        )}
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
