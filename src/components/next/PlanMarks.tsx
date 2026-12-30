import type { ReactNode } from 'react'

import type { CounterPlan } from '../../data/counter.ts'
import { shownTools, stepNumbers } from '../../data/counter.ts'
import type { MapTactics } from '../../data/tactics.ts'
import { computePlanarSightline } from '../../engine/raycast.ts'
import { makeSmoke, sightWalls } from '../../engine/mapSight.ts'
import type { Vec2 } from '../../types/tactics.ts'
import { AgentDisc } from '../tactics/AgentPortrait.tsx'
import { AbilityBadge } from '../tactics/AbilityIcon.tsx'
import type { PlanBox } from './planBox.ts'
import { GOAL_FONT, goalLabel, goalOf, PLACE_FONT, placeNames, toolPoints } from './planBox.ts'

const RED = 'var(--tac-enemy)'
const OURS = 'var(--tac-plan)'
const points = (polygon: readonly Vec2[]) => polygon.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')

interface PlanMarksProps {
  readonly plan: CounterPlan
  readonly map: MapTactics
  /** Size of the marks. 1 fits a whole map, smaller fits a close-up. */
  readonly k?: number
  /** What a still picture shows, so no words are cut off. Leave it out on a map that can move. */
  readonly box?: PlanBox
  /** 0 = no smoke yet, 1 = the smoke is full. */
  readonly grown?: number
  /** Show what the smoke took away. */
  readonly compare?: boolean
  readonly smokeHandle?: (smoke: ReactNode) => ReactNode
}

/** The enemy habit in red, our answer in green and white. Numbers match the steps of the call. */
export function PlanMarks({ plan, map, k = 1, box, grown = 1, compare = false, smokeHandle = (smoke) => smoke }: PlanMarksProps) {
  const through = plan.route === 'through'
  const goal = goalOf(plan, map)
  const label = goal === null ? null : goalLabel(plan, goal, k, box)
  const smoke = through ? plan.smoke : null
  const sight = plan.op === null ? null : computePlanarSightline({
    operator: plan.op, walls: sightWalls(map.geometry),
    smokes: smoke === null || grown <= 0 ? [] : [makeSmoke(plan.op, smoke.center, smoke.radius * grown)],
  })
  const tools = shownTools(plan)
  const toolsAt = toolPoints(plan, k, box)
  const steps = stepNumbers(plan)
  return (
    <g className="plan-marks">
      {goal !== null && label !== null && (
        <g transform={`translate(${goal.at.x} ${goal.at.y}) scale(${k})`}>
          <circle className="plan-goal" r="46" fill="none" stroke={OURS} strokeWidth="5" strokeDasharray="14 9" />
          <text x={label.x} y={label.y} textAnchor={label.anchor} fontSize={GOAL_FONT} fontWeight="850" fill={OURS} stroke="var(--bp-bg)" strokeWidth="5" paintOrder="stroke">
            {label.text}
          </text>
          {steps.goal !== null && <StepNumber x={label.badge.x} y={label.badge.y} n={steps.goal} />}
        </g>
      )}
      {sight !== null && (
        <>
          <polygon className="plan-lost" data-on={compare} points={points(sight.unblockedPolygon)} />
          <polygon className="plan-sight" points={points(sight.polygon)} />
        </>
      )}
      {tools.map((tool, i) => (
        <g key={tool.tacticId}>
          <line className="plan-throw" x1={tool.from.x} y1={tool.from.y} x2={plan.at.x} y2={plan.at.y} strokeWidth={4 * k} strokeDasharray={`${12 * k} ${9 * k}`} />
          {toolsAt[i] !== tool.from && (
            <>
              <line x1={tool.from.x} y1={tool.from.y} x2={toolsAt[i]!.x} y2={toolsAt[i]!.y} stroke={OURS} strokeWidth={2 * k} />
              <circle cx={tool.from.x} cy={tool.from.y} r={5 * k} fill={OURS} />
            </>
          )}
          <g transform={`translate(${toolsAt[i]!.x} ${toolsAt[i]!.y}) scale(${k})`}>
            <AgentDisc agent={tool.agent} x={0} y={0} r={19} ring={OURS} />
            <AbilityBadge ability={tool.ability} x={17} y={-13} color={OURS} />
            <StepNumber x={-19} y={16} n={steps.tools[i]!} />
          </g>
        </g>
      ))}
      {smoke !== null && grown > 0 && smokeHandle(
        <g>
          <circle
            className="plan-smoke" cx={smoke.center.x} cy={smoke.center.y} r={smoke.radius * grown}
            strokeWidth={3 * k} opacity={0.35 + 0.65 * grown}
          />
          {grown < 1 && (
            <circle cx={smoke.center.x} cy={smoke.center.y} r={smoke.radius * (3.2 - 2.2 * grown)} fill="none" stroke="#fff" strokeWidth={2 * k} opacity={grown} />
          )}
          <g transform={`translate(${smoke.center.x} ${smoke.center.y}) scale(${k})`}><StepNumber x={0} y={0} n={1} /></g>
        </g>,
      )}
      <g transform={`translate(${plan.at.x} ${plan.at.y}) scale(${k})`}>
        <circle className="plan-target" r="30" fill="none" stroke={RED} strokeWidth="4" />
        {plan.agent === '' ? <circle r="10" fill={RED} /> : <AgentDisc agent={plan.agent} x={0} y={0} r={20} ring={RED} thick />}
        {plan.ability !== null && <AbilityBadge ability={plan.ability} x={18} y={-14} color={RED} />}
        {plan.kind !== 'site' && (
          <text y="50" textAnchor="middle" fontSize="17" fontWeight="800" fill={RED} stroke="var(--bp-bg)" strokeWidth="5" paintOrder="stroke">
            {plan.player}
          </text>
        )}
        {!through && <path d="M-26 -26L26 26M26 -26L-26 26" stroke={RED} strokeWidth="7" strokeLinecap="round" />}
        {steps.habit !== null && <StepNumber x={-19} y={16} n={steps.habit} />}
      </g>
      {/* On the big map the place names have their own switch. */}
      {box !== undefined && placeNames(plan, map, k, box).map((p) => (
        <text
          key={p.text} x={p.at.x} y={p.at.y} textAnchor="middle" fontSize={PLACE_FONT * k} fontWeight="700"
          fill={p.ours ? OURS : RED} stroke="var(--bp-bg)" strokeWidth={5 * k} paintOrder="stroke"
        >
          {p.text}
        </text>
      ))}
    </g>
  )
}

function StepNumber({ x, y, n }: { readonly x: number; readonly y: number; readonly n: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r="11" fill="#fff" stroke="#0b0f18" strokeWidth="2" />
      <text y="5" textAnchor="middle" fontSize="14" fontWeight="800" fill="#0b0f18">{n}</text>
    </g>
  )
}
