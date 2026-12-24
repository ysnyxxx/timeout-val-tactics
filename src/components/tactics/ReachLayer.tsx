import { useMemo } from 'react'

import { ABILITY_REACH, isSky, withChoice } from '../../data/abilityReach.ts'
import { MAP_SIZE } from '../../data/sampleData.ts'
import type { Use } from '../../engine/cast.ts'
import { cast } from '../../engine/cast.ts'
import type { SkyPlace } from '../../engine/sky.ts'
import type { ReachMap } from '../../engine/reach.ts'
import { viewFrom, walkCached } from '../../engine/reach.ts'
import type { Vec2 } from '../../types/tactics.ts'

const path = (points: readonly Vec2[], close: boolean) =>
  `M${points.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L')}${close ? 'Z' : ''}`

interface ReachAreaProps {
  readonly map: ReachMap
  readonly ability: string
  readonly from: Vec2
  /** The picked way to use it. */
  readonly choice?: number
}

/** Shades where the ability can go. Sits under the markers. */
export function ReachArea({ map, ability, from, choice = 0 }: ReachAreaProps) {
  const spec = withChoice(ABILITY_REACH[ability]!, choice)
  const sky = isSky(spec, choice)
  const m = map.metre
  const { x, y } = from
  const shape = useMemo(() => {
    const at = { x, y }
    if (sky) return null
    if (['sight', 'wall', 'throw', 'steer'].includes(spec.mode)) return path(viewFrom(map, at, spec.range), true)
    if (spec.mode === 'walk') {
      const { cells, cell } = walkCached(map, at, spec.range)
      const h = cell / 2 + 0.1
      return [...cells.values()].map((p) => `M${p.x - h} ${p.y - h}h${2 * h}v${2 * h}h${-2 * h}z`).join('')
    }
    return null
  }, [map, spec, sky, x, y])

  return (
    <g className="tac-reach">
      <g clipPath="url(#tac-floor)">
        {shape !== null && <path d={shape} stroke={spec.mode === 'walk' ? 'none' : undefined} />}
        {spec.mode === 'map' && spec.range === Infinity && <rect width={MAP_SIZE} height={MAP_SIZE} />}
        {spec.mode === 'map' && spec.range !== Infinity && <circle cx={x} cy={y} r={spec.range * m} />}
      </g>
      {(sky || spec.free || spec.mode === 'map' || spec.shortest !== undefined) && spec.range !== Infinity && (
        <circle className="tac-reach__edge" cx={x} cy={y} r={spec.range * m} />
      )}
    </g>
  )
}

interface CastLayerProps {
  readonly map: ReachMap
  readonly ability: string
  readonly use: Use
  readonly size: number
  readonly places: readonly SkyPlace[]
}

const SKY_MARKS = { open: '#5fe08c', roof: '#ff6b6b', unsure: '#ffa24a' } as const

/** Marks each place as open sky, roof, or not sure. */
export function SkyLayer({ places, size }: { readonly places: readonly SkyPlace[]; readonly size: number }) {
  return (
    <g pointerEvents="none">
      {places.map((p) => (
        <g key={p.name} transform={`translate(${p.at.x} ${p.at.y}) scale(${size})`}>
          <circle r="10" fill={SKY_MARKS[p.roof]} stroke="#0b0f18" strokeWidth="2" />
          {p.roof === 'unsure' ? (
            <text y="5" textAnchor="middle" fontSize="14" fontWeight="800" fill="#0b0f18">?</text>
          ) : (
            <path d={p.roof === 'open' ? 'M-4.5 0-1 3.5 5-3.5' : 'M-4-4 4 4M4-4-4 4'} fill="none" stroke="#0b0f18" strokeWidth="2.6" />
          )}
        </g>
      ))}
    </g>
  )
}

/** The way a skill flies, where it goes off, and what it covers. */
export function CastLayer({ map, ability, use, size, places }: CastLayerProps) {
  const { from, to, choice, bend } = use
  const shown = useMemo(
    () => cast(map, ability, ABILITY_REACH[ability]!, { from, to, choice, bend }, places),
    [map, ability, places, from, to, choice, bend],
  )
  const line = path(shown.line, false)
  const last = shown.line.at(-1)!
  return (
    <g className="tac-cast">
      <g clipPath="url(#tac-floor)">
        {shown.zones.map((zone, i) => (
          <path key={i} className={`tac-cast__${zone.look}`} d={zone.pieces.map((piece) => path(piece, zone.look !== 'wall')).join('')} />
        ))}
      </g>
      <path d={line} stroke="#0b0f18" strokeWidth={6 * size} />
      <path d={line} stroke="#fff3b0" strokeWidth={2.6 * size} strokeDasharray={`${7 * size} ${5 * size}`} />
      {shown.bounces.map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r={4 * size} fill="#fff3b0" stroke="#0b0f18" strokeWidth={size} />
      ))}
      <g transform={`translate(${last.x} ${last.y}) scale(${size})`}>
        {shown.end === null ? (
          <path d="M-8-8 8 8M8-8-8 8" stroke="#fb4d7d" strokeWidth="5" />
        ) : shown.flash ? (
          <path className="tac-cast__pop" d="m0-14 3.5 8 8.5-3.5L8.5-1 14 3.5 6 4l2 9-6.5-5.5L-3 14l-1-8.5L-13 7l5.5-6L-14-5l8.5-.5z" />
        ) : (
          shown.line.length > 1 && <circle r="5" fill="#fff3b0" stroke="#0b0f18" strokeWidth="1.5" />
        )}
      </g>
    </g>
  )
}
