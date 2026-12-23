/**
 * TIMEOUT - unified tactical floorplan renderer.
 *
 * ORIGINAL ARTWORK. Drawn entirely from our own `src/data/floorplan.ts`
 * rectangles. No Riot map art, no traced geometry, no external images.
 *
 * HOW THE SINGLE SILHOUETTE IS DRAWN
 * The walkable area is a set of OVERLAPPING rectangles. Stroking each one
 * individually would draw seams through every doorway. Instead we paint the
 * set twice:
 *   pass 1 - each rect filled AND stroked in the edge colour,
 *   pass 2 - each rect filled in the floor colour, no stroke.
 * The second pass covers every interior stroke, so only the ~1.5 units of
 * stroke that sit OUTSIDE the union survive. The result is one continuous
 * perimeter with no internal seams, and no polygon-union maths.
 *
 * Shared by the Sandbox canvas and the Timeout map so both read as one map.
 */

import { COVER, WALKABLE, ZONES } from '../../data/floorplan.ts'
import { FLOOR_LABELS } from '../../data/floorplan.ts'
import type { FloorLabel } from '../../data/floorplan.ts'
import { MAP_SIZE } from '../../data/sampleData.ts'

/** Outer perimeter weight; half of it lands outside the silhouette. */
const EDGE_STROKE = 3

export function FloorplanDefs({ idPrefix }: { readonly idPrefix: string }) {
  return (
    <defs>
      {/* Diagonal hatch marks an ELEVATED zone - a pattern, not just a hue. */}
      <pattern
        id={`${idPrefix}-elev`}
        width="11"
        height="11"
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(45)"
      >
        <line x1="0" y1="0" x2="0" y2="11" stroke="var(--fp-elevated)" strokeWidth="2" opacity="0.4" />
      </pattern>

      <radialGradient id={`${idPrefix}-smoke`} cx="42%" cy="40%" r="62%">
        <stop offset="0%" stopColor="#eef2f8" stopOpacity="0.68" />
        <stop offset="62%" stopColor="#c3ccd8" stopOpacity="0.4" />
        <stop offset="100%" stopColor="#97a2b2" stopOpacity="0.14" />
      </radialGradient>

      <radialGradient id={`${idPrefix}-flash`} cx="50%" cy="50%" r="55%">
        <stop offset="0%" stopColor="#fde68a" stopOpacity="0.72" />
        <stop offset="100%" stopColor="#facc15" stopOpacity="0.08" />
      </radialGradient>

      {/* Operator cone: hot at the eye, fading down range. */}
      <radialGradient id={`${idPrefix}-cone`} cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#fb4d7d" stopOpacity="0.44" />
        <stop offset="100%" stopColor="#fb4d7d" stopOpacity="0.07" />
      </radialGradient>

      {/* Soft view cones for the nine non-Operator players. */}
      <radialGradient id={`${idPrefix}-atk-cone`} cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="var(--team-atk)" stopOpacity="0.3" />
        <stop offset="100%" stopColor="var(--team-atk)" stopOpacity="0.02" />
      </radialGradient>
      <radialGradient id={`${idPrefix}-def-cone`} cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="var(--team-def)" stopOpacity="0.3" />
        <stop offset="100%" stopColor="var(--team-def)" stopOpacity="0.02" />
      </radialGradient>
    </defs>
  )
}

/** Matte void behind everything. */
export function FloorplanVoid() {
  return <rect x="0" y="0" width={MAP_SIZE} height={MAP_SIZE} fill="var(--fp-void)" />
}

/**
 * The connected walkable silhouette: one continuous light perimeter around a
 * mid-gray floor. See the module header for why it is painted in two passes.
 */
export function FloorplanSurface() {
  return (
    <g>
      {/* Pass 1 - perimeter. Interior strokes are covered by pass 2. */}
      <g fill="var(--fp-edge)" stroke="var(--fp-edge)" strokeWidth={EDGE_STROKE} strokeLinejoin="round">
        {WALKABLE.map((r, i) => (
          <rect key={`edge-${i}`} x={r.x} y={r.y} width={r.w} height={r.h} />
        ))}
      </g>

      {/* Pass 2 - floor fill, no stroke. */}
      <g fill="var(--fp-floor)">
        {WALKABLE.map((r, i) => (
          <rect key={`fill-${i}`} x={r.x} y={r.y} width={r.w} height={r.h} />
        ))}
      </g>
    </g>
  )
}

/** Plant sites, spawns and elevated shelves, painted onto the floor. */
export function FloorplanZones({ idPrefix }: { readonly idPrefix: string }) {
  return (
    <g>
      {ZONES.map((zone) => {
        const { x, y, w, h } = zone.area
        if (zone.kind === 'elevated') {
          return (
            <g key={zone.id}>
              <rect x={x} y={y} width={w} height={h} fill={`url(#${idPrefix}-elev)`} />
              <rect
                x={x}
                y={y}
                width={w}
                height={h}
                fill="none"
                stroke="var(--fp-elevated)"
                strokeWidth="1.5"
                strokeDasharray="6 4"
                opacity="0.8"
              />
            </g>
          )
        }

        const plant = zone.kind === 'plant'
        return (
          <rect
            key={zone.id}
            x={x}
            y={y}
            width={w}
            height={h}
            rx={plant ? 4 : 3}
            fill={plant ? 'var(--fp-plant-fill)' : 'var(--fp-spawn-fill)'}
            stroke={plant ? 'var(--fp-plant)' : 'none'}
            strokeWidth={plant ? 1.5 : 0}
            strokeDasharray={plant ? '9 6' : undefined}
          />
        )
      })}
    </g>
  )
}

