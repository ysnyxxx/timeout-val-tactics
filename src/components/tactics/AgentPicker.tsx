import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Users } from 'lucide-react'

import { AGENT_SKILLS } from '../../data/agentSkills.ts'
import { agentName, ROSTER_SIZE } from '../../data/tactics.ts'
import { Modal } from '../common/Modal.tsx'
import { AgentPortrait } from './AgentPortrait.tsx'
import type { Role } from './agentRoles.ts'
import { AGENT_ROLES, ROLES } from './agentRoles.ts'

const AGENTS = Object.keys(AGENT_SKILLS).sort()

/** Every agent, to change who is in the team. It closes by itself when the fifth one is added. */
export function AgentPicker({ roster, onRoster, onAdd, onClose }: {
  readonly roster: readonly string[]
  readonly onRoster: (roster: readonly string[]) => void
  readonly onAdd: (agent: string) => void
  readonly onClose: () => void
}) {
  const [role, setRole] = useState<Role | null>(null)
  const full = roster.length >= ROSTER_SIZE
  return createPortal(
    <Modal title={`Your team ${roster.length}/${ROSTER_SIZE}`} icon={<Users size={17} />} onClose={onClose}>
      <div className="tac-pick tac-pick--agents">
        <div className="tac-chips" role="group" aria-label="Role">
          <button aria-pressed={role === null} onClick={() => setRole(null)}>All</button>
          {ROLES.map(([id, label]) => (
            <button key={id} aria-pressed={role === id} onClick={() => setRole(id)}>{label}</button>
          ))}
        </div>
        <div className="tac-agents">
          {AGENTS.filter((id) => role === null || AGENT_ROLES[id] === role).map((id) => {
            const picked = roster.includes(id)
            return (
              <button
                key={id} aria-pressed={picked} disabled={full && !picked}
                onClick={() => {
                  onRoster(picked ? roster.filter((a) => a !== id) : [...roster, id])
                  if (picked) return
                  onAdd(id)
                  if (roster.length + 1 >= ROSTER_SIZE) onClose()
                }}
              >
                <AgentPortrait agent={id} size={38} />
                {agentName(id)}
              </button>
            )
          })}
        </div>
        <div className="tac-pick__foot">
          <span className="tac-dim">{full ? 'Click a picked agent to remove it, then add another.' : `Add ${ROSTER_SIZE - roster.length} more.`}</span>
          <button onClick={onClose}>Done</button>
        </div>
      </div>
    </Modal>,
    document.body,
  )
}
