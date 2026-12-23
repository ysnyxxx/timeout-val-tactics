import type { Phase, Tactic } from '../../data/tactics.ts'
import { abilityName, agentName, MIN_PHASE_USES } from '../../data/tactics.ts'
import { AbilityIcon } from './AbilityIcon.tsx'
import { AgentPortrait } from './AgentPortrait.tsx'

/** One spot in the timeline or the list: icon, what and where, usual time, uses. */
export function SpotRow({ tactic: t, phase, n, time, showAgent, onSelect, onHover }: {
  readonly tactic: Tactic
  readonly phase: Phase
  readonly n: number
  readonly time: string | null
  readonly showAgent: boolean
  readonly onSelect: (id: string) => void
  readonly onHover: (id: string | null) => void
}) {
  // Only a combo that pros also run in this phase.
  const combo = t.combos.find((c) => (c.when[phase] ?? 0) >= MIN_PHASE_USES)
  return (
    <button
      className="tac-row"
      onClick={() => onSelect(t.id)}
      onPointerEnter={() => onHover(t.id)}
      onPointerLeave={() => onHover(null)}
    >
      <span className="tac-row__icons">
        {showAgent && <AgentPortrait agent={t.agent} size={34} />}
        <AbilityIcon ability={t.ability} size={showAgent ? 24 : 34} />
      </span>
      <span>
        <strong>{abilityName(t.ability)}</strong> near {t.place}
        {combo !== undefined && (
          <span className="tac-row__combo">
            <AgentPortrait agent={combo.agent} size={20} />
            <AbilityIcon ability={combo.ability} size={20} />
            with {agentName(combo.agent)}'s {abilityName(combo.ability)}
          </span>
        )}
      </span>
      <span className="tac-row__when">
        {time !== null && <b className="mono">{time}</b>}
        <span>{n} uses</span>
      </span>
    </button>
  )
}
