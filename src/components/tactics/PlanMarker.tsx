import { useRef } from 'react'
import type { PointerEvent } from 'react'

import { ABILITY_REACH } from '../../data/abilityReach.ts'
import { abilityName, agentName } from '../../data/tactics.ts'
import type { ReachMap } from '../../engine/reach.ts'
import type { Vec2 } from '../../types/tactics.ts'
import { AbilityMark } from './AbilityIcon.tsx'
import { AgentDisc } from './AgentPortrait.tsx'
import type { PlanItem } from './plan.ts'
import { planAngle } from './plan.ts'
import { FlashLayer } from './ReachLayer.tsx'

const COLOR = 'var(--tac-plan)'
const KEYS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
}

interface PlanMarkerProps {
  readonly item: PlanItem
  readonly active: boolean
  readonly dimmed: boolean
  readonly size: number
  readonly map: ReachMap
  readonly toMapPoint: (event: { clientX: number; clientY: number }) => Vec2
  readonly onPick: (id: string) => void
  readonly onMove: (id: string, end: 'from' | 'to', point: Vec2) => void
}

/** A skill the user placed: the agent, and a second handle for where it goes. */
export function PlanMarker({ item, active, dimmed, size, map, toMapPoint, onPick, onMove }: PlanMarkerProps) {
  const dragging = useRef(false)
  const spec = ABILITY_REACH[item.ability]!
  const { from, to } = item
  const name = `${agentName(item.agent)} ${abilityName(item.ability)}`

  const handle = (end: 'from' | 'to') => ({
    className: 'tac-node tac-handle',
    role: 'button',
    tabIndex: 0,
    onPointerDown: (event: PointerEvent<SVGGElement>) => {
      event.stopPropagation()
      event.currentTarget.setPointerCapture(event.pointerId)
      dragging.current = true
      onPick(item.id)
    },
    onPointerMove: (event: PointerEvent<SVGGElement>) => {
      if (dragging.current) onMove(item.id, end, toMapPoint(event))
    },
    onPointerUp: (event: PointerEvent<SVGGElement>) => {
      event.stopPropagation()
      dragging.current = false
    },
    onPointerCancel: () => {
      dragging.current = false
    },
    onKeyDown: (event: React.KeyboardEvent) => {
      const move = KEYS[event.key]
      if (move === undefined) {
        if (event.key === 'Enter') onPick(item.id)
        return
      }
      event.preventDefault()
      onPick(item.id)
      const at = item[end]
      onMove(item.id, end, { x: at.x + move[0] * map.metre, y: at.y + move[1] * map.metre })
    },
  })

  const flash = spec.mode === 'bounce' || spec.mode === 'through'
  return (
    <g opacity={dimmed ? 0.45 : 1}>
      {flash && <FlashLayer map={map} ability={item.ability} from={from} angle={planAngle(item)} size={size} />}
      {spec.mode !== 'self' && !flash && (
        <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke={COLOR} strokeWidth={2.4 * size} strokeDasharray={`${7 * size} ${5 * size}`} />
      )}
      {spec.size > 0 && (spec.mode === 'sight' || spec.mode === 'map' || spec.mode === 'walk') && (
        <circle className="tac-effect" cx={to.x} cy={to.y} r={spec.size * map.metre} pointerEvents="none" />
      )}
      {spec.mode !== 'self' && (
        <g {...handle('to')} aria-label={`Aim ${name}`}>
          <g transform={`translate(${to.x} ${to.y}) scale(${size})`}>
            <circle r="24" fill="transparent" />
            <circle r="15" fill="#0b0f18" stroke={COLOR} strokeWidth={active ? 3.4 : 2.2} />
            <AbilityMark ability={item.ability} size={22} />
          </g>
        </g>
      )}
      <g {...handle('from')} aria-label={`Move ${name}`}>
        <g transform={`translate(${from.x} ${from.y}) scale(${size})`}>
          <AgentDisc agent={item.agent} x={0} y={0} r={17} ring={COLOR} thick={active} />
        </g>
      </g>
    </g>
  )
}
