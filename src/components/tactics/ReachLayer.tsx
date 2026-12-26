import { useMemo } from 'react'

import { ABILITY_REACH, isSky, metres, withChoice } from '../../data/abilityReach.ts'
import { MAP_SIZE } from '../../data/sampleData.ts'
import { abilityFamily } from '../../data/tactics.ts'
import type { Use } from '../../engine/cast.ts'
import { cast } from '../../engine/cast.ts'
import type { SkyPlace } from '../../engine/sky.ts'
import type { ReachMap } from '../../engine/reach.ts'
import { distance, step, viewFrom, walkCached } from '../../engine/reach.ts'
import type { Vec2 } from '../../types/tactics.ts'

const path = (points: readonly Vec2[], close: boolean) =>
  `M${points.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L')}${close ? 'Z' : ''}`

/** The point to write the range at: the furthest one that is still well inside the map. */
function labelPoint(points: readonly Vec2[], from: Vec2): Vec2 | null {
  const inside = points.filter((p) => p.x > 70 && p.x < MAP_SIZE - 70 && p.y > 30 && p.y < MAP_SIZE - 30)
  const middle = { x: MAP_SIZE / 2, y: MAP_SIZE / 2 }
  // Every point of a ring is as far, so the one closest to the middle of the map wins there.
  const worth = (p: Vec2) => distance(p, from) - distance(p, middle) / 10
  return inside.reduce<Vec2 | null>((best, p) => (best === null || worth(p) > worth(best) ? p : best), null)
}

interface ReachAreaProps {
  readonly map: ReachMap
  readonly ability: string
  readonly from: Vec2
  /** The picked way to use it. */
  readonly choice?: number
  readonly size: number
}

/** A quiet outline of how far the ability can go, so it isn't taken for what the ability covers. */
export function ReachArea({ map, ability, from, choice = 0, size }: ReachAreaProps) {
  const spec = withChoice(ABILITY_REACH[ability]!, choice)
  const sky = isSky(spec, choice)
  const m = map.metre
  const { x, y } = from
  const ringed = (sky || spec.free || spec.mode === 'map' || spec.shortest !== undefined) && spec.range !== Infinity
  const { shape, label } = useMemo(() => {
    const at = { x, y }
    const ring = ringed ? Array.from({ length: 72 }, (_, i) => step(at, (i * Math.PI) / 36, spec.range * map.metre)) : []
    const none = { shape: null, label: labelPoint(ring, at) }
    if (sky) return none
    if (['sight', 'wall', 'throw', 'steer'].includes(spec.mode)) {
      const view = viewFrom(map, at, spec.range)
      return { shape: path(view, true), label: labelPoint(view, at) }
    }
    if (spec.mode === 'walk') {
      const { cells, cell } = walkCached(map, at, spec.range)
      const h = cell / 2 + 0.1
      const all = [...cells.values()]
      return {
        shape: all.map((p) => `M${p.x - h} ${p.y - h}h${2 * h}v${2 * h}h${-2 * h}z`).join(''),
        label: labelPoint(all, at),
      }
    }
    return none
  }, [map, spec, sky, ringed, x, y])

  return (
    <g className="tac-reach">
      <g clipPath="url(#tac-floor)">
        {shape !== null && <path d={shape} stroke={spec.mode === 'walk' ? 'none' : undefined} />}
      </g>
      {ringed && <circle className="tac-reach__edge" cx={x} cy={y} r={spec.range * m} />}
      {label !== null && <MapNote at={label} size={size} text={`Range ${metres(spec.range, spec.known)}`} />}
    </g>
  )
}

/** A short text with a dark edge, readable on any part of the map. */
function MapNote({ at, size, text, dy = 4 }: { readonly at: Vec2; readonly size: number; readonly text: string; readonly dy?: number }) {
  return (
    <text className="tac-map-note" transform={`translate(${at.x} ${at.y}) scale(${size})`} y={dy} textAnchor="middle">{text}</text>
  )
}

interface CastLayerProps {
  readonly map: ReachMap
  readonly ability: string
  readonly use: Use
  readonly size: number
  readonly places: readonly SkyPlace[]
  /** Only shows how big it is: the match data doesn't say where it lands. */
  readonly sample?: boolean
  /** Color of the flight line. */
  readonly line?: string
}

const SKY_MARKS = { open: '#38bdf8', roof: '#fb4d7d', unsure: '#facc15' } as const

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
export function CastLayer({ map, ability, use, size, places, sample = false, line: lineColor = '#fff3b0' }: CastLayerProps) {
  const { from, to, choice, bend } = use
  const shown = useMemo(
    () => cast(map, ability, ABILITY_REACH[ability]!, { from, to, choice, bend }, places),
    [map, ability, places, from, to, choice, bend],
  )
  const line = path(shown.line, false)
  const last = shown.line.at(-1)!
  const smoke = abilityFamily(ability) === 'smoke' ? ' tac-cast__smoke' : ''
  return (
    <g className="tac-cast">
      {/* A smoke is drawn whole, since a cut one would look smaller than it is. */}
      <g clipPath={sample || smoke !== '' ? undefined : 'url(#tac-floor)'}>
        {shown.zones.map((zone, i) => (
          <path key={i} className={`tac-cast__${zone.look}${zone.look === 'area' ? smoke : ''}`} d={zone.pieces.map((piece) => path(piece, zone.look !== 'wall')).join('')} />
        ))}
      </g>
      {sample ? (
        <MapNote at={last} size={size} text="Real size" />
      ) : (
        <>
          <path d={line} stroke="#0b0f18" strokeWidth={6 * size} />
          <path d={line} stroke={lineColor} strokeWidth={2.6 * size} strokeDasharray={`${7 * size} ${5 * size}`} />
          {shown.bounces.map((p, i) => (
            <circle key={i} cx={p.x} cy={p.y} r={4 * size} fill={lineColor} stroke="#0b0f18" strokeWidth={size} />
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
        </>
      )}
    </g>
  )
}
