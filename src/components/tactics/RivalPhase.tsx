import type { SpotCount } from '../../data/scout.ts'
import { gunName, pctText, WINDOWS } from '../../data/scout.ts'
import type { Phase } from '../../data/tactics.ts'
import { abilityName, agentName } from '../../data/tactics.ts'
import { FewRounds } from '../scout/ScoutReport.tsx'
import { SampleCountBadge } from '../common/SampleBadges.tsx'
import { GameIcon } from '../common/GameIcons.tsx'
import { hint } from '../common/hint.ts'
import { TeamBadge } from '../common/TeamBadge.tsx'
import { AbilityIcon } from './AbilityIcon.tsx'
import { AgentPortrait } from './AgentPortrait.tsx'
import type { MidWindow, Rival } from './useRival.ts'
import { PHASE_WINDOWS } from './useRival.ts'

interface HoverProps {
  readonly rival: Rival
  readonly phase: Phase
  readonly hovered: string | null
  readonly onHover: (key: string | null) => void
}

/** The skills a team uses in one phase, clearest habit first. */
export function RivalSkills({ rival, phase, hovered, onHover }: HoverProps) {
  const { data, team } = rival
  const windows = PHASE_WINDOWS[phase]
  if (team === null || data === null || windows === undefined) return null
  const row = (s: SpotCount) => (
    <li
      key={s.key} data-on={s.key === hovered}
      data-hint={hint(
        `${pctText(s.rounds, s.of)}, ${s.rounds}/${s.of}`,
        `${data.players[s.player]} did this in ${s.rounds} of the ${s.of} rounds they could.`, 'It is also on the map.',
      )}
      onPointerEnter={() => onHover(s.key)} onPointerLeave={() => onHover(null)}
    >
      {s.ability === null ? <AgentPortrait agent={s.agent} size={26} /> : <AbilityIcon ability={s.ability} size={26} />}
      <span>
        <strong>{s.ability === null ? gunName(s.gun!) : abilityName(s.ability)}</strong> from {s.place}
        <span className="tac-dim">{data.players[s.player]}, {agentName(s.agent)}</span>
      </span>
      <span className="scout-num"><b>{pctText(s.rounds, s.of)}</b> {s.rounds}/{s.of} <FewRounds rounds={s.of} /></span>
    </li>
  )
  return windows.map((w) => {
    const spots = rival.spotsIn.get(w) ?? []
    return (
      <div key={w} className="tac-rival-skills">
        <h5>
          Skills, {WINDOWS[w]!.toLowerCase()}
          {windows.length > 1 && (
            <button className="tac-link" aria-pressed={rival.mid === w} onClick={() => rival.setMid(w as MidWindow)}>
              {rival.mid === w ? 'On the map' : 'Show on the map'}
            </button>
          )}
        </h5>
        {spots.length === 0 ? <p className="tac-dim">No clear spot.</p> : <ol>{spots.map(row)}</ol>}
      </div>
    )
  })
}

const PLACES = 3

/** A team in one phase of the round timeline: where it stands and which skills it uses. */
export function RivalPhase({ rival, phase, hovered, onHover, hoveredPlace, onPlace }: HoverProps & {
  readonly hoveredPlace: string | null
  readonly onPlace: (place: string | null) => void
}) {
  const pins = rival.pinsIn(phase)
  const places = rival.roster === null ? pins.slice(0, PLACES) : pins
  const missing = rival.roster?.filter((agent) => !pins.some((p) => p.agent === agent)) ?? []
  if (rival.team !== null && rival.data === null) return null
  const rounds = rival.roundsIn(phase)
  return (
    <div className={`tac-rival-phase${rival.mine ? ' tac-mine' : ''}`}>
      <h5>
        <span className="with-badge">
          {rival.team === null ? <GameIcon name="kill" size={14} /> : <TeamBadge name={rival.team.name} size={20} />}
          {rival.mine ? rival.team!.name : rival.team === null ? 'Enemies are at' : `${rival.team.name} are at`}
        </span>
      </h5>
      {places.length === 0 ? <p className="tac-dim">Insufficient data</p> : (
        <p className="tac-rival-phase__places">
          {places.map((spot) => (
            <span
              key={spot.key} data-on={spot.key === hoveredPlace} onPointerEnter={() => onPlace(spot.key)} onPointerLeave={() => onPlace(null)}
              data-hint={hint(
                `${spot.pct}% at ${spot.place}`,
                spot.alone ? `${agentName(spot.agent)} is here ${spot.pct}% of the time in this part of the round, while alive.`
                  : `At least one of them is here ${spot.pct}% of the time in this part of the round.`,
                `Counted from ${spot.n} real rounds.`,
              )}
            >
              {spot.agent !== '' && <AgentPortrait agent={spot.agent} size={22} />} {spot.place} <b>{spot.pct}%</b>
            </span>
          ))}
          <SampleCountBadge n={rounds} /> <FewRounds rounds={rounds} />
        </p>
      )}
      {places.length > 0 && missing.length > 0 && <p className="tac-dim">{missing.map(agentName).join(', ')}: Insufficient data</p>}
      <RivalSkills rival={rival} phase={phase} hovered={hovered} onHover={onHover} />
    </div>
  )
}
