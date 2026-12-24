import { useMemo } from 'react'

import { MAP_SIZE } from '../../data/sampleData.ts'
import type { HeatCell, MapSpot } from '../../data/scout.ts'
import { cellRadius, gunName } from '../../data/scout.ts'
import type { MapTactics } from '../../data/tactics.ts'
import { abilityName, agentName, toMap } from '../../data/tactics.ts'
import type { Vec2 } from '../../types/tactics.ts'
import { hint } from '../common/hint.ts'
import { AbilityBadge } from '../tactics/AbilityIcon.tsx'
import { AgentDisc } from '../tactics/AgentPortrait.tsx'
import { heatImage, HEAT_STOPS } from './heat.ts'

/** Heatmap of where a team is, for under the walls. `floor` is the id of the floor's clip path. */
export function HeatLayer({ map, cells, floor }: {
  readonly map: MapTactics
  readonly cells: readonly HeatCell[]
  readonly floor: string
}) {
  const heat = useMemo(() => heatImage(cells, map.geometry), [cells, map])
  return heat === null ? null : (
    <image href={heat} width={MAP_SIZE} height={MAP_SIZE} preserveAspectRatio="none" clipPath={`url(#${floor})`} pointerEvents="none" />
  )
}

/** Tells the count of each square of the heatmap on hover. */
export function HeatCells({ map, cells, about }: {
  readonly map: MapTactics
  readonly cells: readonly HeatCell[]
  /** What was counted, as "Leviatán used skills". */
  readonly about: string
}) {
  const half = cellRadius(map.geometry) / 2
  return cells.map((c) => {
    const p = toMap(map.geometry, c.pos)
    return (
      <rect
        key={c.pos.join()} className="scout-cell" x={p.x - half} y={p.y - half} width={2 * half} height={2 * half}
        data-hint={hint('Heatmap', `${about} from this spot ${c.rounds} ${c.rounds === 1 ? 'time' : 'times'}.`, 'Darker blue = more often.')}
      />
    )
  })
}

/** The clearest spots, each with its rounds out of rounds. */
export function SpotPins({ spots, points, hovered, onHover, size, color = '#fff' }: {
  readonly spots: readonly MapSpot[]
  /** Where to draw each one, moved apart when they are close. */
  readonly points: readonly Vec2[]
  readonly hovered: string | null
  readonly onHover: (key: string | null) => void
  readonly size: number
  readonly color?: string
}) {
  return spots.map(({ spot, label, player }, i) => (
    <g
      key={spot.key} className="scout-spot" role="img" aria-label={label}
      data-hint={hint(
        `${spot.rounds}/${spot.of} at ${spot.place}`,
        `${player} (${agentName(spot.agent)}) ${spot.ability === null ? `held the ${gunName(spot.gun!)}` : `used ${abilityName(spot.ability)}`} from here in ${spot.rounds} of ${spot.of} rounds.`,
        spot.ability !== null && 'This is where the player stood, not where the skill landed.',
      )}
      opacity={hovered === null || hovered === spot.key ? 1 : 0.3}
      transform={`translate(${points[i]!.x} ${points[i]!.y}) scale(${size})`}
      onPointerEnter={() => onHover(spot.key)} onPointerLeave={() => onHover(null)}
    >
      <AgentDisc agent={spot.agent} x={0} y={0} r={17} ring={color} thick={hovered === spot.key} />
      {spot.ability !== null && <AbilityBadge ability={spot.ability} x={16} y={-11} color={color} />}
      <rect x="-27" y="15" width="54" height="18" rx="4" fill="#0b0f18" stroke={color} strokeWidth="1" />
      <text y="28" textAnchor="middle" fontSize="13" fontWeight="750" fill="#fff">{spot.rounds}/{spot.of}</text>
    </g>
  ))
}

export function HeatLegend() {
  return (
    <>
      <span>Few rounds</span>
      <i style={{ background: `linear-gradient(90deg, ${HEAT_STOPS.join()})` }} />
      <span>Many rounds</span>
    </>
  )
}
