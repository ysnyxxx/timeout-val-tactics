import type { CSSProperties, ReactNode } from 'react'

import { ArrowRight } from 'lucide-react'

import { ABILITY_REACH } from '../../data/abilityReach.ts'
import type { SkillGoal } from '../../data/skillGoals.ts'
import type { MapTactics } from '../../data/tactics.ts'
import { abilityFamily, abilityName, agentName } from '../../data/tactics.ts'
import type { SkyPlace } from '../../engine/sky.ts'
import type { ReachMap } from '../../engine/reach.ts'
import { angleTo, distance, step } from '../../engine/reach.ts'
import { hint } from '../common/hint.ts'
import { TeamBadge, TeamMark } from '../common/TeamBadge.tsx'
import { AbilityIcon, AbilityMark } from '../tactics/AbilityIcon.tsx'
import { AgentDisc } from '../tactics/AgentPortrait.tsx'
import { CastLayer } from '../tactics/ReachLayer.tsx'
import type { Rival } from '../tactics/useRival.ts'
import { clearGoals, fullUse, goalEnd, goalStarts, goalText } from './goalEnd.ts'

/** The parts of the scout data, in the words of the round bar. */
const PARTS = ['Preparing', 'Round start', 'Mid round (20-40 s)', 'Mid round (40-60 s)', 'Time end', 'Bomb planted'] as const
/** Sentences under the map. */
const MAX_SAYS = 2

/** Less than this apart on the screen, the skill icon would cover the agent. */
const APART = 34
/** A line this long on the screen has room for its rounds in the middle. */
const ROOMY = 110

/** The agent where they stood, and a line to the skill's icon where it likely goes. */
export function GoalLayer({ goals, map, reach, places, players, size, color, hovered, numbers, team }: {
  readonly goals: readonly SkillGoal[]
  readonly map: MapTactics
  readonly reach: ReachMap
  readonly places: readonly SkyPlace[]
  readonly players: readonly string[]
  readonly size: number
  readonly color: string
  /** Key of the spot or goal pointed at. */
  readonly hovered: string | null
  /** Writes the rounds on each line. */
  readonly numbers: boolean
  readonly team: string
}) {
  const isOn = (goal: SkillGoal) => goal.key === hovered || goal.spotKey === hovered
  const known = goals.some(isOn)
  const fade = (on: boolean) => (!known || on ? 1 : 0.2)
  const starts = goalStarts(goals, reach.metre)
  const lines = goals.map((goal) => {
    const end = goalEnd(goal, reach)!
    const angle = angleTo(goal.from, end)
    const icon = distance(goal.from, end) < APART * size ? step(goal.from, angle, APART * size) : end
    return { goal, end, icon, title: `${team}: ${sayUse(goal, players, map, reach)}` }
  })
  return (
    // Pointing at a spot brings up its lines. They must not get between the pointer and the spot.
    <g className="scout-goal" style={{ '--goal': color } as CSSProperties} pointerEvents={goals.some((g) => g.spotKey === hovered) ? 'none' : undefined}>
      {lines.map(({ goal, end, icon }) => (
        <g key={goal.key} opacity={fade(isOn(goal))}>
          {goal.kind === 'path' ? (
            <CastLayer map={reach} ability={goal.ability} use={fullUse(goal, reach.metre)} size={size} places={places} line={color} />
          ) : (
            <>
              <circle
                className={`scout-goal__area${abilityFamily(goal.ability) === 'smoke' ? ' scout-goal__smoke' : ''}`}
                stroke={color} strokeWidth={2 * size} strokeDasharray={`${6 * size} ${4 * size}`}
                cx={end.x} cy={end.y} r={Math.min(ABILITY_REACH[goal.ability]!.size, 8) * reach.metre}
              />
              <line x1={goal.from.x} y1={goal.from.y} x2={icon.x} y2={icon.y} stroke="#0b0f18" strokeWidth={5.5 * size} />
              <line
                x1={goal.from.x} y1={goal.from.y} x2={icon.x} y2={icon.y} stroke={color} strokeWidth={2.6 * size}
                strokeDasharray={`${7 * size} ${5 * size}`}
              />
            </>
          )}
        </g>
      ))}
      {starts.map((start) => {
        const who = `${players[start.player]!} (${agentName(start.agent)})`
        return (
          <g
            key={start.key} opacity={fade(start.goals.some(isOn))} transform={`translate(${start.at.x} ${start.at.y}) scale(${size})`}
            aria-label={`${team}: ${who} stands at ${start.place}`} data-hint={hint(`${who} stands at ${start.place}`, `Plays for ${team}.`)}
          >
            <AgentDisc agent={start.agent} x={0} y={0} r={17} ring={color} />
            <TeamMark name={team} x={-15} y={-13} size={17} />
            <text className="tac-map-note" y="31" textAnchor="middle">{players[start.player]!}</text>
          </g>
        )
      })}
      {lines.map(({ goal, icon, title }) => (
        <g
          key={goal.key} opacity={fade(isOn(goal))} transform={`translate(${icon.x} ${icon.y}) scale(${size})`} aria-label={title}
          data-hint={hint(title, 'Our estimate from where they stood and which way they looked. The match data does not say where it lands.')}
        >
          <SkillEnd ability={goal.ability} color={color} />
        </g>
      ))}
      {numbers && lines.map(({ goal, icon }) => {
        const roomy = distance(goal.from, icon) > ROOMY * size
        const at = roomy ? { x: (goal.from.x + icon.x) / 2, y: (goal.from.y + icon.y) / 2 } : icon
        return (
          <text
            key={goal.key} className="tac-map-note" opacity={fade(isOn(goal))} textAnchor="middle" pointerEvents="none"
            transform={`translate(${at.x} ${at.y}) scale(${size})`}
            // A short line has its rounds beside the skill icon.
            x={roomy ? 0 : 33} y="4"
          >
            {goal.rounds}/{goal.of}
          </text>
        )
      })}
    </g>
  )
}

