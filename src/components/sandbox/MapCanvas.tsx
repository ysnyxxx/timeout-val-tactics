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
import { MAP_SIZE } from '../../data/sampleData.ts'
import {
  FloorplanCover,
  FloorplanDefs,
  FloorplanLabels,
  FloorplanSurface,
  FloorplanVoid,
  FloorplanZones,
  UtilityGraphic,
} from '../map/Floorplan.tsx'
import { PlayerTokens } from '../map/PlayerTokens.tsx'
import { SCHEMATIC_WALLS } from '../../data/sampleData.ts'
import { ANGLE_OPEN_FONT, ANGLE_OPEN_OFFSET } from '../../data/floorplan.ts'
import type { PlayerSnapshot } from '../../data/roster.ts'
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
  /** Ids placed in the last action, animated in by the canvas. */
  readonly recentIds?: readonly string[]
  /** The 10-player roster sampled at the current scrub position. */
  readonly players: readonly PlayerSnapshot[]
  /** Which player token is the active Operator duel. */
  readonly focusPlayerId: string
  /** Dim the nine non-Operator tokens so the duel reads at a glance. */
  readonly dimOthers: boolean
  readonly onSvgRef: (element: SVGSVGElement | null) => void
}

type DragTarget =
  | { readonly kind: 'utility'; readonly id: string }
  | { readonly kind: 'operator'; readonly id: string }
  | { readonly kind: 'pan' }
  | null


/** SVG ids are document-global, so each blueprint namespaces its own. */
const ID = 'sbx'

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

  /**
   * Place the floating toolbar BELOW the selected utility by default.
   *
   * Above-placement used to drop it straight onto the Mid / Door region
   * captions. Below is clear in almost every case; we only flip back up
   * when the canvas bottom would cut it off, and clamp on every edge.
   */
  const toolbarStyle = useMemo<React.CSSProperties>(() => {
    if (selected === null) return {}
    const fit = Math.min(box.w, box.h) / MAP_SIZE
    const screen = toScreen(selected.center)
    const radiusPx = selected.radius * viewport.scale * fit
    const TOOLBAR_H = 40

    const below = screen.top + radiusPx + 14
    const above = screen.top - radiusPx - 10
    const fitsBelow = below + TOOLBAR_H <= box.h - 6

    return {
      left: Math.min(Math.max(screen.left, 86), Math.max(86, box.w - 86)),
      top: fitsBelow ? below : Math.max(TOOLBAR_H, above),
      transform: fitsBelow ? 'translate(-50%, 0)' : 'translate(-50%, -100%)',
    }
  }, [selected, box.w, box.h, toScreen, viewport.scale])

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
        <FloorplanDefs idPrefix={ID} />
        <defs>
          <marker
            id={`${ID}-aim`}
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
          <FloorplanVoid />
          <FloorplanSurface />
          <FloorplanZones idPrefix={ID} />
          <FloorplanCover />

          {/* ---- Sightlines ----
            Hold to Compare renders BOTH layers at once: the bright dashed
            baseline (what the Operator could see with no utility) with the
            still-visible area punched out dark on top. The magenta ring
            between them IS the occlusion the smoke bought you. */}
          {props.layers.opSightlines &&
            props.operators.map((op) => {
              const result = props.sightlines.get(op.id)
              if (result === undefined) return null
              return (
                <g key={`los-${op.id}`}>
                  {props.compare && (
                    <polygon
                      className="los-baseline"
                      points={polygonPoints(result.unblockedPolygon)}
                    />
                  )}
                  <polygon
                    className={`los-live${props.compare ? ' los-live--compare' : ''}`}
                    points={polygonPoints(result.polygon)}
                    fill={props.compare ? undefined : `url(#${ID}-cone)`}
                  />
                </g>
              )
            })}

          {/* The floor edge IS the wall. This layer just makes the
              segments the raycast actually uses visible. */}
          {props.layers.wallCollision && (
            <g className="wall-debug">
              {SCHEMATIC_WALLS.map((w) => (
                <line
                  key={w.id}
                  x1={w.a.x}
                  y1={w.a.y}
                  x2={w.b.x}
                  y2={w.b.y}
                  stroke={w.blocks.includes('elevated') ? '#f5a524' : '#a78bfa'}
                  strokeWidth="2.5"
                  strokeDasharray={w.blocks.includes('elevated') ? undefined : '7 4'}
                />
              ))}
            </g>
          )}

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
          {props.utilities.map((u) => (
            <g
              key={u.id}
              onPointerDown={(event) => beginUtilityDrag(event, u)}
              style={{ cursor: u.locked ? 'not-allowed' : 'grab' }}
            >
              <UtilityGraphic
                idPrefix={ID}
                kind={u.kind}
                cx={u.center.x}
                cy={u.center.y}
                r={u.radius}
                elevated={u.plane === 'elevated'}
                selected={u.id === props.selectedUtilityId}
                justPlaced={props.recentIds?.includes(u.id)}
              />
              {u.locked && (
                <text
                  x={u.center.x}
                  y={u.center.y + u.radius + 22}
                  textAnchor="middle"
                  fontSize="17"
                  fontWeight="700"
                  letterSpacing="0.1em"
                  fill="var(--fg-1)"
                  stroke="var(--bp-bg)"
                  strokeWidth="4"
                  paintOrder="stroke"
                >
                  LOCKED
                </text>
              )}
              <title>
                {`${u.kind} - ${u.plane}${u.locked ? ' - locked' : ''}${
                  u.kind === 'smoke' ? '' : ' (coverage aid only - does not occlude)'
                }`}
              </title>
            </g>
          ))}

          {/* ---- 5v5 roster tokens ---- */}
          <PlayerTokens
            idPrefix={ID}
            players={props.players}
            focusId={props.focusPlayerId}
            dimOthers={props.dimOthers}
          />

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
                  /* Lifted clear of both the Operator ring and the HEAVEN
                     caption on the elevated shelf just below it. */
                  <text
                    x={op.position.x}
                    y={op.position.y - ANGLE_OPEN_OFFSET}
                    textAnchor="middle"
                    fontSize={ANGLE_OPEN_FONT}
                    fontWeight="800"
                    letterSpacing="0.1em"
                    fill="var(--sev-critical)"
                    stroke="var(--fp-void)"
                    strokeWidth="4.5"
                    paintOrder="stroke"
                  >
                    ANGLE OPEN
                  </text>
                )}
              </g>
            )
          })}

          {props.layers.calloutNames && <FloorplanLabels />}
        </g>
      </svg>

      {/* ---- Floating toolbar for the selected utility ---- */}
      {selected !== null && (
        <div
          className="util-toolbar"
          style={toolbarStyle}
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
