/**
 * Shared blueprint map layers, drawn as vectors.
 *
 * The drawing is adapted from Icarus (Apache-2.0), see NOTICE. No image files.
 *
 * Used by every map in the app, so all screens read as the same map.
 */

import type { MapGeometry } from '../../data/maps/types.ts'
import { MAP_GEOMETRY } from '../../data/sampleData.ts'

/** Source drawing units -> map space. */
const placeOf = ({ offset, scale }: MapGeometry) => `translate(${offset.x} ${offset.y}) scale(${scale})`

/** The drawn lines. */
export function BlueprintWalls({ geometry = MAP_GEOMETRY }: {
  readonly geometry?: MapGeometry
}) {
  return (
    <g strokeLinecap="round" fill="none">
      <g transform={placeOf(geometry)} stroke="var(--bp-wall-top)">
        <path d={geometry.floor} strokeWidth="1.2" />
        <path d={geometry.lines} strokeWidth="0.9" />
        <path d={geometry.thinLines} strokeWidth="0.5" />
        {geometry.circles.map(([cx, cy, r]) => (
          <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} strokeWidth="0.9" />
        ))}
      </g>
    </g>
  )
}
