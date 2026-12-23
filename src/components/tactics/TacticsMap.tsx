import { useCallback, useEffect, useMemo, useRef } from 'react'
import type { ReactNode } from 'react'

import type { Aim, MapTactics, Phase, Tactic } from '../../data/tactics.ts'
import { abilityName, agentName, markerTime, spreadPoints, toMap } from '../../data/tactics.ts'
import { MAP_SIZE } from '../../data/sampleData.ts'
import type { Vec2 } from '../../types/tactics.ts'
import type { useViewport } from '../../hooks/useViewport.ts'
import { AbilityMark } from './AbilityIcon.tsx'
import { AgentDisc } from './AgentPortrait.tsx'
import type { ReachMap } from '../../engine/reach.ts'
import type { PlanItem } from './plan.ts'
import { planAngle } from './plan.ts'
import { PlanMarker } from './PlanMarker.tsx'
import { FlashLayer, ReachArea } from './ReachLayer.tsx'
import { BlueprintWalls } from '../map/BlueprintLayers.tsx'
import { MapBase, MapLabels } from '../map/MapBase.tsx'

function AimArrow({ from, aim, length, color }: {
  readonly from: Vec2
  readonly aim: Aim
  readonly length: number
  readonly color: string
}) {
  const a = (aim.deg * Math.PI) / 180
  const tip = { x: from.x + Math.cos(a) * length, y: from.y + Math.sin(a) * length }
  const wing = (turn: number) =>
    `${tip.x - Math.cos(a + turn) * 10} ${tip.y - Math.sin(a + turn) * 10}`
  const d = `M${from.x} ${from.y}L${tip.x} ${tip.y}M${wing(0.5)}L${tip.x} ${tip.y}L${wing(-0.5)}`
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} stroke="#0b0f18" strokeWidth="6" />
      <path d={d} stroke={color} strokeWidth="2.8" />
    </g>
  )
}

/** The ability's icon, on the corner of a portrait. */
export function AbilityBadge({ ability, x, y, color }: {
  readonly ability: string
  readonly x: number
  readonly y: number
  readonly color: string
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r="11.5" fill="#0b0f18" stroke={color} strokeWidth="1.8" />
      <AbilityMark ability={ability} size={17} />
    </g>
  )
}

/** The usual time in the round, under a marker. */
function TimeTag({ text, y, color }: {
  readonly text: string
  readonly y: number
  readonly color: string
}) {
  const width = text.length * 7 + 7
  return (
    <g transform={`translate(0 ${y})`}>
      <rect x={-width / 2} y="-8" width={width} height="16" rx="4" fill="#0b0f18" stroke={color} strokeWidth="1" />
      <text className="tac-time" y="4.3" textAnchor="middle">{text}</text>
    </g>
  )
}

const aimAngle = (t: Tactic) => (t.aim === null ? null : (t.aim.deg * Math.PI) / 180)
const markerRadius = (t: Tactic) => 13 + Math.min(4, Math.sqrt(t.n) / 5)

/** `b`, pushed directly away from `a` when closer than `gap`. */
function moveApart(a: Vec2, b: Vec2, gap: number): Vec2 {
  const d = Math.hypot(b.x - a.x, b.y - a.y)
  if (d >= gap) return b
  if (d < 1) return { x: a.x + gap, y: a.y }
  return { x: a.x + ((b.x - a.x) * gap) / d, y: a.y + ((b.y - a.y) * gap) / d }
}

interface TacticsMapProps {
  readonly map: MapTactics
  readonly tactics: readonly Tactic[]
  readonly selectedId: string | null
  /** The phase being filtered on; markers then show their time in that phase. */
  readonly phase: Phase | null
  /** Index into the selected tactic's combos. */
  readonly comboIndex: number
  readonly onSelect: (id: string | null) => void
  /** Spot being pointed at in the list. */
  readonly hoveredId: string | null
  readonly view: ReturnType<typeof useViewport>
  readonly reach: ReachMap
  /** Skills the user placed. */
  readonly plan: readonly PlanItem[]
  readonly planId: string | null
  readonly onPlan: (id: string | null) => void
  readonly onPlanMove: (id: string, end: 'from' | 'to', point: Vec2) => void
  /** A skill is waiting for a place; the next click on the map gives it. */
  readonly placing: boolean
  readonly onPlace: (point: Vec2) => void
  readonly children?: ReactNode
}

