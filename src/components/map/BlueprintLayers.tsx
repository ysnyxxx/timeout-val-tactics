/**
 * Shared blueprint map layers, drawn as vectors from `MAP_GEOMETRY`.
 *
 * The drawing is adapted from Icarus (Apache-2.0), see NOTICE. No image files.
 *
 * Used by BOTH the Sandbox canvas and the Timeout minimal map so the two
 * screens read as the same map.
 */

import type { MapGeometry } from '../../data/maps/types.ts'
import type { MapCallout, Vec2 } from '../../types/tactics.ts'
import { MAP_CALLOUTS, MAP_GEOMETRY, MAP_SIZE, MAP_WALLS } from '../../data/sampleData.ts'

/** Source drawing units -> map space. */
const placeOf = ({ offset, scale }: MapGeometry) => `translate(${offset.x} ${offset.y}) scale(${scale})`

/**
 * Gradients, patterns and markers shared by every blueprint surface.
 *
 * `idPrefix` keeps two blueprints on the same page from colliding - SVG ids
 * are document-global, so the Sandbox and the Timeout map must not share them.
 */
export function BlueprintDefs({ idPrefix }: { readonly idPrefix: string }) {
  return (
    <defs>
      <radialGradient id={`${idPrefix}-bg`} cx="50%" cy="42%" r="78%">
        <stop offset="0%" stopColor="var(--bp-bg-2)" />
        <stop offset="100%" stopColor="var(--bp-bg)" />
      </radialGradient>

      {/* Fine tactical grid, with a heavier line every 5th cell. */}
      <pattern id={`${idPrefix}-grid`} width="40" height="40" patternUnits="userSpaceOnUse">
        <path d="M 40 0 L 0 0 0 40" fill="none" stroke="var(--bp-grid)" strokeWidth="1" />
      </pattern>
      <pattern id={`${idPrefix}-grid-major`} width="200" height="200" patternUnits="userSpaceOnUse">
        <path d="M 200 0 L 0 0 0 200" fill="none" stroke="var(--bp-grid-major)" strokeWidth="1.5" />
      </pattern>

      {/* Smoke body: dense core fading to a soft edge. */}
      <radialGradient id={`${idPrefix}-smoke`} cx="42%" cy="40%" r="62%">
        <stop offset="0%" stopColor="#e8eef8" stopOpacity="0.62" />
        <stop offset="60%" stopColor="#b9c7dd" stopOpacity="0.38" />
        <stop offset="100%" stopColor="#8fa2c0" stopOpacity="0.14" />
      </radialGradient>

      <radialGradient id={`${idPrefix}-flash`} cx="50%" cy="50%" r="55%">
        <stop offset="0%" stopColor="#fde68a" stopOpacity="0.72" />
        <stop offset="100%" stopColor="#facc15" stopOpacity="0.08" />
      </radialGradient>

      {/* Operator cone: hot at the eye, fading down range. */}
      <radialGradient id={`${idPrefix}-cone`} cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#fb4d7d" stopOpacity="0.46" />
        <stop offset="100%" stopColor="#fb4d7d" stopOpacity="0.1" />
      </radialGradient>

      {/* Soft view cones for the nine players without the OP. */}
      {(['atk', 'def'] as const).map((team) => (
        <radialGradient key={team} id={`${idPrefix}-${team}-cone`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={`var(--team-${team})`} stopOpacity="0.4" />
          <stop offset="100%" stopColor={`var(--team-${team})`} stopOpacity="0.04" />
        </radialGradient>
      ))}

      <filter id={`${idPrefix}-glow`} x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="6" result="blur" />
        <feMerge>
          <feMergeNode in="blur" />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
    </defs>
  )
}

/** Deep slate base plus the tactical grid. */
export function BlueprintBackground({ idPrefix }: { readonly idPrefix: string }) {
  return (
    <g>
      <rect x="0" y="0" width={MAP_SIZE} height={MAP_SIZE} fill={`url(#${idPrefix}-bg)`} />
      <rect x="0" y="0" width={MAP_SIZE} height={MAP_SIZE} fill={`url(#${idPrefix}-grid)`} />
      <rect x="0" y="0" width={MAP_SIZE} height={MAP_SIZE} fill={`url(#${idPrefix}-grid-major)`} />
    </g>
  )
}

/** One colour per site on every map, so A, B and C always look the same. */
const SITE_COLORS = { a: '#e8761e', b: '#1f8fa8', c: '#8b4fd0' } as const

/** Site colours, fading out from each named place and clipped to the floor. */
export function SiteTints({ idPrefix, opacity = 1, geometry = MAP_GEOMETRY, places = MAP_CALLOUTS }: {
  readonly idPrefix: string
  /** Fainter where markers and sightlines have to stand out. */
  readonly opacity?: number
  readonly geometry?: MapGeometry
  readonly places?: readonly { readonly id: string; readonly position: Vec2; readonly site: string }[]
}) {
  return (
    <g>
      <defs>
        <clipPath id={`${idPrefix}-floor`}>
          <path d={geometry.floor} transform={placeOf(geometry)} clipRule="evenodd" />
        </clipPath>
        {Object.entries(SITE_COLORS).map(([site, color]) => (
          <radialGradient key={site} id={`${idPrefix}-tint-${site}`}>
            <stop offset="0%" stopColor={color} stopOpacity="0.62" />
            <stop offset="55%" stopColor={color} stopOpacity="0.34" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </radialGradient>
        ))}
      </defs>
      <g clipPath={`url(#${idPrefix}-floor)`} opacity={opacity}>
        {places.map((p) =>
          p.site in SITE_COLORS ? (
            <circle
              key={p.id} cx={p.position.x} cy={p.position.y} r="115" fill={`url(#${idPrefix}-tint-${p.site})`}
            />
          ) : null,
        )}
      </g>
    </g>
  )
}

/** Playable floor and plant sites. */
export function BlueprintRegions({ geometry = MAP_GEOMETRY }: { readonly geometry?: MapGeometry }) {
  return (
    <g transform={placeOf(geometry)}>
      <path d={geometry.floor} transform="translate(0 4)" fill="var(--bp-edge)" fillRule="evenodd" />
      <path d={geometry.floor} fill="var(--bp-floor)" fillRule="evenodd" />
      {geometry.sites.map((d) => (
        <path key={d} d={d} fill="var(--bp-plant)" fillOpacity="0.16" fillRule="evenodd" />
      ))}
    </g>
  )
}

/** The drawn lines. `emphasize` marks the ones that block sight. */
export function BlueprintWalls({ emphasize, geometry = MAP_GEOMETRY }: {
  /** Mark the lines that block sight. Ascent only. */
  readonly emphasize?: boolean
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
      {emphasize === true &&
        MAP_WALLS.map((wall) => {
          const low = !wall.blocks.includes('elevated')
          return (
            <line
              key={wall.id}
              x1={wall.a.x}
              y1={wall.a.y}
              x2={wall.b.x}
              y2={wall.b.y}
              stroke={low ? 'var(--sev-urgent)' : 'var(--fg-0)'}
              strokeWidth="2.6"
              strokeDasharray={low ? '6 5' : undefined}
            />
          )
        })}
    </g>
  )
}

/** Callout names. `paintOrder: stroke` keeps them readable over anything. */
export function BlueprintCallouts({ fontSize = 14, callouts = MAP_CALLOUTS }: {
  readonly fontSize?: number
  readonly callouts?: readonly Pick<MapCallout, 'id' | 'name' | 'position' | 'plane'>[]
}) {
  return (
    <g style={{ pointerEvents: 'none' }}>
      {callouts.map((place) => {
        const elevated = place.plane === 'elevated'
        const plant = /^[ABC] Site$/.test(place.name)
        return (
          <text
            key={place.id}
            x={place.position.x}
            y={place.position.y + fontSize / 3}
            textAnchor="middle"
            fontSize={plant ? fontSize * 1.3 : fontSize}
            fontWeight={plant ? 800 : 650}
            letterSpacing="0.06em"
            fill={elevated ? 'var(--bp-elevated)' : plant ? 'var(--bp-plant)' : 'var(--bp-label)'}
            stroke="var(--bp-bg)"
            strokeWidth={fontSize / 3}
            paintOrder="stroke"
          >
            {place.name.toUpperCase()}
            {elevated ? ' \u2191' : ''}
          </text>
        )
      })}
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
 * An elevated piece always carries a dashed rim AND a "HIGH" tag, so the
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
          HIGH
        </text>
      )}
    </g>
  )
}
