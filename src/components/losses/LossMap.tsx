import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'

import { MAP_SIZE } from '../../data/sampleData.ts'
import type { MapTactics } from '../../data/tactics.ts'
import { distance } from '../../engine/reach.ts'
import type { useViewport } from '../../hooks/useViewport.ts'
import type { Vec2 } from '../../types/tactics.ts'
import { BlueprintWalls } from '../map/BlueprintLayers.tsx'
import { MapBase, MapLabels } from '../map/MapBase.tsx'
import type { Mark, MarkPart } from '../tactics/board.ts'
import { simplify } from '../tactics/board.ts'
import { LineShape, MarkView } from '../tactics/MarkLayer.tsx'
import type { LineLook } from '../tactics/tools.ts'
import { isUndoKey } from '../tactics/tools.ts'

export interface DeathPlace {
  readonly name: string
  readonly deaths: number
  /** How many of them were the first death of the round. */
  readonly first: number
}

interface LossMapProps {
  readonly map: MapTactics
  readonly metre: number
  readonly deaths: readonly DeathPlace[]
  readonly view: ReturnType<typeof useViewport>
  readonly marks: readonly Mark[]
  readonly markId: string | null
  readonly onMark: (id: string | null) => void
  readonly onMarkMove: (id: string, part: MarkPart, to: Vec2, by: Vec2, first: boolean) => void
  readonly onDelete: (id: string) => void
  /** A line tool is picked; dragging draws instead of moving the map. */
  readonly drawing: LineLook | null
  readonly onDraw: (points: readonly Vec2[]) => void
  /** The next click on the map puts something down. */
  readonly placing: boolean
  readonly onPlace: (point: Vec2) => void
  readonly children: ReactNode
}

/** Bigger for more deaths, by area. */
const deathRadius = (deaths: number) => 9 + 5 * Math.sqrt(deaths)

