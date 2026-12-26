import type { CSSProperties, SVGProps } from 'react'

import { ABILITY_REACH } from '../../data/abilityReach.ts'
import { WINDOWS } from '../../data/scout.ts'
import type { SkillGoal } from '../../data/skillGoals.ts'
import type { MapTactics } from '../../data/tactics.ts'
import { abilityFamily, abilityName, agentName } from '../../data/tactics.ts'
import type { SkyPlace } from '../../engine/sky.ts'
import type { ReachMap } from '../../engine/reach.ts'
import { distance } from '../../engine/reach.ts'
import { hint } from '../common/hint.ts'
import { AbilityIcon } from '../tactics/AbilityIcon.tsx'
import { CastLayer } from '../tactics/ReachLayer.tsx'
import type { Rival } from '../tactics/useRival.ts'
import { fullUse, goalEnd, goalText, wayPoint } from './goalEnd.ts'

/** Lines from where the player stood to where the skill likely goes. */
export function GoalLayer({ goals, map, reach, places, players, size, color, hovered }: {
  readonly goals: readonly SkillGoal[]
  readonly map: MapTactics
  readonly reach: ReachMap
  readonly places: readonly SkyPlace[]
  readonly players: readonly string[]
  readonly size: number
  readonly color: string
  /** Key of the spot or goal pointed at. */
  readonly hovered: string | null
}) {
  const known = goals.some((g) => g.key === hovered || g.spotKey === hovered)
  return goals.map((goal) => {
    // A flash that needs a wall may find none, so its end is open too.
    const kind = goalEnd(goal, reach) === null ? 'way' : goal.kind
    const at = kind === 'way' ? wayPoint(goal, reach.metre) : goal.to
    const smoke = abilityFamily(goal.ability) === 'smoke'
    const line = { x1: goal.from.x, y1: goal.from.y, x2: at.x, y2: at.y }
    const mark: SVGProps<SVGGElement> = { transform: `translate(${at.x} ${at.y}) scale(${size})` }
    const why = kind === 'way'
      ? 'We only know which way they looked, not how far it went.'
      : 'Our estimate from where they stood and which way they looked. The match data does not say where it lands.'
    return (
      <g
        key={goal.key} className="scout-goal" style={{ '--tac-plan': color } as CSSProperties} aria-label={`${abilityName(goal.ability)}: ${goalText(goal, map, reach)}`}
        opacity={!known || goal.key === hovered || goal.spotKey === hovered ? 1 : 0.2}
        data-hint={hint(
          `${abilityName(goal.ability)}: ${goalText(goal, map, reach)}`,
          `${players[goal.player]!} (${agentName(goal.agent)}) in ${goal.rounds} of ${goal.of} rounds.`, why,
        )}
      >
        {kind === 'path' ? (
          <CastLayer map={reach} ability={goal.ability} use={fullUse(goal, reach.metre)} size={size} places={places} />
        ) : (
          <>
            {kind === 'spot' && (
              <circle
                className={`scout-goal__area${smoke ? ' scout-goal__smoke' : ''}`} stroke={color} strokeWidth={2 * size} strokeDasharray={`${6 * size} ${4 * size}`}
                cx={at.x} cy={at.y} r={Math.min(ABILITY_REACH[goal.ability]!.size, 8) * reach.metre}
              />
            )}
            <line {...line} stroke="#0b0f18" strokeWidth={5.5 * size} />
            <line {...line} stroke={color} strokeWidth={2.6 * size} strokeDasharray={`${7 * size} ${5 * size}`} />
            <circle cx={goal.from.x} cy={goal.from.y} r={4 * size} fill={color} stroke="#0b0f18" strokeWidth={size} />
            {kind === 'way' ? (
              <g {...mark}>
                <circle r="10" fill="#0b0f18" stroke={color} strokeWidth="2" strokeDasharray="4 3" />
                <text y="5" textAnchor="middle" fontSize="14" fontWeight="800" fill="#fff">?</text>
              </g>
            ) : distance(goal.from, at) > 0 && (
              <g {...mark}>
                <circle r="5" fill="#fff" stroke="#0b0f18" strokeWidth="1.5" />
              </g>
            )}
          </>
        )}
      </g>
    )
  })
}

const names = (ids: readonly string[]) => ids.map(abilityName).join(', ')

/** Where the picked skill goes, in words, and how sure that is. */
export function GoalPanel({ rival, map, reach, hovered, onHover }: {
  readonly rival: Rival
  readonly map: MapTactics
  readonly reach: ReachMap
  readonly hovered: string | null
  readonly onHover: (key: string | null) => void
}) {
  const { goals, goalKinds: kinds, goalWindow, data, window } = rival
  if (!rival.isPicked) return <p className="tac-dim">Pick a skill above to see where it goes.</p>
  const screen = kinds.get('screen')
  const near = kinds.get('near')
  const aimed = kinds.has('spot') || kinds.has('path') || kinds.has('way')
  return (
    <section className="scout-goals">
      <h3 className="panel__title">Where it goes, our estimate</h3>
      {goalWindow !== null && window !== null && (
        <p className="tac-dim">Not used often enough in this part of the round ({WINDOWS[window]!.toLowerCase()}). These lines are from <b>{WINDOWS[goalWindow]!.toLowerCase()}</b>.</p>
      )}
      {goals.length > 0 && (
        <ol>
          {goals.map((goal) => (
            <li
              key={goal.key} className={goal.key === hovered ? 'is-on' : undefined}
              onPointerEnter={() => onHover(goal.key)} onPointerLeave={() => onHover(null)}
            >
              <AbilityIcon ability={goal.ability} size={20} />
              <span>
                <strong>{goalText(goal, map, reach)}</strong>
                <span className="tac-dim">{data!.players[goal.player]!}, {goal.rounds} of {goal.of} rounds</span>
              </span>
            </li>
          ))}
        </ol>
      )}
      {goals.length === 0 && aimed && (
        <p className="tac-dim">No end point came back in 2 or more rounds, so there is nothing sure to show.</p>
      )}
      {goals.some((g) => goalEnd(g, reach) !== null) && (
        <p className="tac-dim">
          The match data does not say where a skill lands. We work it out from where the player stood and which way they looked.
          {goals.some((g) => g.kind === 'spot' && g.ability !== 'dark-cover') && ' In our test, half of the throws ended within about 5 m of the player they hit.'}
        </p>
      )}
      {goals.some((g) => goalEnd(g, reach) === null) && (
        <p className="tac-dim">A line with <b>?</b> only shows which way the player looked. We don't know how far it went.</p>
      )}
      {screen !== undefined && (
        <p className="tac-dim">{names(screen)}: the player clicks the spot on their own map screen, so the data can't tell where it goes. We don't guess it.</p>
      )}
      {near !== undefined && <p className="tac-dim">{names(near)}: used close to the player, so look at where they stand.</p>}
    </section>
  )
}
