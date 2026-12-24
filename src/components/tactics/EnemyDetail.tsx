import { ArrowLeft, Trash2 } from 'lucide-react'

import type { MapTactics } from '../../data/tactics.ts'
import { abilitiesOf, abilityName, agentName } from '../../data/tactics.ts'
import { AbilityIcon } from './AbilityIcon.tsx'
import { AgentPortrait } from './AgentPortrait.tsx'
import type { EnemyMark } from './board.ts'
import type { PlanItem } from './plan.ts'

interface EnemyDetailProps {
  readonly map: MapTactics
  readonly enemy: EnemyMark
  /** The skills this enemy already uses on the map. */
  readonly skills: readonly PlanItem[]
  readonly onAdd: (ability: string) => void
  readonly onPick: (id: string) => void
  readonly onDelete: () => void
  readonly onBack: () => void
}

export function EnemyDetail({ map, enemy, skills, onAdd, onPick, onDelete, onBack }: EnemyDetailProps) {
  return (
    <div className="tac-detail tac-enemy">
      <button className="tac-back" onClick={onBack}><ArrowLeft size={14} /> Back</button>
      <div className="tac-title">
        <AgentPortrait agent={enemy.agent} size={52} />
        <h2>{agentName(enemy.agent)}</h2>
        <span className="tac-enemy__tag">Enemy</span>
      </div>
      <section className="panel__section">
        <p>Drag the enemy to move it. Click a skill to use it.</p>
        <div className="tac-chips">
          {abilitiesOf(map, enemy.agent).map((id) => (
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
