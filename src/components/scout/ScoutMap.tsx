import { useEffect, useMemo, useRef } from 'react'
import { Minus, Plus, RotateCcw } from 'lucide-react'

import { MAP_SIZE } from '../../data/sampleData.ts'
import type { HeatCell, MapSpot } from '../../data/scout.ts'
import type { MapTactics } from '../../data/tactics.ts'
import { spreadPoints } from '../../data/tactics.ts'
import { useViewport } from '../../hooks/useViewport.ts'
import { BlueprintWalls } from '../map/BlueprintLayers.tsx'
import { MapBase, MapLabels } from '../map/MapBase.tsx'
import { HeatCells, HeatLayer, HeatLegend, SpotPins } from './ScoutLayers.tsx'

interface ScoutMapProps {
  readonly map: MapTactics
  readonly cells: readonly HeatCell[]
  readonly spots: readonly MapSpot[]
  readonly hovered: string | null
  readonly onHover: (key: string | null) => void
  /** What the map shows, in words. */
  readonly title: string
}

/** Heatmap of where the team is, with the clearest spots as rounds out of rounds. */
export function ScoutMap({ map, cells, spots, hovered, onHover, title }: ScoutMapProps) {
  const view = useViewport(MAP_SIZE)
  const svgRef = useRef<SVGSVGElement | null>(null)
  const size = view.viewport.scale ** -0.6
  const points = useMemo(() => spreadPoints(spots.map((s) => s.at), 62 * size, 60 * size), [spots, size])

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

  const toUnits = (event: { clientX: number; clientY: number }) => {
    const box = svgRef.current!.getBoundingClientRect()
    const k = MAP_SIZE / Math.min(box.width, box.height)
    return [event.clientX * k, event.clientY * k] as const
  }

  return (
    <div className="canvas-wrap">
      <svg
        ref={svgRef} className="canvas-svg tac-svg" viewBox={`0 0 ${MAP_SIZE} ${MAP_SIZE}`} aria-label={title}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId)
          view.beginPan(...toUnits(event))
        }}
        onPointerMove={(event) => view.movePan(...toUnits(event))}
        onPointerUp={view.endPan}
        onPointerCancel={view.endPan}
      >
        <defs>
          <clipPath id="tac-disc" clipPathUnits="objectBoundingBox"><circle cx="0.5" cy="0.5" r="0.5" /></clipPath>
        </defs>
        <g transform={`translate(${view.viewport.tx} ${view.viewport.ty}) scale(${view.viewport.scale})`}>
          <MapBase idPrefix="scout" geometry={map.geometry} />
          <HeatLayer map={map} cells={cells} floor="scout-floor" />
          <BlueprintWalls geometry={map.geometry} />
          <MapLabels places={map.places} />
          <HeatCells map={map} cells={cells} />
          <SpotPins spots={spots} points={points} hovered={hovered} onHover={onHover} size={size} />
        </g>
      </svg>
      <p className="scout-title">{title}</p>
      <div className="canvas-toolbar">
        <button onClick={view.zoomIn} aria-label="Zoom in" title="Zoom in"><Plus size={14} /></button>
        <button onClick={view.zoomOut} aria-label="Zoom out" title="Zoom out"><Minus size={14} /></button>
        <button onClick={view.reset} aria-label="Reset zoom" title="Reset zoom"><RotateCcw size={14} /></button>
      </div>
      <div className="scout-legend">
        <HeatLegend />
        <span className="tac-dim">61/72 = there in 61 of 72 rounds</span>
      </div>
    </div>
  )
}