/** The map of a lost match: where players died, with the user's drawing on top. */
export function LossMap(props: LossMapProps) {
  const { map, view, deaths, drawing } = props
  const svgRef = useRef<SVGSVGElement | null>(null)
  const layerRef = useRef<SVGGElement | null>(null)
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null)
  const panned = useRef(false)
  const [stroke, setStroke] = useState<readonly Vec2[] | null>(null)
  const size = view.viewport.scale ** -0.6

  const spots = useMemo(
    () => deaths.flatMap((d) => {
      const at = map.places.find((p) => p.name === d.name)?.position
      return at === undefined ? [] : [{ ...d, at }]
    }),
    [deaths, map],
  )

  /** Client pixels -> svg units, so panning tracks the pointer at any size. */
  const toUnits = (event: { clientX: number; clientY: number }) => {
    const box = svgRef.current!.getBoundingClientRect()
    const k = MAP_SIZE / Math.min(box.width, box.height)
    return [event.clientX * k, event.clientY * k] as const
  }
  /** Client pixels -> map position, whatever the zoom. */
  const toMapPoint = (event: { clientX: number; clientY: number }): Vec2 => {
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(layerRef.current!.getScreenCTM()!.inverse())
    return { x: p.x, y: p.y }
  }

  const { zoomIn, zoomOut } = view
  useEffect(() => {
    // React attaches wheel listeners as passive, which would scroll the page too.
    const svg = svgRef.current!
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      if (event.deltaY < 0) zoomIn()
      else zoomOut()
    }
    svg.addEventListener('wheel', onWheel, { passive: false })
    return () => svg.removeEventListener('wheel', onWheel)
  }, [zoomIn, zoomOut])

  // Undo during a drag drops the line being drawn. This runs before the undo of the whole board.
  const onUndoKey = useEffectEvent((event: KeyboardEvent) => {
    if (stroke === null || !isUndoKey(event)) return
    event.stopImmediatePropagation()
    event.preventDefault()
    setStroke(null)
  })
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onUndoKey(event)
    window.addEventListener('keydown', listen, true)
    return () => window.removeEventListener('keydown', listen, true)
  }, [])

  const markView = (mark: Mark) => (
    <MarkView
      key={mark.id} mark={mark} active={mark.id === props.markId} size={size} metre={props.metre} toMapPoint={toMapPoint}
      onPick={props.onMark} onMove={props.onMarkMove} onDelete={props.onDelete}
    />
  )
  const under = (mark: Mark) => mark.kind === 'line' || mark.kind === 'effect'

  return (
    <div className="canvas-wrap">
      <svg
        ref={svgRef} viewBox={`0 0 ${MAP_SIZE} ${MAP_SIZE}`} aria-label={`${map.name}: where Cloud9 players died`}
        className={`canvas-svg tac-svg${props.placing || drawing !== null ? ' tac-svg--placing' : ''}`}
        onPointerDown={(event) => {
          if (drawing !== null) {
            if (event.button !== 0) return
            event.currentTarget.setPointerCapture(event.pointerId)
            setStroke([toMapPoint(event)])
            return
          }
          drag.current = { x: event.clientX, y: event.clientY, moved: false }
          view.beginPan(...toUnits(event))
        }}
        onPointerMove={(event) => {
          if (stroke !== null) {
            const p = toMapPoint(event)
            if (distance(stroke.at(-1)!, p) > 3) setStroke([...stroke, p])
            return
          }
          const d = drag.current
          if (d === null) return
          if (!d.moved && Math.hypot(event.clientX - d.x, event.clientY - d.y) < 4) return
          if (!d.moved) event.currentTarget.setPointerCapture(event.pointerId)
          d.moved = true
          view.movePan(...toUnits(event))
        }}
        onPointerUp={(event) => {
          if (stroke !== null) {
            // A click without a drag draws nothing.
            const points = simplify(stroke, 5)
            if (points.length > 1 && distance(points[0]!, points.at(-1)!) + stroke.length > 12) props.onDraw(points)
            setStroke(null)
            return
          }
          const moved = drag.current?.moved === true
          drag.current = null
          panned.current = moved
          view.endPan()
          if (!moved && !props.placing && (event.target as Element).closest('.tac-node') === null) props.onMark(null)
        }}
        onPointerCancel={() => {
          setStroke(null)
          drag.current = null
          view.endPan()
        }}
        onClick={(event) => {
          if (props.placing && !panned.current) props.onPlace(toMapPoint(event))
        }}
      >
        <defs>
          <clipPath id="tac-disc" clipPathUnits="objectBoundingBox"><circle cx="0.5" cy="0.5" r="0.5" /></clipPath>
        </defs>
        <g ref={layerRef} transform={`translate(${view.viewport.tx} ${view.viewport.ty}) scale(${view.viewport.scale})`}>
          <MapBase idPrefix="loss" geometry={map.geometry} />
          <BlueprintWalls geometry={map.geometry} />
          {spots.map(({ name, deaths: n, first, at }) => (
            <g key={name} className="loss-spot" transform={`translate(${at.x} ${at.y}) scale(${size})`}>
              <title>{`${name}: ${n} deaths${first > 0 ? `, ${first} of them first in the round` : ''}`}</title>
              <circle r={deathRadius(n)} />
              {first > 1 && <circle className="loss-spot__first" r={deathRadius(n) + 4} />}
            </g>
          ))}
          {/* Place names go over the circles, and the numbers over both. */}
          <MapLabels places={map.places} />
          {spots.map(({ name, deaths: n, at }) => (
            <g key={name} className="loss-spot" aria-hidden transform={`translate(${at.x} ${at.y}) scale(${size})`}>
              <text y="5.5" textAnchor="middle">{n}</text>
            </g>
          ))}
          {props.marks.filter(under).map(markView)}
          {props.marks.filter((mark) => !under(mark)).map(markView)}
          {stroke !== null && stroke.length > 1 && drawing !== null && (
            <LineShape line={{ ...drawing, points: simplify(stroke, 5) }} size={size} />
          )}
        </g>
      </svg>
      {props.children}
    </div>
  )
}
