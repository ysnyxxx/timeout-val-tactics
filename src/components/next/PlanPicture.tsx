import type { CounterPlan } from '../../data/counter.ts'
import type { MapTactics } from '../../data/tactics.ts'
import { BlueprintWalls } from '../map/BlueprintLayers.tsx'
import { MapBase } from '../map/MapBase.tsx'
import { planBox } from './planBox.ts'
import { PlanMarks } from './PlanMarks.tsx'

/** One plan as a still picture, close up. */
export function PlanPicture({ plan, map, id, zoom }: {
  readonly plan: CounterPlan
  readonly map: MapTactics
  /** Different for every picture on the page. */
  readonly id: string
  /** Size of the marks. */
  readonly zoom: number
}) {
  const box = planBox(plan, map)
  return (
    <svg className="plan-picture" viewBox={`${box.x} ${box.y} ${box.size} ${box.size}`} role="img" aria-label={plan.habit}>
      <defs>
        <clipPath id="tac-disc" clipPathUnits="objectBoundingBox"><circle cx="0.5" cy="0.5" r="0.5" /></clipPath>
      </defs>
      <MapBase idPrefix={id} geometry={map.geometry} />
      <BlueprintWalls geometry={map.geometry} />
      <PlanMarks plan={plan} map={map} k={(zoom * box.size) / 1000} box={box} />
    </svg>
  )
}
