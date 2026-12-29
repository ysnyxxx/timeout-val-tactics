import { useState } from 'react'
import type { CSSProperties, PointerEvent } from 'react'

import { ABILITY_REACH } from '../../data/abilityReach.ts'
import type { TacticStep } from '../../data/tacticSteps.ts'
import { abilityFamily, abilityName, agentName } from '../../data/tactics.ts'
import type { ReachMap } from '../../engine/reach.ts'
import { angleTo, distance, step as move } from '../../engine/reach.ts'
import { cast } from '../../engine/cast.ts'
import type { SkyPlace } from '../../engine/sky.ts'
import type { Vec2 } from '../../types/tactics.ts'
import { SkillEnd } from '../scout/SkillGoals.tsx'
import { hint } from '../common/hint.ts'
import { AbilityBadge } from './AbilityIcon.tsx'
import { AgentDisc } from './AgentPortrait.tsx'
import { AimArrow } from './AimArrow.tsx'
import type { PlanItem } from './plan.ts'
import { movePlanItem } from './plan.ts'
import { CastLayer } from './ReachLayer.tsx'

// Set on the layer: yellow for a combo, blue for one agent, like the markers.
const COLOR = 'var(--goal)'
/** Less than this apart on the screen, the skill icon would cover the agent. */
const APART = 46

function StepNumber({ n, x, y }: { readonly n: number; readonly x: number; readonly y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r="9" fill={COLOR} stroke="#0b0f18" strokeWidth="2" />
      <text y="4.4" textAnchor="middle" fontSize="12.5" fontWeight="800" fill="#231b02">{n}</text>
    </g>
  )
}

/** Every player of the open tactic: where they stand and where their skill goes. */
export function StepLayer({ steps, matePoint, reach, places, size, toMapPoint, onKeep }: {
  readonly steps: readonly TacticStep[]
  /** Where the teammate's picture goes, moved aside when both stand together. */
  readonly matePoint: Vec2 | null
  readonly reach: ReachMap
  readonly places: readonly SkyPlace[]
  readonly size: number
  readonly toMapPoint: (event: { clientX: number; clientY: number }) => Vec2
  /** The user dragged an example to their own spot. */
  readonly onKeep: (item: PlanItem) => void
}) {
  const numbered = steps.length > 1
  const lines = steps.flatMap((s, i) => {
    const start = s.own ? s.from : matePoint
    return (s.pathEnd === null ? s.ends.map((e) => e.at) : [s.pathEnd]).map((at, k) => {
      const near = start !== null && distance(start, at) < APART * size
      return { key: `${i} ${k}`, step: s, n: i + 1, start, at, icon: near ? move(start, angleTo(start, at), APART * size) : at }
    })
  })
  return (
    <g className="scout-goal" style={{ '--goal': numbered ? 'var(--tac-combo)' : 'var(--tac-solo)' } as CSSProperties}>
      {steps.map((s) => s.path !== null && (
        <CastLayer key={s.own ? 'own' : 'mate'} map={reach} ability={s.ability} use={s.path} size={size} places={places} line={COLOR} />
      ))}
      {lines.map(({ key, step: s, start, at, icon }) => s.path === null && (
        <g key={key}>
          <circle
            className={`scout-goal__area${abilityFamily(s.ability) === 'smoke' ? ' scout-goal__smoke' : ''}`}
            stroke={COLOR} strokeWidth={2 * size} strokeDasharray={`${6 * size} ${4 * size}`}
            cx={at.x} cy={at.y} r={Math.min(ABILITY_REACH[s.ability]!.size, 8) * reach.metre}
          />
          {start !== null && (
            <>
              <line x1={start.x} y1={start.y} x2={icon.x} y2={icon.y} stroke="#0b0f18" strokeWidth={5.5 * size} />
              <line x1={start.x} y1={start.y} x2={icon.x} y2={icon.y} stroke={COLOR} strokeWidth={2.6 * size} strokeDasharray={`${7 * size} ${5 * size}`} />
            </>
          )}
        </g>
      ))}
      {steps.map((s, i) => s.example !== null && (
        <Example
          key={`${s.agent} ${s.ability} ${s.example.from.x} ${s.example.from.y}`} step={s} n={numbered ? i + 1 : null}
          reach={reach} places={places} size={size} toMapPoint={toMapPoint} onKeep={onKeep}
        />
      ))}
      {steps.map((s, i) => {
        const at = s.own ? s.from : matePoint
        if (at === null) return null
        return (
          <g
            // The spot's own marker is right below, and takes the clicks.
            pointerEvents={s.own ? 'none' : undefined}
            key={s.own ? 'own' : 'mate'} transform={`translate(${at.x} ${at.y}) scale(${size})`}
            aria-label={numbered ? `Step ${i + 1}: ${s.text}` : undefined} data-hint={numbered ? hint(`Step ${i + 1}`, s.text) : undefined}
          >
            {s.own ? s.path === null && s.example === null && s.ends.length === 0 ? null : <><AgentDisc agent={s.agent} x={0} y={0} r={17} ring={COLOR} thick /><AbilityBadge ability={s.ability} x={15} y={-10} color={COLOR} /></> : (
              <>
                {s.aim !== null && s.path === null && s.example === null && s.ends.length === 0 && <AimArrow from={{ x: 0, y: 0 }} aim={s.aim} length={66} color={COLOR} />}
                <AgentDisc agent={s.agent} x={0} y={0} r={17} ring={COLOR} />
                <AbilityBadge ability={s.ability} x={15} y={-10} color={COLOR} />
                <text className="tac-map-note" y="32" textAnchor="middle">{agentName(s.agent)}</text>
              </>
            )}
            {numbered && <StepNumber n={i + 1} x={-16} y={-12} />}
          </g>
        )
      })}
      {lines.map(({ key, step: s, n, icon }) => (
        <g
          key={key} transform={`translate(${icon.x} ${icon.y}) scale(${size})`} aria-label={s.text}
          data-hint={hint(s.text, 'Our estimate from where they stood and which way they looked. The match data does not say where it lands.')}
        >
          <SkillEnd ability={s.ability} color={COLOR} />
          {numbered && <StepNumber n={n} x={-14} y={-11} />}
        </g>
      ))}
    </g>
  )
}