/** The skill's icon at the end of its line. */
export function SkillEnd({ ability, color }: { readonly ability: string; readonly color: string }) {
  return (
    <>
      <circle r="13.5" fill="#0b0f18" stroke={color} strokeWidth="2.2" />
      <AbilityMark ability={ability} size={19} />
    </>
  )
}

/** The line in the key under the map. */
export function GoalKey({ goal, color, children }: {
  readonly goal: SkillGoal
  readonly color: string
  readonly children: ReactNode
}) {
  return (
    <span>
      <svg viewBox="-19 -19 88 38" width="56" height="24" aria-hidden>
        <line x1="0" y1="0" x2="46" y2="0" stroke={color} strokeWidth="3" strokeDasharray="5 4" />
        <AgentDisc agent={goal.agent} x={0} y={0} r={15} ring={color} />
        <g transform="translate(52 0)"><SkillEnd ability={goal.ability} color={color} /></g>
      </svg>
      {children}
    </span>
  )
}

/** Who uses which skill, from where to where, and how often. */
function sayUse(goal: SkillGoal, players: readonly string[], map: MapTactics, reach: ReachMap) {
  return `${players[goal.player]!} (${agentName(goal.agent)}) uses ${abilityName(goal.ability)} ${goalText(goal, map, reach).replace(/^(?!inside)/, 'from ')} in ${goal.rounds} of ${goal.of} rounds.`
}

