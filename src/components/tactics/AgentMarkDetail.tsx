import { ArrowLeft, Trash2 } from 'lucide-react'

import type { MapTactics } from '../../data/tactics.ts'
import { abilitiesOf, abilityName, agentName } from '../../data/tactics.ts'
import { AbilityIcon } from './AbilityIcon.tsx'
import { AgentPortrait } from './AgentPortrait.tsx'
import type { AgentMark } from './board.ts'
import type { PlanItem } from './plan.ts'

interface AgentMarkDetailProps {
  readonly map: MapTactics
  readonly mark: AgentMark
  /** The skills this agent already uses on the map. */
  readonly skills: readonly PlanItem[]
  readonly onAdd: (ability: string) => void
  readonly onPick: (id: string) => void
  readonly onDelete: () => void
  readonly onBack: () => void
}

/** An agent on the map, yours or an enemy: use its skills, or delete it. */
export function AgentMarkDetail({ map, mark, skills, onAdd, onPick, onDelete, onBack }: AgentMarkDetailProps) {
  const isEnemy = mark.kind === 'enemy'
  return (
    <div className={isEnemy ? 'tac-detail tac-enemy' : 'tac-detail'}>
      <button className="tac-back" onClick={onBack}><ArrowLeft size={14} /> Back</button>
      <div className="tac-title">
        <AgentPortrait agent={mark.agent} size={52} />
        <h2>{agentName(mark.agent)}</h2>
        <span className="tac-side-tag">{isEnemy ? 'Enemy' : 'My team'}</span>
      </div>
      <section className="panel__section">
        <p>Drag the {isEnemy ? 'enemy' : 'agent'} on the map to move it. Click a skill to use it.</p>
        <div className="tac-chips">
          {abilitiesOf(map, mark.agent).map((id) => (
            <button key={id} aria-label={`Add ${abilityName(id)}`} onClick={() => onAdd(id)}>
              <AbilityIcon ability={id} size={24} /> {abilityName(id)}
            </button>
          ))}
        </div>
      </section>
      {skills.length > 0 && (
        <section className="panel__section">
          <h3 className="panel__title">On the map</h3>
          <div className="tac-plan">
            {skills.map((item) => (
              <button key={item.id} onClick={() => onPick(item.id)}>
                <AbilityIcon ability={item.ability} size={24} /> {abilityName(item.ability)}
              </button>
            ))}
          </div>
        </section>
      )}
      <button className="tac-delete" onClick={onDelete}><Trash2 size={14} /> Delete</button>
    </div>
  )
}