/** Cover crates: thin outlines, low-opacity fill. */
export function FloorplanCover() {
  return (
    <g fill="var(--fp-cover-fill)" stroke="var(--fp-cover)" strokeWidth="1">
      {COVER.map((block) => (
        <rect
          key={block.id}
          x={block.area.x}
          y={block.area.y}
          width={block.area.w}
          height={block.area.h}
          rx="2"
          strokeDasharray={block.height === 'low' ? '5 3' : undefined}
        />
      ))}
    </g>
  )
}

const LABEL_TONE: Readonly<Record<FloorLabel['tone'], string>> = {
  area: 'var(--fp-label)',
  elevated: 'var(--fp-elevated)',
  plant: 'var(--fp-plant)',
  spawn: 'var(--fp-label-dim)',
}

/**
 * Callout captions.
 *
 * Positions are authored in `floorplan.ts`, not derived from zone centres -
 * deriving them is what used to stack HEAVEN on A SITE. `floorplan.test.ts`
 * asserts no pair overlaps.
 */
export function FloorplanLabels({ size = 15 }: { readonly size?: number }) {
  return (
    <g style={{ pointerEvents: 'none' }}>
      {FLOOR_LABELS.map((label) => (
        <text
          key={label.id}
          x={label.at.x}
          y={label.at.y}
          textAnchor="middle"
          fontSize={label.size ?? size}
          fontWeight="700"
          letterSpacing="0.16em"
          fill={LABEL_TONE[label.tone]}
          stroke="var(--fp-void)"
          strokeWidth={(label.size ?? size) / 3.4}
          paintOrder="stroke"
          opacity="0.95"
        >
          {label.text}
        </text>
      ))}
    </g>
  )
}

export interface UtilityGraphicProps {
  readonly idPrefix: string
  readonly kind: 'smoke' | 'flash' | 'recon'
  readonly cx: number
  readonly cy: number
  readonly r: number
  readonly elevated: boolean
  readonly selected?: boolean
  readonly justPlaced?: boolean
}

/**
 * The drawn body of a placed utility.
 *
 * Smoke  - layered swirl fill, slowly rotating dashed rim, centre glyph.
 * Recon  - expanding sonar pulse rings (it reveals, it does not block).
 * Flash  - hot burst with radial spikes.
 *
 * An elevated piece always carries a dashed rim AND an "ELEV" tag, so the
 * plane is never communicated by colour alone.
 */
export function UtilityGraphic(props: UtilityGraphicProps) {
  const { idPrefix, kind, cx, cy, r, elevated, selected, justPlaced } = props
  const classes = [
    'util-g',
    `util-g--${kind}`,
    justPlaced === true ? 'util-g--placed' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <g className={classes}>
      {kind === 'smoke' && (
        <>
          <circle cx={cx} cy={cy} r={r} fill={`url(#${idPrefix}-smoke)`} />
          {/* Offset inner bodies read as volume rather than a flat disc. */}
          <circle cx={cx - r * 0.17} cy={cy - r * 0.13} r={r * 0.62} fill="#dde6f4" fillOpacity="0.16" />
          <circle cx={cx + r * 0.2} cy={cy + r * 0.16} r={r * 0.48} fill="#ffffff" fillOpacity="0.1" />
          <circle
            className="util-g__rim"
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            stroke="#dbe4f2"
            strokeWidth={selected === true ? 4 : 2.6}
            strokeDasharray="13 9"
            style={{ transformOrigin: `${cx}px ${cy}px` }}
          />
        </>
      )}

      {kind === 'recon' && (
        <>
          <circle cx={cx} cy={cy} r={r} fill="var(--map-recon)" fillOpacity="0.07" />
          {[0, 1, 2].map((i) => (
            <circle
              key={i}
              className="util-g__pulse"
              cx={cx}
              cy={cy}
              r={r}
              fill="none"
              stroke="var(--map-recon)"
              strokeWidth="3"
              style={{
                transformOrigin: `${cx}px ${cy}px`,
                animationDelay: `${i * 0.75}s`,
              }}
            />
          ))}
          <circle
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            stroke="var(--map-recon)"
            strokeWidth={selected === true ? 3.5 : 2}
            strokeDasharray="5 7"
          />
        </>
      )}

      {kind === 'flash' && (
        <>
          <circle cx={cx} cy={cy} r={r} fill={`url(#${idPrefix}-flash)`} />
          {[0, 45, 90, 135].map((angle) => (
            <line
              key={angle}
              x1={cx - Math.cos((angle * Math.PI) / 180) * r}
              y1={cy - Math.sin((angle * Math.PI) / 180) * r}
              x2={cx + Math.cos((angle * Math.PI) / 180) * r}
              y2={cy + Math.sin((angle * Math.PI) / 180) * r}
              stroke="var(--map-flash)"
              strokeWidth="2"
              opacity="0.4"
            />
          ))}
          <circle
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            stroke="var(--map-flash)"
            strokeWidth={selected === true ? 3.5 : 2.2}
            strokeDasharray="9 6"
          />
        </>
      )}

      {/* Centre pip so a tiny utility is still locatable. */}
      <circle cx={cx} cy={cy} r={4.5} fill="#f2f6fc" fillOpacity="0.8" />

      {elevated && (
        <text
          x={cx}
          y={cy - r - 11}
          textAnchor="middle"
          fontSize="19"
          fontWeight="800"
          letterSpacing="0.1em"
          fill="var(--bp-elevated)"
          stroke="var(--bp-bg)"
          strokeWidth="4"
          paintOrder="stroke"
        >
          ELEV
        </text>
      )}
    </g>
  )
}
