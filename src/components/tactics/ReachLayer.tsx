import { useMemo } from 'react'

import { ABILITY_REACH } from '../../data/abilityReach.ts'
import { MAP_SIZE } from '../../data/sampleData.ts'
import type { ReachMap } from '../../engine/reach.ts'
import { flashPath, viewFrom, walkFrom } from '../../engine/reach.ts'
import type { Vec2 } from '../../types/tactics.ts'

const FLASH_SEEN_M = 25

const path = (points: readonly Vec2[], close: boolean) =>
  `M${points.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L')}${close ? 'Z' : ''}`

interface ReachLayerProps {
  readonly map: ReachMap
  readonly ability: string
  readonly from: Vec2
  /** Direction of the throw in radians, or null when it isn't known. */
  readonly angle: number | null
}

/** Shades where the ability can go. Sits under the markers. */
export function ReachArea({ map, ability, from, angle }: ReachLayerProps) {
  const spec = ABILITY_REACH[ability]!
  const m = map.metre
  const { x, y } = from
  const shape = useMemo(() => {
    const at = { x, y }
    if (spec.mode === 'sight') return path(viewFrom(map, at, spec.range), true)
    if (spec.mode === 'walk') {
      const { cells, cell } = walkFrom(map, at, spec.range)
      const h = cell / 2 + 0.1
      return [...cells.values()].map((p) => `M${p.x - h} ${p.y - h}h${2 * h}v${2 * h}h${-2 * h}z`).join('')
    }
    return null
  }, [map, spec, x, y])

  return (
    <g className="tac-reach">
      <g clipPath="url(#tac-floor)">
        {shape !== null && <path d={shape} stroke={spec.mode === 'walk' ? 'none' : undefined} />}
        {spec.mode === 'map' && spec.range === Infinity && <rect width={MAP_SIZE} height={MAP_SIZE} />}
        {spec.mode === 'map' && spec.range !== Infinity && <circle cx={x} cy={y} r={spec.range * m} />}
        {spec.mode === 'self' && <circle cx={x} cy={y} r={spec.size * m} />}
      </g>
      {spec.mode === 'beam' && angle !== null && (
        <rect
          x={x} y={y - Math.max(spec.size, 0.6) * m} width={spec.range * m} height={2 * Math.max(spec.size, 0.6) * m}
          transform={`rotate(${(angle * 180) / Math.PI} ${x} ${y})`}
        />
      )}
      {spec.mode === 'map' && spec.range !== Infinity && (
        <circle className="tac-reach__edge" cx={x} cy={y} r={spec.range * m} />
      )}
    </g>
  )
}

/** The way a flash flies, where it pops, and what it can blind. */
export function FlashLayer({ map, ability, from, angle, size }: ReachLayerProps & { readonly size: number }) {
  const spec = ABILITY_REACH[ability]!
  const flight = useMemo(
    () => (angle === null ? null : flashPath(map, ability, spec, from, angle)),
    [map, ability, spec, from, angle],
  )
  const seen = useMemo(
    () => (flight?.pop ? path(viewFrom(map, flight.pop, FLASH_SEEN_M), true) : null),
    [map, flight],
  )
  if (flight === null) return null
  const line = path(flight.points, false)
  const end = flight.points.at(-1)!
  return (
    <g className="tac-flash">
      {seen !== null && <path className="tac-flash__seen" d={seen} />}
      <path d={line} stroke="#0b0f18" strokeWidth={6 * size} />
      <path d={line} stroke="#fff3b0" strokeWidth={2.6 * size} strokeDasharray={`${7 * size} ${5 * size}`} />
      {flight.points.slice(1, -1).map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r={4 * size} fill="#fff3b0" stroke="#0b0f18" strokeWidth={size} />
      ))}
      <g transform={`translate(${end.x} ${end.y}) scale(${size})`}>
        {flight.pop !== null ? (
          <path className="tac-flash__pop" d="m0-14 3.5 8 8.5-3.5L8.5-1 14 3.5 6 4l2 9-6.5-5.5L-3 14l-1-8.5L-13 7l5.5-6L-14-5l8.5-.5z" />
        ) : (
          <path d="M-8-8 8 8M8-8-8 8" stroke="#fb4d7d" strokeWidth="5" />
        )}
      </g>
    </g>
  )
}
