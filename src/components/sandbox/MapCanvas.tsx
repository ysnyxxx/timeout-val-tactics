import { useCallback, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import {
  ArrowUpFromLine,
  Lock,
  LockOpen,
  Maximize2,
  Minimize2,
  Trash2,
} from 'lucide-react'

import type {
  LayerToggles,
  OperatorNode,
  PlacedUtility,
  Vec2,
} from '../../types/tactics.ts'
import type { SightlineResult } from '../../engine/raycast.ts'
import { MAP_CALLOUTS, MAP_SIZE, SCHEMATIC_WALLS } from '../../data/sampleData.ts'
import type { Viewport } from '../../hooks/useViewport.ts'
import { useRafThrottle } from '../../hooks/useRafThrottle.ts'
import { polygonPoints } from '../../data/utilityAdapter.ts'
import type { HistoricalCastEvent } from '../../types/tactics.ts'

export interface MapCanvasProps {
  readonly utilities: readonly PlacedUtility[]
  readonly operators: readonly OperatorNode[]
  readonly sightlines: ReadonlyMap<string, SightlineResult>
  readonly castEvents: readonly HistoricalCastEvent[]
  readonly layers: LayerToggles
  readonly viewport: Viewport
  readonly spaceHeld: boolean
  readonly compare: boolean
  readonly selectedUtilityId: string | null
  readonly selectedOperatorId: string
  readonly highlightSpots: readonly Vec2[]
  readonly armed: PlacedUtility['kind'] | null
  readonly onPlace: (point: Vec2) => void
  readonly onSelectUtility: (id: string | null) => void
  readonly onSelectOperator: (id: string) => void
  readonly onBeginDrag: () => void
  readonly onMoveUtility: (id: string, center: Vec2) => void
  readonly onMoveOperator: (id: string, position: Vec2) => void
  readonly onResize: (id: string, delta: number) => void
  readonly onToggleLock: (id: string) => void
  readonly onTogglePlane: (id: string) => void
  readonly onDelete: (id: string) => void
  readonly onPanStart: (x: number, y: number) => void
  readonly onPanMove: (x: number, y: number) => void
  readonly onPanEnd: () => void
  readonly onWheel: (event: React.WheelEvent<SVGSVGElement>) => void
  readonly children?: ReactNode
  readonly onSvgRef: (element: SVGSVGElement | null) => void
}

type DragTarget =
  | { readonly kind: 'utility'; readonly id: string }
  | { readonly kind: 'operator'; readonly id: string }
  | { readonly kind: 'pan' }
  | null


export function MapCanvas(props: MapCanvasProps) {
  const svgRef = useRef<SVGSVGElement | null>(null)
  const { onSvgRef } = props
  const attachSvg = useCallback(
    (element: SVGSVGElement | null) => {
      svgRef.current = element
      onSvgRef(element)
    },
    [onSvgRef],
  )
  const dragRef = useRef<DragTarget>(null)
  const [hoverOp, setHoverOp] = useState<string | null>(null)

  const { viewport } = props

  /** Pointer -> SVG user space, then undo the pan/zoom group transform. */
  const toMapPoint = useCallback(
    (clientX: number, clientY: number): Vec2 => {
      const svg = svgRef.current
      if (svg === null) return { x: 0, y: 0 }
      const ctm = svg.getScreenCTM()
      if (ctm === null) return { x: 0, y: 0 }
      const pt = svg.createSVGPoint()
      pt.x = clientX
      pt.y = clientY
      const local = pt.matrixTransform(ctm.inverse())
      return {
        x: (local.x - viewport.tx) / viewport.scale,
        y: (local.y - viewport.ty) / viewport.scale,
      }
    },
    [viewport.tx, viewport.ty, viewport.scale, svgRef],
  )

  /** Pointer -> SVG user space WITHOUT the group transform (for panning). */
  const toSvgPoint = useCallback((clientX: number, clientY: number): Vec2 => {
    const svg = svgRef.current
    if (svg === null) return { x: 0, y: 0 }
    const ctm = svg.getScreenCTM()
    if (ctm === null) return { x: 0, y: 0 }
    const pt = svg.createSVGPoint()
    pt.x = clientX
    pt.y = clientY
    const local = pt.matrixTransform(ctm.inverse())
    return { x: local.x, y: local.y }
  }, [])

  // One raycast re-run per animation frame while dragging, not per pointermove.
  const throttledMove = useRafThrottle<{ target: DragTarget; point: Vec2 }>(
    ({ target, point }) => {
      if (target === null) return
      if (target.kind === 'utility') props.onMoveUtility(target.id, point)
      if (target.kind === 'operator') props.onMoveOperator(target.id, point)
    },
  )

  const throttledPan = useRafThrottle<Vec2>((point) => {
    props.onPanMove(point.x, point.y)
  })

  const handlePointerDownBackground = (event: React.PointerEvent<SVGSVGElement>) => {
    // Space+drag (or middle mouse) pans; otherwise a click places or deselects.
    if (props.spaceHeld || event.button === 1) {
      event.preventDefault()
      dragRef.current = { kind: 'pan' }
      const p = toSvgPoint(event.clientX, event.clientY)
      props.onPanStart(p.x, p.y)
      event.currentTarget.setPointerCapture(event.pointerId)
      return
    }
    if (event.button !== 0) return

    if (props.armed !== null) {
      props.onPlace(toMapPoint(event.clientX, event.clientY))
      return
    }
    props.onSelectUtility(null)
  }

  const handlePointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    const target = dragRef.current
    if (target === null) return
    if (target.kind === 'pan') {
      throttledPan(toSvgPoint(event.clientX, event.clientY))
      return
    }
    throttledMove({ target, point: toMapPoint(event.clientX, event.clientY) })
  }

  const handlePointerUp = (event: React.PointerEvent<SVGSVGElement>) => {
    if (dragRef.current?.kind === 'pan') props.onPanEnd()
    dragRef.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  const beginUtilityDrag = (
    event: React.PointerEvent<SVGElement>,
    utility: PlacedUtility,
  ) => {
    event.stopPropagation()
    if (event.button !== 0) return
    props.onSelectUtility(utility.id)
    if (utility.locked) return
    props.onBeginDrag()
    dragRef.current = { kind: 'utility', id: utility.id }
    svgRef.current?.setPointerCapture(event.pointerId)
  }

  const beginOperatorDrag = (
    event: React.PointerEvent<SVGElement>,
    operator: OperatorNode,
  ) => {
    event.stopPropagation()
    if (event.button !== 0) return
    props.onSelectOperator(operator.id)
    props.onBeginDrag()
    dragRef.current = { kind: 'operator', id: operator.id }
    svgRef.current?.setPointerCapture(event.pointerId)
  }

  const selected = useMemo(
    () => props.utilities.find((u) => u.id === props.selectedUtilityId) ?? null,
    [props.utilities, props.selectedUtilityId],
  )

  const hoveredOperator = useMemo(
    () => props.operators.find((o) => o.id === hoverOp) ?? null,
    [props.operators, hoverOp],
  )

  // Measure the rendered SVG so HTML overlays (toolbar, tooltip) can be
  // positioned exactly over map coordinates.
  const wrapRef = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState<{ w: number; h: number }>({ w: 0, h: 0 })

  const measure = useCallback((node: HTMLDivElement | null) => {
    wrapRef.current = node
    if (node === null) return
    const update = () =>
      setBox({ w: node.clientWidth, h: node.clientHeight })
    update()
    const ro = new ResizeObserver(update)
    ro.observe(node)
    return () => ro.disconnect()
  }, [])

  /** Map space -> overlay pixel space, accounting for viewBox letterboxing. */
  const toScreen = useCallback(
    (point: Vec2): { left: number; top: number } => {
      const fit = Math.min(box.w, box.h) / MAP_SIZE
      const offX = (box.w - MAP_SIZE * fit) / 2
      const offY = (box.h - MAP_SIZE * fit) / 2
      return {
        left: offX + (viewport.tx + point.x * viewport.scale) * fit,
        top: offY + (viewport.ty + point.y * viewport.scale) * fit,
      }
    },
    [box.w, box.h, viewport.tx, viewport.ty, viewport.scale],
  )

  const cursorClass = props.spaceHeld ? ' canvas-svg--pannable' : ''

  return (
    <div className="canvas-wrap" ref={measure}>
      <svg
        ref={attachSvg}
        className={`canvas-svg${cursorClass}`}
        viewBox={`0 0 ${MAP_SIZE} ${MAP_SIZE}`}
        preserveAspectRatio="xMidYMid meet"
        onPointerDown={handlePointerDownBackground}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={props.onWheel}
      >
        <defs>
          <pattern id="grid" width="50" height="50" patternUnits="userSpaceOnUse">
            <path
              d="M 50 0 L 0 0 0 50"
              fill="none"
              stroke="#1b2535"
              strokeWidth="1"
            />
          </pattern>
          <marker
            id="aim-arrow"
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerWidth="5"
            markerHeight="5"
            orient="auto-start-reverse"
          >
            <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--map-cast)" />
          </marker>
        </defs>

        <g transform={`translate(${viewport.tx} ${viewport.ty}) scale(${viewport.scale})`}>
          <rect x="0" y="0" width={MAP_SIZE} height={MAP_SIZE} fill="url(#grid)" />

          {/* ---- Baseline sightlines (Hold to Compare reveals these) ---- */}
          {props.layers.opSightlines &&
            props.compare &&
            props.operators.map((op) => {
              const result = props.sightlines.get(op.id)
              if (result === undefined) return null
              return (
                <polygon
                  key={`base-${op.id}`}
                  points={polygonPoints(result.unblockedPolygon)}
                  fill="var(--map-sightline)"
                  fillOpacity="0.3"
                  stroke="var(--map-sightline)"
                  strokeWidth="2"
                  strokeDasharray="8 5"
                />
              )
            })}

          {/* ---- Occluded sightlines (the live state) ---- */}
          {props.layers.opSightlines &&
            !props.compare &&
            props.operators.map((op) => {
              const result = props.sightlines.get(op.id)
              if (result === undefined) return null
              return (
                <polygon
                  key={`live-${op.id}`}
                  points={polygonPoints(result.polygon)}
                  fill="var(--map-sightline)"
                  fillOpacity="0.17"
                  stroke="var(--map-sightline)"
                  strokeWidth="1.5"
                />
              )
            })}

          {/* ---- Walls. Half-height walls are DASHED, full-height SOLID ---- */}
          {SCHEMATIC_WALLS.map((w) => {
            const halfHeight = !w.blocks.includes('elevated')
            return (
              <line
                key={w.id}
                x1={w.a.x}
                y1={w.a.y}
                x2={w.b.x}
                y2={w.b.y}
                stroke={halfHeight ? 'var(--map-wall-half)' : 'var(--map-wall)'}
                strokeWidth={props.layers.wallCollision ? 5 : 3}
                strokeDasharray={halfHeight ? '12 7' : undefined}
                strokeLinecap="round"
              />
            )
          })}

          {/* ---- Historical cast origins (REAL recorded data) ---- */}
          {props.layers.castOrigin &&
            props.castEvents.map((event) => {
              const len = 85
              const tipX = event.castPosition.x + Math.cos(event.viewDirection) * len
              const tipY = event.castPosition.y + Math.sin(event.viewDirection) * len
              return (
                <g key={event.id} opacity="0.85">
                  <line
                    x1={event.castPosition.x}
                    y1={event.castPosition.y}
                    x2={tipX}
                    y2={tipY}
                    stroke="var(--map-cast)"
                    strokeWidth="2"
                    markerEnd="url(#aim-arrow)"
                  />
                  <circle
                    cx={event.castPosition.x}
                    cy={event.castPosition.y}
                    r="6"
                    fill="var(--bg-0)"
                    stroke="var(--map-cast)"
                    strokeWidth="2"
                  />
                  <title>
                    {`Cast origin - ${event.ability} - ${event.movement.state} (real recorded data; landing point NOT recorded)`}
                  </title>
                </g>
              )
            })}

          {/* ---- Highlighted favourite spots (1/2/3) ---- */}
          {props.highlightSpots.map((spot, index) => (
            <g key={`spot-${index}`}>
              <circle
                cx={spot.x}
                cy={spot.y}
                r="19"
                fill="none"
                stroke="var(--elevated)"
                strokeWidth="2.5"
                strokeDasharray="5 4"
              />
              <text
                x={spot.x}
                y={spot.y + 5}
                textAnchor="middle"
                fontSize="16"
                fontWeight="800"
                fill="var(--elevated)"
              >
                {index + 1}
              </text>
            </g>
          ))}

          {/* ---- Placed utility ---- */}
          {props.utilities.map((u) => {
            const isSelected = u.id === props.selectedUtilityId
            const elevated = u.plane === 'elevated'
            const stroke =
              u.kind === 'smoke'
                ? 'var(--map-smoke)'
                : u.kind === 'flash'
                  ? 'var(--map-flash)'
                  : 'var(--map-recon)'
            return (
              <g
                key={u.id}
                onPointerDown={(event) => beginUtilityDrag(event, u)}
                style={{ cursor: u.locked ? 'not-allowed' : 'grab' }}
              >
                <circle
                  cx={u.center.x}
                  cy={u.center.y}
                  r={u.radius}
                  fill={stroke}
                  fillOpacity={u.kind === 'smoke' ? 0.26 : 0.13}
                  stroke={stroke}
                  strokeWidth={isSelected ? 3 : 2}
                  strokeDasharray={elevated ? '9 6' : u.kind === 'smoke' ? undefined : '4 4'}
                />
                <circle cx={u.center.x} cy={u.center.y} r="3.5" fill={stroke} />
                {elevated && (
                  <text
                    x={u.center.x}
                    y={u.center.y - u.radius - 7}
                    textAnchor="middle"
                    fontSize="15"
                    fontWeight="700"
                    fill="var(--elevated)"
                  >
                    ELEVATED
                  </text>
                )}
                {u.locked && (
                  <text
                    x={u.center.x}
                    y={u.center.y + 20}
                    textAnchor="middle"
                    fontSize="15"
                    fill="var(--fg-1)"
                  >
                    LOCKED
                  </text>
                )}
                <title>
                  {`${u.kind} - ${u.plane}${u.locked ? ' - locked' : ''}${
                    u.kind === 'smoke' ? '' : ' (visual aid only, does not occlude)'
                  }`}
                </title>
              </g>
            )
          })}

          {/* ---- Enemy Operator nodes ---- */}
          {props.operators.map((op) => {
            const result = props.sightlines.get(op.id)
            const isSelected = op.id === props.selectedOperatorId
            const elevated = op.plane === 'elevated'
            return (
              <g
                key={op.id}
                onPointerDown={(event) => beginOperatorDrag(event, op)}
                onPointerEnter={() => setHoverOp(op.id)}
                onPointerLeave={() => setHoverOp((prev) => (prev === op.id ? null : prev))}
                onClick={(event) => {
                  event.stopPropagation()
                  props.onSelectOperator(op.id)
                }}
                style={{ cursor: 'grab' }}
              >
                <circle
                  cx={op.position.x}
                  cy={op.position.y}
                  r="15"
                  fill="var(--bg-0)"
                  stroke="var(--map-sightline)"
                  strokeWidth={isSelected ? 4 : 2.5}
                  strokeDasharray={elevated ? '7 4' : undefined}
                />
                <text
                  x={op.position.x}
                  y={op.position.y + 5}
                  textAnchor="middle"
                  fontSize="15"
                  fontWeight="800"
                  fill="var(--map-sightline)"
                >
                  {elevated ? 'H' : 'OP'}
                </text>
                {result !== undefined && result.elevatedAngleUnblockedWarning && (
                  <text
                    x={op.position.x}
                    y={op.position.y - 23}
                    textAnchor="middle"
                    fontSize="15"
                    fontWeight="800"
                    fill="var(--sev-critical)"
                  >
                    ANGLE OPEN
                  </text>
                )}
              </g>
            )
          })}

          {/* ---- Callout names ---- */}
          {props.layers.calloutNames &&
            MAP_CALLOUTS.map((callout) => (
              <text
                key={callout.id}
                x={callout.position.x}
                y={callout.position.y}
                textAnchor="middle"
                fontSize="15"
                fontWeight="600"
                fill={callout.plane === 'elevated' ? 'var(--elevated)' : 'var(--fg-2)'}
                style={{ pointerEvents: 'none', letterSpacing: '0.04em' }}
              >
                {callout.name}
                {callout.plane === 'elevated' ? ' \u2191' : ''}
              </text>
            ))}
        </g>
      </svg>

      {/* ---- Floating toolbar for the selected utility ---- */}
      {selected !== null && (
        <div
          className="util-toolbar"
          style={{
            left: toScreen(selected.center).left,
            top: toScreen(selected.center).top - selected.radius * viewport.scale * (Math.min(box.w, box.h) / MAP_SIZE) - 8,
          }}
          role="toolbar"
          aria-label={`${selected.kind} controls`}
        >
          <button onClick={() => props.onResize(selected.id, 12)} title="Grow radius">
            <Maximize2 size={13} />
          </button>
          <button onClick={() => props.onResize(selected.id, -12)} title="Shrink radius">
            <Minimize2 size={13} />
          </button>
          <button
            onClick={() => props.onTogglePlane(selected.id)}
            title={
              selected.plane === 'ground'
                ? 'Mark as elevated (only if it truly reaches that height)'
                : 'Mark as ground level'
            }
            aria-pressed={selected.plane === 'elevated'}
          >
            <ArrowUpFromLine size={13} /> {selected.plane === 'ground' ? 'Ground' : 'Elevated'}
          </button>
          <button
            onClick={() => props.onToggleLock(selected.id)}
            title={selected.locked ? 'Unlock position' : 'Lock position'}
            aria-pressed={selected.locked}
          >
            {selected.locked ? <Lock size={13} /> : <LockOpen size={13} />}
          </button>
          <button onClick={() => props.onDelete(selected.id)} title="Delete (Del)">
            <Trash2 size={13} />
          </button>
        </div>
      )}

      {/* ---- Operator hover tooltip ---- */}
      {hoveredOperator !== null && (
        <div
          className="map-tooltip"
          style={{
            left: toScreen(hoveredOperator.position).left,
            top: toScreen(hoveredOperator.position).top - 24,
          }}
        >
          <strong>{hoveredOperator.label ?? 'Operator'}</strong>
          <br />
          Planar LOS Blocked % (2D approx.):{' '}
          <strong className="mono">
            {(props.sightlines.get(hoveredOperator.id)?.planarLosBlockedPct ?? 0).toFixed(1)}%
          </strong>
          {hoveredOperator.plane === 'elevated' && (
            <>
              <br />
              <span style={{ color: 'var(--elevated)' }}>Elevated plane</span>
            </>
          )}
          <br />
          <span style={{ color: 'var(--fg-2)' }}>Drag to test angles · click for profiler</span>
        </div>
      )}

      {props.children}
    </div>
  )
}