export function TacticsMap(props: TacticsMapProps) {
  const { map, tactics, phase, selectedId, view, onSelect } = props
  const svgRef = useRef<SVGSVGElement | null>(null)
  const layerRef = useRef<SVGGElement | null>(null)
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null)
  const panned = useRef(false)

  // Markers grow more slowly than the map, so zooming in separates crowded ones.
  const size = view.viewport.scale ** -0.6
  const points = useMemo(
    () => spreadPoints(tactics.map((t) => toMap(map.geometry, t.pos)), 47 * size, 30 * size),
    [map, tactics, size],
  )
  const selectedIndex = tactics.findIndex((t) => t.id === selectedId)
  const selected = selectedIndex < 0 ? null : tactics[selectedIndex]!
  const combo = selected?.combos[props.comboIndex] ?? null
  const partner = combo?.at ? toMap(map.geometry, combo.at) : null
  // Once picked, a marker sits on its exact position instead of its nudged one.
  const origin = selected === null ? null : toMap(map.geometry, selected.pos)
  // A teammate standing on the same spot still needs its own marker.
  const partnerPoint =
    partner === null || origin === null
      ? null
      : moveApart(origin, partner, 50 * size)

  /** Client pixels -> svg units, so panning tracks the pointer at any size. */
  const toUnits = useCallback((event: { clientX: number; clientY: number }) => {
    const box = svgRef.current!.getBoundingClientRect()
    const k = MAP_SIZE / Math.min(box.width, box.height)
    return [event.clientX * k, event.clientY * k] as const
  }, [])

  /** Client pixels -> map position, whatever the zoom. */
  const toMapPoint = useCallback((event: { clientX: number; clientY: number }): Vec2 => {
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(layerRef.current!.getScreenCTM()!.inverse())
    return { x: p.x, y: p.y }
  }, [])

  // React attaches wheel listeners as passive, which would scroll the page too.
  const { zoomIn, zoomOut } = view
  useEffect(() => {
    const svg = svgRef.current!
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      if (event.deltaY < 0) zoomIn()
      else zoomOut()
    }
    svg.addEventListener('wheel', onWheel, { passive: false })
    return () => svg.removeEventListener('wheel', onWheel)
  }, [zoomIn, zoomOut])

  const active = props.plan.find((item) => item.id === props.planId) ?? null
  const dim = selected !== null || active !== null || props.placing

  // Draw the selected marker last so nothing covers it.
  const order = tactics.map((_, i) => i).sort((a, b) => Number(a === selectedIndex) - Number(b === selectedIndex))

  return (
    <div className="canvas-wrap">
      <svg
        ref={svgRef}
        className={`canvas-svg tac-svg${props.placing ? ' tac-svg--placing' : ''}`}
        viewBox={`0 0 ${MAP_SIZE} ${MAP_SIZE}`}
        preserveAspectRatio="xMidYMid meet"
        onPointerDown={(event) => {
          drag.current = { x: event.clientX, y: event.clientY, moved: false }
          view.beginPan(...toUnits(event))
        }}
        onPointerMove={(event) => {
          const d = drag.current
          if (d === null) return
          if (!d.moved && Math.hypot(event.clientX - d.x, event.clientY - d.y) < 4) return
          if (!d.moved) event.currentTarget.setPointerCapture(event.pointerId)
          d.moved = true
          view.movePan(...toUnits(event))
        }}
        onPointerUp={(event) => {
          const moved = drag.current?.moved === true
          drag.current = null
          panned.current = moved
          view.endPan()
          if (moved) return
          if (!props.placing && (event.target as Element).closest('.tac-node') === null) onSelect(null)
        }}
        onPointerCancel={() => {
          drag.current = null
          view.endPan()
        }}
        onClick={(event) => {
          // On click, not on release: otherwise the same click also opens the marker underneath.
          if (props.placing && !panned.current) props.onPlace(toMapPoint(event))
        }}
      >
        <defs>
          <clipPath id="tac-disc" clipPathUnits="objectBoundingBox">
            <circle cx="0.5" cy="0.5" r="0.5" />
          </clipPath>
        </defs>
        <g ref={layerRef} transform={`translate(${view.viewport.tx} ${view.viewport.ty}) scale(${view.viewport.scale})`}>
          <MapBase idPrefix="tac" geometry={map.geometry} />
          <BlueprintWalls geometry={map.geometry} />
          <MapLabels places={map.places} />
          {origin !== null && selected !== null && (
            <ReachArea map={props.reach} ability={selected.ability} from={origin} angle={aimAngle(selected)} />
          )}
          {active !== null && (
            <ReachArea map={props.reach} ability={active.ability} from={active.from} angle={planAngle(active)} />
          )}

          {order.map((i) => {
            const t = tactics[i]!
            const p = i === selectedIndex && origin !== null ? origin : points[i]!
            const isCombo = t.combos.length > 0
            const isSelected = i === selectedIndex
            const r = markerRadius(t)
            const color = isCombo ? 'var(--tac-combo)' : 'var(--tac-solo)'
            // The second disc sits behind the aim arrow, so it never hides it.
            const back = t.aim === null ? -Math.PI / 4 : ((t.aim.deg + 180) * Math.PI) / 180
            const time = markerTime(t, phase)
            const label =
              `${agentName(t.agent)} ${abilityName(t.ability)} near ${t.place}, ${t.n} uses${time === null ? '' : `, usually ${time}`}` +
              (isCombo ? ', teammate combo' : '')
            return (
              <g
                key={t.id}
                transform={`translate(${p.x} ${p.y}) scale(${size})`}
                className={`tac-node${t.id === props.hoveredId ? ' tac-node--hover' : ''}`}
                role="button"
                tabIndex={0}
                aria-label={label}
                aria-pressed={isSelected}
                opacity={dim && !isSelected ? 0.35 : 1}
                onClick={() => !props.placing && onSelect(t.id)}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter' && event.key !== ' ') return
                  event.preventDefault()
                  onSelect(t.id)
                }}
              >
                <title>{label}</title>
                {t.aim !== null && (
                  <AimArrow from={{ x: 0, y: 0 }} aim={t.aim} length={isSelected ? 84 : r + 15} color={color} />
                )}
                {/* Two overlapping portraits = two players. */}
                {isCombo && (
                  <AgentDisc
                    agent={t.combos[0]!.agent}
                    x={Math.cos(back) * 13} y={Math.sin(back) * 13} r={r - 3} ring={color}
                  />
                )}
                <AgentDisc agent={t.agent} x={0} y={0} r={r} ring={color} thick={isSelected} />
                <AbilityBadge ability={t.ability} x={r * 0.9} y={-r * 0.6} color={color} />
              </g>
            )
          })}

          {selected !== null && combo !== null && origin !== null && partnerPoint !== null && (
            <g style={{ pointerEvents: 'none' }}>
              <line
                x1={origin.x} y1={origin.y} x2={partnerPoint.x} y2={partnerPoint.y}
                stroke="var(--tac-combo)" strokeWidth="2.4" strokeDasharray="7 6"
              />
              <g transform={`translate(${partnerPoint.x} ${partnerPoint.y}) scale(${size})`}>
                {combo.aim !== null && (
                  <AimArrow from={{ x: 0, y: 0 }} aim={combo.aim} length={66} color="var(--tac-combo)" />
                )}
                <AgentDisc agent={combo.agent} x={0} y={0} r={17} ring="var(--tac-combo)" dashed />
                <AbilityBadge ability={combo.ability} x={15} y={-10} color="var(--tac-combo)" />
                <text
                  y="34" textAnchor="middle" fontSize="14" fontWeight="700"
                  fill="var(--tac-combo)" stroke="#0b0f18" strokeWidth="4" paintOrder="stroke"
                >
                  {agentName(combo.agent)}
                </text>
              </g>
            </g>
          )}

          {origin !== null && selected !== null && (
            <FlashLayer map={props.reach} ability={selected.ability} from={origin} angle={aimAngle(selected)} size={size} />
          )}
          {props.plan.map((item) => (
            <PlanMarker
              key={item.id} item={item} active={item.id === props.planId} size={size} map={props.reach}
              toMapPoint={toMapPoint} onPick={props.onPlan} onMove={props.onPlanMove}
              dimmed={(selected !== null || props.planId !== null) && item.id !== props.planId}
            />
          ))}

          {/* Times go on top, so a neighbouring marker never hides one. */}
          {order.map((i) => {
            const t = tactics[i]!
            const time = markerTime(t, phase)
            if (time === null) return null
            const p = i === selectedIndex && origin !== null ? origin : points[i]!
            return (
              <g
                key={t.id}
                className="tac-node"
                aria-hidden
                opacity={dim && i !== selectedIndex ? 0.35 : 1}
                transform={`translate(${p.x} ${p.y}) scale(${size})`}
                onClick={() => !props.placing && onSelect(t.id)}
              >
                <TimeTag text={time} y={markerRadius(t) + 6} color={t.combos.length > 0 ? 'var(--tac-combo)' : 'var(--tac-solo)'} />
              </g>
            )
          })}
        </g>
      </svg>
      {props.children}
    </div>
  )
}
