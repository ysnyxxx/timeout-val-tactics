import { useRef } from 'react'
import type { ReactNode } from 'react'

import { agentName } from '../../data/tactics.ts'
import type { Vec2 } from '../../types/tactics.ts'
import { GameIconShape } from '../common/GameIcons.tsx'
import { hint } from '../common/hint.ts'
import { AgentDisc } from './AgentPortrait.tsx'
import type { EffectMark, LineMark, Mark, MarkPart } from './board.ts'
import { arrowHead, EFFECT_SIZES, inkOf, isAgentMark, linePath, MARK_COLORS } from './board.ts'
import { EFFECT_ICONS, EFFECT_NAMES } from './effects.ts'

const KEYS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
}
const KEY_STEP = 5
const ENEMY = 'var(--tac-enemy)'

export function LineShape({ line, size, active = false }: {
  readonly line: Pick<LineMark, 'points' | 'arrow' | 'dashed' | 'color' | 'wall'>
  readonly size: number
  readonly active?: boolean
}) {
  const d = linePath(line.points)
  const head = line.arrow ? arrowHead(line.points, 15 * size) : ''
  if (line.wall) {
    const ink = inkOf(line.color, ENEMY)
    return (
      <g className="tac-effect--wall" fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d={d} stroke={ink} strokeWidth={(active ? 18 : 15) * size} />
        <path d={d} stroke="#2a1420" strokeWidth={10 * size} />
        <path d={d} stroke={ink} strokeWidth={10 * size} strokeDasharray={`${3 * size} ${9 * size}`} strokeLinecap="butt" />
      </g>
    )
  }
  const width = (active ? 5.5 : 4) * size
  const color = MARK_COLORS[line.color ?? 'white']
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={d + head} stroke="#0b0f18" strokeWidth={width + 4 * size} />
      <path d={d} stroke={color} strokeWidth={width} strokeDasharray={line.dashed ? `${11 * size} ${10 * size}` : undefined} />
      {head !== '' && <path d={head} stroke={color} strokeWidth={width} />}
    </g>
  )
}

/** What an enemy skill covers, at its real size. */
function EffectArea({ mark: { effect, at, color }, metre }: { readonly mark: EffectMark; readonly metre: number }) {
  const r = EFFECT_SIZES[effect] * metre
  return r === 0 ? null : <circle className={`tac-effect tac-effect--${effect}`} cx={at.x} cy={at.y} r={r} style={color && { fill: MARK_COLORS[color], stroke: MARK_COLORS[color] }} />
}

/** A small round button beside whatever is picked. */
export function DeleteDot({ at, size, label, onDelete }: {
  readonly at: Vec2
  readonly size: number
  readonly label: string
  readonly onDelete: () => void
}) {
  return (
    <g
      className="tac-node" role="button" tabIndex={0} aria-label={label} data-hint="Delete"
      transform={`translate(${at.x} ${at.y}) scale(${size}) translate(-27 -25)`}
      onPointerDown={(event) => event.stopPropagation()}
      onPointerUp={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation()
        onDelete()
      }}
      onKeyDown={(event) => event.key === 'Enter' && onDelete()}
    >
      <circle r="17" fill="transparent" />
      <circle className="tac-ring" r="10.5" fill="#0b0f18" stroke="#fff" strokeWidth="1.8" />
      <path d="M-4 -4 4 4M4 -4-4 4" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
    </g>
  )
}

/** An agent with a tag under it, in the colour of its team. */
export function AgentPin({ agent, tag, color, thick = false }: {
  readonly agent: string
  readonly tag: string
  readonly color: string
  readonly thick?: boolean
}) {
  const width = tag.length * 7 + 13
  return (
    <>
      <AgentDisc agent={agent} x={0} y={0} r={18} ring={color} thick={thick} />
      <rect x={-width / 2} y="16" width={width} height="16" rx="4" fill={color} stroke="#0b0f18" strokeWidth="1.5" />
      <text className="tac-time" y="28" textAnchor="middle">{tag}</text>
    </>
  )
}

const markName = (mark: Mark) => {
  if (mark.kind === 'enemy') return `Enemy ${agentName(mark.agent)}`
  if (mark.kind === 'ally') return agentName(mark.agent)
  if (mark.kind === 'effect') return `Enemy ${EFFECT_NAMES[mark.effect].toLowerCase()}`
  if (mark.kind === 'line' && mark.wall) return 'Enemy wall'
  if (mark.kind === 'line') return `${mark.dashed ? 'Dashed' : 'Solid'} ${mark.arrow ? 'arrow' : 'line'}`
  return mark.kind === 'kill' ? 'Kill' : 'X mark'
}

interface MarkViewProps {
  readonly mark: Mark
  readonly active: boolean
  readonly size: number
  /** Map units in a metre, for skills drawn at their real size. */
  readonly metre: number
  readonly toMapPoint: (event: { clientX: number; clientY: number }) => Vec2
  readonly onPick: (id: string) => void
  /** `first` is true once per drag, on the first real move. */
  readonly onMove: (id: string, part: MarkPart, to: Vec2, by: Vec2, first: boolean) => void
  readonly onDelete: (id: string) => void
}

