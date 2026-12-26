import { useMemo } from 'react'
import type { SVGProps } from 'react'

import { MAP_SIZE } from '../../data/sampleData.ts'
import type { HeatCell, MapSpot } from '../../data/scout.ts'
import { cellRadius, gunName } from '../../data/scout.ts'
import type { MapTactics } from '../../data/tactics.ts'
import { abilityName, agentName, toMap } from '../../data/tactics.ts'
import type { Vec2 } from '../../types/tactics.ts'
import { hint } from '../common/hint.ts'
import { AbilityBadge } from '../tactics/AbilityIcon.tsx'
import { AgentDisc } from '../tactics/AgentPortrait.tsx'
import type { HeatColor } from './heat.ts'
import { heatImage, HEAT_STOPS } from './heat.ts'

/** Heatmap of where a team is, for under the walls. `floor` is the id of the floor's clip path. */
export function HeatLayer({ map, cells, color, floor }: {
  readonly map: MapTactics
  readonly cells: readonly HeatCell[]
  readonly color: HeatColor
  readonly floor: string
}) {
  const heat = useMemo(() => heatImage(cells, map.geometry, color), [cells, map, color])
  return heat === null ? null : (
    <image href={heat} width={MAP_SIZE} height={MAP_SIZE} preserveAspectRatio="none" clipPath={`url(#${floor})`} pointerEvents="none" />
  )
}

/** Tells the count of each square of the heatmap on hover. */
export function HeatCells({ map, cells, about }: {
  readonly map: MapTactics
  readonly cells: readonly HeatCell[]
  /** What was counted, as "Enemies used skills". */
  readonly about: string
}) {
  const half = cellRadius(map.geometry) / 2
  return cells.map((c) => {
    const p = toMap(map.geometry, c.pos)
    return (
      <rect
        key={c.pos.join()} className="scout-cell" x={p.x - half} y={p.y - half} width={2 * half} height={2 * half}
        data-hint={hint('Heatmap', `${about} here ${c.rounds} ${c.rounds === 1 ? 'time' : 'times'}.`, 'Darker = more often.')}
      />
    )
  })
}

/** The spot is pointed at, or a line that starts there. */
const isOn = (key: string, hovered: string | null) => hovered === key || hovered?.startsWith(`${key}|`) === true

/** The clearest spots, each with its rounds out of rounds. */
export function SpotPins({ spots, points, usual, hovered, onHover, size, color = '#fff', pinProps, lined }: {
  readonly spots: readonly MapSpot[]
  /** Where to draw each one, moved apart when they are close. */
  readonly points: readonly Vec2[]
  /** Lines for the hint about where this agent usually is. */
  readonly usual: (agent: string) => string
  readonly hovered: string | null
  readonly onHover: (key: string | null) => void
  readonly size: number
  readonly color?: string
  /** Says whether a pin can be clicked, and what that does. */
  readonly pinProps: SVGProps<SVGGElement>
  /** Keys of the spots that have a line on the map. The line shows the agent already. */
  readonly lined: ReadonlySet<string>
}) {
  // A spot pointed at stays, faded, so the pointer doesn't lose it.
  return spots.map(({ spot, label, player }, i) => lined.has(spot.key) && hovered !== spot.key ? null : (
    <g
      key={spot.key} className="scout-spot" aria-label={label} {...pinProps}
      data-hint={hint(
        `${spot.rounds}/${spot.of} at ${spot.place}`,
        `${player} (${agentName(spot.agent)}) ${spot.ability === null ? `held the ${gunName(spot.gun!)}` : `used ${abilityName(spot.ability)}`} from here in ${spot.rounds} of ${spot.of} rounds.`,
        usual(spot.agent),
      )}
      opacity={lined.has(spot.key) ? 0.15 : hovered === null || isOn(spot.key, hovered) ? 1 : 0.3}
      transform={`translate(${points[i]!.x} ${points[i]!.y}) scale(${size})`}
      data-hint-aside=""
      onPointerEnter={() => onHover(spot.key)} onPointerLeave={() => onHover(null)}
    >
      <AgentDisc agent={spot.agent} x={0} y={0} r={17} ring={color} thick={isOn(spot.key, hovered)} />
      {spot.ability !== null && <AbilityBadge ability={spot.ability} x={16} y={-11} color={color} />}
      <rect x="-27" y="15" width="54" height="18" rx="4" fill="#0b0f18" stroke={color} strokeWidth="1" />
      <text y="28" textAnchor="middle" fontSize="13" fontWeight="750" fill="#fff">{spot.rounds}/{spot.of}</text>
    </g>
  ))
}

export function HeatLegend({ color }: { readonly color: HeatColor }) {
  return (
    <>
      <span>Few</span>
      <i style={{ background: `linear-gradient(90deg, ${HEAT_STOPS[color].join()})` }} />
      <span>Many</span>
    </>
  )
}
