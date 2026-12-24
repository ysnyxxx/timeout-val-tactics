import type { MapGeometry } from '../../data/maps/types.ts'
import { MAP_SIZE } from '../../data/sampleData.ts'

/** A small picture of a map: its floor and plant areas. The name beside it says which one. */
export function MapThumb({ drawing, size }: { readonly drawing: MapGeometry | undefined; readonly size: number }) {
  return (
    <svg className="map-thumb" viewBox={`0 0 ${MAP_SIZE} ${MAP_SIZE}`} width={size} height={size} aria-hidden>
      {drawing !== undefined && (
        <g transform={`translate(${drawing.offset.x} ${drawing.offset.y}) scale(${drawing.scale})`} fillRule="evenodd">
          <path d={drawing.floor} fill="var(--bp-floor)" />
          {drawing.sites.map((d) => <path key={d} d={d} fill="var(--bp-plant)" />)}
        </g>
      )}
    </svg>
  )
}
