import { useRef } from 'react'
import type { CSSProperties, PointerEvent } from 'react'

import { ABILITY_REACH } from '../../data/abilityReach.ts'
import { abilityName, agentName } from '../../data/tactics.ts'
import { bentPath } from '../../engine/cast.ts'
import type { SkyPlace } from '../../engine/sky.ts'
import type { ReachMap } from '../../engine/reach.ts'
import type { Vec2 } from '../../types/tactics.ts'
import { hint } from '../common/hint.ts'
import { AbilityMark } from './AbilityIcon.tsx'
import { AgentDisc } from './AgentPortrait.tsx'
import { DeleteDot } from './MarkLayer.tsx'
import type { MarkColor } from './board.ts'
import { MARK_COLORS } from './board.ts'
import type { PlanEnd, PlanItem } from './plan.ts'
import { ownerOf } from './plan.ts'
import { CastLayer } from './ReachLayer.tsx'

const COLOR = 'var(--tac-plan)'
const KEYS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
}

interface PlanMarkerProps {
  readonly item: PlanItem
  readonly active: boolean
  readonly dimmed: boolean
  /** The colour picked for its enemy agent. */
  readonly color?: MarkColor | undefined
  readonly size: number
  readonly map: ReachMap
  readonly places: readonly SkyPlace[]
  readonly toMapPoint: (event: { clientX: number; clientY: number }) => Vec2
  readonly onPick: (id: string) => void
  /** `first` is true once per drag, on the first move. */
  readonly onMove: (id: string, end: PlanEnd, point: Vec2, first: boolean) => void
  readonly onDelete: (id: string) => void
}

/** A skill the user placed: the agent, and a second handle for where it goes. */
export function PlanMarker({ item, active, dimmed, color, size, map, places, toMapPoint, onPick, onMove, onDelete }: PlanMarkerProps) {
  const dragging = useRef(false)
  const moved = useRef(false)
  const spec = ABILITY_REACH[item.ability]!
  const { from, to } = item
  const middle = item.bend === 0 ? { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 } : bentPath(from, to, item.bend * map.metre)[12]!
  const name = `${agentName(item.agent)} ${abilityName(item.ability)}`

  const handle = (end: PlanEnd) => ({
    className: 'tac-node tac-handle',
    role: 'button',
    tabIndex: 0,
    onPointerDown: (event: PointerEvent<SVGGElement>) => {
      event.stopPropagation()
      event.currentTarget.setPointerCapture(event.pointerId)
      dragging.current = true
      moved.current = false
      onPick(item.id)
    },
    onPointerMove: (event: PointerEvent<SVGGElement>) => {
      if (!dragging.current) return
      onMove(item.id, end, toMapPoint(event), !moved.current)
      moved.current = true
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
      const at = end === 'bend' ? middle : item[end]
      onMove(item.id, end, { x: at.x + move[0] * map.metre, y: at.y + move[1] * map.metre }, true)
    },
  })

  return (
    <g opacity={dimmed ? 0.45 : 1} className={item.enemy === undefined ? undefined : 'tac-enemy'} style={color && ({ '--tac-plan': MARK_COLORS[color] } as CSSProperties)}>
      <CastLayer map={map} ability={item.ability} use={item} size={size} places={places} />
      {spec.bends && active && (
        <g {...handle('bend')} aria-label={`Bend ${name}`} data-hint="Drag to bend it">
          <g transform={`translate(${middle.x} ${middle.y}) scale(${size})`}>
            <circle r="20" fill="transparent" />
            <circle r="8" fill={COLOR} stroke="#0b0f18" strokeWidth="2" />
          </g>
        </g>
      )}
      {spec.mode !== 'self' && (
        <g {...handle('to')} aria-label={`Aim ${name}`} data-hint={hint(name, 'Drag to aim it.')}>
          <g transform={`translate(${to.x} ${to.y}) scale(${size})`}>
            <circle r="24" fill="transparent" />
            <circle r="15" fill="#0b0f18" stroke={COLOR} strokeWidth={active ? 3.4 : 2.2} />
            <AbilityMark ability={item.ability} size={22} />
          </g>
        </g>
      )}
      {/* An agent on the map has its own marker, drawn on top. Moving that moves its skills. */}
      {ownerOf(item) === undefined && (
        <g {...handle('from')} aria-label={`Move ${name}`} data-hint={hint(name, 'You put this here. Drag it to move it.')}>
          <g transform={`translate(${from.x} ${from.y}) scale(${size})`}>
            <AgentDisc agent={item.agent} x={0} y={0} r={17} ring={COLOR} thick={active} />
          </g>
        </g>
      )}
      {active && (
        <DeleteDot at={ownerOf(item) === undefined ? from : to} size={size} label={`Delete ${name}`} onDelete={() => onDelete(item.id)} />
      )}
    </g>
  )
}