/** What the team does with the picked skills in this part of the round, in a sentence for each of the top uses. */
export function GoalCaption({ rival, map, reach }: { readonly rival: Rival; readonly map: MapTactics; readonly reach: ReachMap }) {
  const { isPicked, everyGoal, clearSpots, data, team, window } = rival
  if (!isPicked || data === null || team === null || clearSpots.length === 0) return null
  const seen = new Set<string>()
  const says = clearSpots.flatMap((spot) => {
    const id = [spot.player, spot.agent, spot.ability].join()
    if (spot.ability === null || seen.has(id)) return []
    seen.add(id)
    const goal = everyGoal.find((g) => g.player === spot.player && g.agent === spot.agent && g.ability === spot.ability)
    return [goal === undefined
      ? `${data.players[spot.player]!} (${agentName(spot.agent)}) uses ${abilityName(spot.ability)} from ${spot.place} in ${spot.rounds} of ${spot.of} rounds.`
      : sayUse(goal, data.players, map, reach)]
  }).slice(0, MAX_SAYS)
  return (
    <p className="scout-says">
      <TeamBadge name={team.name} size={20} />
      <span><b>{team.name}, {window === null ? 'Whole round' : PARTS[window]}:</b> {says.join(' ')}</span>
    </p>
  )
}

/** Says that the picked skills have no lines in this part of the round, and goes to the part that has them. */
export function GoalElsewhere({ rival, onWindow }: {
  readonly rival: Rival
  readonly onWindow: (window: number) => void
}) {
  const { goalWindow, window } = rival
  if (goalWindow === null || window === null) return null
  return (
    <p className="scout-elsewhere">
      {rival.clearSpots.length === 0 ? `${rival.team!.name} rarely uses this in` : 'No clear skill lines in'} {PARTS[window]}.
      <button className="tac-back" onClick={() => onWindow(goalWindow)}>Show {PARTS[goalWindow]} <ArrowRight size={13} /></button>
    </p>
  )
}

const names = (ids: readonly string[]) => ids.map(abilityName).join(', ')

/** Where the picked skill goes, in words, and how sure that is. */
export function GoalPanel({ rival, map, reach, hovered, onHover, onWindow }: {
  readonly rival: Rival
  readonly map: MapTactics
  readonly reach: ReachMap
  readonly hovered: string | null
  readonly onHover: (key: string | null) => void
  readonly onWindow: (window: number) => void
}) {
  const { goals, goalKinds: kinds, data } = rival
  if (!rival.isPicked) return <p className="tac-dim">Pick a skill above to see who uses it, from where and to where.</p>
  // Skills with no end point in the data. The map shows where the player stands.
  const standing = (['way', 'screen', 'near'] as const).flatMap((kind) => kinds.get(kind) ?? [])
  return (
    <section className="scout-goals">
      {goals.length > 0 && <h3 className="panel__title">Where it goes, our estimate</h3>}
      <GoalElsewhere rival={rival} onWindow={onWindow} />
      {goals.length > 0 && (
        <ol>
          {goals.map((goal) => (
            <li
              key={goal.key} className={goal.key === hovered ? 'is-on' : undefined}
              onPointerEnter={() => onHover(goal.key)} onPointerLeave={() => onHover(null)}
            >
              <AbilityIcon ability={goal.ability} size={20} />
              <span>
                <strong>{agentName(goal.agent)}, {goalText(goal, map, reach)}</strong>
                <span className="tac-dim">{data!.players[goal.player]!}, {goal.rounds} of {goal.of} rounds</span>
              </span>
            </li>
          ))}
        </ol>
      )}
      {clearGoals(goals, reach).length < goals.length && (
        <p className="tac-dim">Lines that would cross or cover another are left off the map. Point at one in this list to see it.</p>
      )}
      {goals.length > 0 && (
        <p className="tac-dim">
          The match data does not say where a skill lands. We work it out from where the player stood and which way they looked.
          {goals.some((g) => g.kind === 'spot' && g.ability !== 'dark-cover') && ' In our test, half of the throws ended within about 5 m of the player they hit.'}
        </p>
      )}
      {standing.length > 0 && <p className="tac-dim">{names(standing)}: the map shows where the player stands.</p>}
    </section>
  )
}
