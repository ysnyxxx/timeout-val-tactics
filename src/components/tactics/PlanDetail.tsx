import { ArrowLeft, Trash2 } from 'lucide-react'

import { ABILITY_REACH, choices, isSky } from '../../data/abilityReach.ts'
import type { Tactic } from '../../data/tactics.ts'
import { abilityName, agentName, markerTime } from '../../data/tactics.ts'
import { cast } from '../../engine/cast.ts'
import type { SkyPlace } from '../../engine/sky.ts'
import type { ReachMap } from '../../engine/reach.ts'
import type { Clip } from '../../data/cloud.ts'
import { MoreButton } from '../common/MoreButton.tsx'
import { AbilityIcon } from './AbilityIcon.tsx'
import { AgentPortrait } from './AgentPortrait.tsx'
import { Clips } from './Clips.tsx'
import type { PlanItem } from './plan.ts'
import { ReachNote } from './ReachNote.tsx'

interface PlanDetailProps {
  readonly map: ReachMap
  readonly places: readonly SkyPlace[]
  readonly item: PlanItem
  /** Pro spot nearby; undefined for an enemy's skill, which hides that part. */
  readonly pro: Tactic | null | undefined
  readonly clips: readonly Clip[]
  readonly onPro: (id: string) => void
  readonly onChoose: (choice: number) => void
  readonly onDelete: () => void
  readonly onBack: () => void
}

export function PlanDetail({ map, places, item, pro, clips, onPro, onChoose, onDelete, onBack }: PlanDetailProps) {
  const spec = ABILITY_REACH[item.ability]!
  const { problem, warning } = cast(map, item.ability, spec, item, places)
  const options = choices(spec)
  const time = pro == null ? null : markerTime(pro, null)
  return (
    <div className="tac-detail">
      <button className="tac-back" onClick={onBack}><ArrowLeft size={14} /> Back</button>
      <div className="tac-title">
        <AgentPortrait agent={item.agent} size={52} />
        <AbilityIcon ability={item.ability} size={40} />
        <h2>{abilityName(item.ability)}</h2>
      </div>
      <p className="tac-sub">{agentName(item.agent)} · {item.enemy === undefined ? 'My plan' : 'Enemy'}</p>
      <section className="panel__section">
        <p>{item.enemy === undefined ? 'Drag the agent to move.' : 'Drag the enemy to move it.'} Drag the skill to aim.{spec.bends ? ' Drag the dot in the middle to bend it.' : ''}</p>
        {options.length > 0 && (
          <div className="tac-chips" role="group" aria-label="How to use it">
            {options.map((label, i) => (
              <button key={label} aria-pressed={i === item.choice} onClick={() => onChoose(i)}>{label}</button>
            ))}
          </div>
        )}
        {problem !== null && <p className="tac-bad">{problem}</p>}
        {warning !== null && <p className="tac-warn">{warning}</p>}
        <ReachNote ability={item.ability} choice={item.choice} />
        {isSky(spec, item.choice) && <p className="tac-dim">On the map: ✓ has open sky, ✕ has a roof, ? is not sure.</p>}
      </section>
      <Clips heading="How to use it" clips={clips} />
      {pro !== undefined && <section className="panel__section">
        <h3 className="panel__title">What pros do here</h3>
        {pro === null ? (
          <p>Pros don&apos;t use it near this spot.</p>
        ) : (
          <MoreButton onClick={() => onPro(pro.id)}>
            Near {pro.place}{time === null ? '' : `, usually ${time}`} ({pro.n} uses)
          </MoreButton>
        )}
      </section>}
      <button className="tac-delete" onClick={onDelete}><Trash2 size={14} /> Delete</button>
    </div>
  )
}
