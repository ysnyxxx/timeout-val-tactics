import { ArrowLeft, Trash2 } from 'lucide-react'

import { ABILITY_REACH } from '../../data/abilityReach.ts'
import type { Tactic } from '../../data/tactics.ts'
import { abilityName, agentName, markerTime } from '../../data/tactics.ts'
import type { ReachMap } from '../../engine/reach.ts'
import { flashPath } from '../../engine/reach.ts'
import { AbilityIcon } from './AbilityIcon.tsx'
import { AgentPortrait } from './AgentPortrait.tsx'
import type { PlanItem } from './plan.ts'
import { ReachNote } from './ReachNote.tsx'

interface PlanDetailProps {
  readonly map: ReachMap
  readonly item: PlanItem
  readonly pro: Tactic | null
  readonly onPro: (id: string) => void
  readonly onDelete: () => void
  readonly onBack: () => void
}

export function PlanDetail({ map, item, pro, onPro, onDelete, onBack }: PlanDetailProps) {
  const spec = ABILITY_REACH[item.ability]!
  const angle = Math.atan2(item.to.y - item.from.y, item.to.x - item.from.x)
  const blocked = spec.mode === 'through' && flashPath(map, item.ability, spec, item.from, angle)?.pop === null
  const time = pro === null ? null : markerTime(pro, null)
  return (
    <div className="tac-detail">
      <button className="tac-back" onClick={onBack}><ArrowLeft size={14} /> Back</button>
      <div className="tac-title">
        <AgentPortrait agent={item.agent} size={52} />
        <AbilityIcon ability={item.ability} size={40} />
        <h2>{abilityName(item.ability)}</h2>
      </div>
      <p className="tac-sub">{agentName(item.agent)} · My plan</p>
      <section className="panel__section">
        <p>Drag the agent to move. Drag the skill to aim.</p>
        <ReachNote ability={item.ability} />
        {blocked && <p className="tac-bad">No wall in reach, or the wall is too thick.</p>}
      </section>
      <section className="panel__section">
        <h3 className="panel__title">What pros do here</h3>
        {pro === null ? (
          <p>Pros don&apos;t use it near this spot.</p>
        ) : (
          <button className="tac-link" onClick={() => onPro(pro.id)}>
            Near {pro.place}{time === null ? '' : `, usually ${time}`} ({pro.n} uses)
          </button>
        )}
      </section>
      <button className="tac-delete" onClick={onDelete}><Trash2 size={14} /> Delete</button>
    </div>
  )
}