/** One way the skill could go when only the aim is known. The icon can be dragged, which puts the skill in the user's plan. */
function Example({ step: s, n, reach, places, size, toMapPoint, onKeep }: {
  readonly step: TacticStep
  readonly n: number | null
  readonly reach: ReachMap
  readonly places: readonly SkyPlace[]
  readonly size: number
  readonly toMapPoint: (event: { clientX: number; clientY: number }) => Vec2
  readonly onKeep: (item: PlanItem) => void
}) {
  const first: PlanItem = { ...s.example!, id: 'example', agent: s.agent, ability: s.ability }
  /** Set while the icon is dragged. */
  const [dragged, setDragged] = useState<PlanItem | null>(null)
  const item = dragged ?? first
  const spec = ABILITY_REACH[s.ability]!
  // These fly on until something stops them, so the icon sits there.
  const end = spec.mode === 'bolt' || spec.mode === 'through' ? cast(reach, s.ability, spec, item, places).end ?? item.to : item.to
  return (
    <g>
      <CastLayer map={reach} ability={s.ability} use={item} size={size} places={places} line={COLOR} />
      <g
        className="tac-node tac-handle" role="button" tabIndex={0} transform={`translate(${end.x} ${end.y}) scale(${size})`}
        aria-label={`Aim ${agentName(s.agent)} ${abilityName(s.ability)}`}
        data-hint={hint('Exact spot not known', 'They aimed this way. Drag the icon to your own spot. It then goes in your plan.')}
        onPointerDown={(event: PointerEvent<SVGGElement>) => {
          event.stopPropagation()
          event.currentTarget.setPointerCapture(event.pointerId)
          setDragged(first)
        }}
        onPointerMove={(event: PointerEvent<SVGGElement>) => {
          if (dragged !== null) setDragged(movePlanItem(reach, dragged, 'to', toMapPoint(event)))
        }}
        onPointerUp={(event: PointerEvent<SVGGElement>) => {
          event.stopPropagation()
          if (dragged !== null && distance(dragged.to, first.to) > 1) onKeep(dragged)
          setDragged(null)
        }}
        onPointerCancel={() => setDragged(null)}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' && event.key !== ' ') return
          event.preventDefault()
          onKeep(first)
        }}
      >
        <circle r="24" fill="transparent" />
        <SkillEnd ability={s.ability} color={COLOR} />
        {n !== null && <StepNumber n={n} x={-14} y={-11} />}
        <text className="tac-map-note" y="30" textAnchor="middle">Exact spot not known</text>
      </g>
    </g>
  )
}