interface DragHandleProps extends Pick<MarkViewProps, 'toMapPoint' | 'onPick' | 'onMove'> {
  readonly id: string
  readonly part: MarkPart
  /** Where this part is now, for moving it with the keyboard. */
  readonly at: Vec2
  readonly label: string
  /** Its hint. */
  readonly about: string
  readonly children: ReactNode
}

function DragHandle({ id, part, at, label, about, toMapPoint, onPick, onMove, children }: DragHandleProps) {
  const last = useRef<Vec2 | null>(null)
  const moved = useRef(false)
  return (
    <g
      className="tac-node tac-handle"
      role="button"
      tabIndex={0}
      aria-label={label}
      data-hint={about}
      onPointerDown={(event) => {
        event.stopPropagation()
        event.currentTarget.setPointerCapture(event.pointerId)
        last.current = toMapPoint(event)
        moved.current = false
        onPick(id)
      }}
      onPointerMove={(event) => {
        if (last.current === null) return
        const to = toMapPoint(event)
        const by = { x: to.x - last.current.x, y: to.y - last.current.y }
        if (!moved.current && Math.hypot(by.x, by.y) < 3) return
        onMove(id, part, to, by, !moved.current)
        moved.current = true
        last.current = to
      }}
      onPointerUp={(event) => {
        event.stopPropagation()
        last.current = null
      }}
      onPointerCancel={() => {
        last.current = null
      }}
      onKeyDown={(event) => {
        const key = KEYS[event.key]
        if (key === undefined) {
          if (event.key === 'Enter') onPick(id)
          return
        }
        event.preventDefault()
        onPick(id)
        const by = { x: key[0] * KEY_STEP, y: key[1] * KEY_STEP }
        onMove(id, part, { x: at.x + by.x, y: at.y + by.y }, by, true)
      }}
    >
      {children}
    </g>
  )
}

/** One mark on the map: drag it to move it, click it to pick it. */
export function MarkView({ mark, active, size, metre, toMapPoint, onPick, onMove, onDelete }: MarkViewProps) {
  const name = markName(mark)
  const ink = inkOf(mark.color, mark.kind === 'ally' ? 'var(--tac-plan)' : ENEMY)
  const start = mark.kind === 'line' ? mark.points[0]! : mark.at
  const end = mark.kind === 'line' ? mark.points.at(-1)! : mark.at
  const about = hint(name, isAgentMark(mark) ? 'You put this here. Drag it to move it. Click it to add skills.' : 'You drew this. Drag it to move it. Click it to change its color or delete it.')
  const drag = { id: mark.id, toMapPoint, onPick, onMove }

  return (
    <g>
      {mark.kind === 'effect' && <EffectArea mark={mark} metre={metre} />}
      <DragHandle {...drag} part="all" at={start} label={`Move ${name}`} about={about}>
        {mark.kind === 'line' ? (
          <>
            <path d={linePath(mark.points)} fill="none" stroke="transparent" strokeWidth={24 * size} />
            <LineShape line={mark} size={size} active={active} />
          </>
        ) : (
          <g transform={`translate(${mark.at.x} ${mark.at.y}) scale(${size})`}>
            <circle r="24" fill="transparent" />
            {isAgentMark(mark) && (
              <AgentPin agent={mark.agent} tag={mark.kind === 'enemy' ? 'ENEMY' : agentName(mark.agent)} color={ink} thick={active || mark.kind === 'ally'} />
            )}
            {mark.kind === 'effect' && (
              <>
                <circle className="tac-ring" r="15" fill="#0b0f18" stroke={ink} strokeWidth={active ? 3.6 : 2.2} />
                <g transform="translate(-9.6 -9.6) scale(0.8)" fill="#fff"><GameIconShape name={EFFECT_ICONS[mark.effect]} /></g>
              </>
            )}
            {mark.kind === 'kill' && (
              <>
                <circle className="tac-ring" r="16" fill="#0b0f18" stroke={ink} strokeWidth={active ? 3.6 : 2.2} />
                <g transform="translate(-10.5 -10.5) scale(0.875)" fill="#fff"><GameIconShape name="kill" /></g>
              </>
            )}
            {mark.kind === 'cross' && (
              <g fill="none" strokeLinecap="round">
                <path d="M-12 -12 12 12M12 -12-12 12" stroke="#0b0f18" strokeWidth={active ? 12 : 10.5} />
                <path d="M-12 -12 12 12M12 -12-12 12" stroke={ink} strokeWidth={active ? 7 : 5.5} />
              </g>
            )}
          </g>
        )}
      </DragHandle>
      {active && mark.kind === 'line' &&
        ([['start', start], ['end', end]] as const).map(([part, at]) => (
          <DragHandle key={part} {...drag} part={part} at={at} label={`Move the ${part} of ${name}`} about={`Drag to move this ${part}`}>
            <g transform={`translate(${at.x} ${at.y}) scale(${size})`}>
              <circle r="18" fill="transparent" />
              <circle r="7" fill={inkOf(mark.color, mark.wall === true ? ENEMY : MARK_COLORS.white)} stroke="#0b0f18" strokeWidth="2" />
            </g>
          </DragHandle>
        ))}
      {active && <DeleteDot at={end} size={size} label={`Delete ${name}`} onDelete={() => onDelete(mark.id)} />}
    </g>
  )
}
