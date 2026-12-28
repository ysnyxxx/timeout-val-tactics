import { useRef } from 'react'

import type { MapTactics } from '../../data/tactics.ts'
import type { Vec2 } from '../../types/tactics.ts'
import { PlanMarks } from './PlanMarks.tsx'
import { useGrow } from './useGrow.ts'
import type { NextStep } from './useNextStep.ts'

/** The opened plan on the tactics map. The smoke can be dragged. */
export function PlanLayer({ next: { plan, change, run }, map, size, compare }: {
  readonly next: NextStep
  readonly map: MapTactics
  readonly size: number
  readonly compare: boolean
}) {
  const grown = useGrow(`${plan?.id} ${run}`)
  const dragging = useRef(false)
  if (plan === null) return null
  const pointOf = (event: React.PointerEvent<SVGGElement>): Vec2 => {
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(event.currentTarget.getScreenCTM()!.inverse())
    return { x: p.x, y: p.y }
  }
  const stop = () => {
    dragging.current = false
  }
  return (
    <PlanMarks
      plan={plan} map={map} k={size} grown={grown} compare={compare}
      smokeHandle={(smoke) => (
        <g
          className="plan-grab tac-node" data-hint={'Smoke\nDrag it to try another spot.'}
          onPointerDown={(event) => {
            // The map would move along.
            event.stopPropagation()
            event.currentTarget.setPointerCapture(event.pointerId)
            dragging.current = true
          }}
          onPointerMove={(event) => dragging.current && change(plan.id, { center: pointOf(event) })}
          onPointerUp={(event) => {
            event.stopPropagation()
            stop()
          }}
          onPointerCancel={stop}
        >
          {smoke}
        </g>
      )}
    />
  )
}
