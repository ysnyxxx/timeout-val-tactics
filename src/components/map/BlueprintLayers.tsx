/**
 * Shared blueprint map layers.
 *
 * ORIGINAL ARTWORK. Everything here is drawn from our own `MAP_REGIONS` and
 * `SCHEMATIC_WALLS` data - axis-aligned blocks and line segments authored by
 * hand. No Riot map art, no traced geometry, no external images.
 *
 * Used by BOTH the Sandbox canvas and the Timeout minimal map so the two
 * screens read as the same map.
 */

import { MAP_REGIONS, SCHEMATIC_WALLS } from '../../data/sampleData.ts'
import type { MapRegion } from '../../data/sampleData.ts'
import { MAP_SIZE } from '../../data/sampleData.ts'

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

      {/* Diagonal hatch marks an ELEVATED zone - a pattern, not just a colour. */}
      <pattern
        id={`${idPrefix}-hatch`}
        width="14"
        height="14"
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(45)"
      >
        <rect width="14" height="14" fill="var(--bp-floor-hi)" />
        <line x1="0" y1="0" x2="0" y2="14" stroke="var(--bp-elevated)" strokeWidth="3" opacity="0.45" />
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

function regionFill(region: MapRegion, idPrefix: string): string {
  if (region.kind === 'elevated') return `url(#${idPrefix}-hatch)`
  if (region.kind === 'plant') return 'rgba(56, 189, 248, 0.07)'
  return 'var(--bp-floor)'
}

/** Filled playable floor, hatched elevated zones, glowing plant boxes. */
export function BlueprintRegions({ idPrefix }: { readonly idPrefix: string }) {
  return (
    <g>
      {MAP_REGIONS.map((region) => {
        const isPlant = region.kind === 'plant'
        const isElevated = region.kind === 'elevated'
        return (
          <rect
            key={region.id}
            x={region.x}
            y={region.y}
            width={region.w}
            height={region.h}
            rx={isPlant ? 10 : 6}
            fill={regionFill(region, idPrefix)}
            stroke={
              isPlant
                ? 'var(--bp-plant)'
                : isElevated
                  ? 'var(--bp-elevated)'
                  : 'var(--bp-floor-edge)'
            }
            strokeWidth={isPlant ? 3 : isElevated ? 2.5 : 1.5}
            strokeDasharray={isPlant ? '14 9' : isElevated ? '7 5' : undefined}
            opacity={isPlant ? 0.95 : 1}
            filter={isPlant ? `url(#${idPrefix}-glow)` : undefined}
          />
        )
      })}
    </g>
  )
}

/**
 * Walls as bevelled blocks: a dark core with a lighter cap drawn on top.
 *
 * Half-height walls (`blocks` without `elevated`) keep the dashed treatment -
 * that distinction is load-bearing, not decorative, because it is what lets a
 * raised observer see over cover.
 */
export function BlueprintWalls({ emphasize }: { readonly emphasize?: boolean }) {
  return (
    <g strokeLinecap="round">
      {SCHEMATIC_WALLS.map((wall) => {
        const half = !wall.blocks.includes('elevated')
        return (
          <g key={wall.id}>
            <line
              x1={wall.a.x}
              y1={wall.a.y}
              x2={wall.b.x}
              y2={wall.b.y}
              stroke="var(--bp-wall-core)"
              strokeWidth={half ? 9 : 13}
              strokeDasharray={half ? '16 9' : undefined}
            />
            <line
              x1={wall.a.x}
              y1={wall.a.y}
              x2={wall.b.x}
              y2={wall.b.y}
              stroke={half ? 'var(--bp-wall-half)' : 'var(--bp-wall-top)'}
              strokeWidth={half ? 3.5 : 5}
              strokeDasharray={half ? '16 9' : undefined}
              opacity={emphasize === true ? 1 : 0.9}
            />
          </g>
        )
      })}
    </g>
  )
}

/**
 * Region captions, placed by each block's own `labelAt` anchor.
 *
 * Anchoring to the block rather than to a free-floating point is what stops a
 * label landing on a utility circle or a sightline, which was the old problem.
 * `paintOrder: stroke` gives every caption a dark halo so it stays readable
 * wherever it sits.
 */
export function BlueprintCallouts({ fontSize = 17 }: { readonly fontSize?: number }) {
  return (
    <g style={{ pointerEvents: 'none' }}>
      {MAP_REGIONS.filter((r) => r.name !== '').map((region) => {
        const cx = region.x + region.w / 2
        const anchor = region.labelAt ?? 'top'
        const y =
          anchor === 'top'
            ? region.y + fontSize + 6
            : anchor === 'bottom'
              ? region.y + region.h - 9
              : region.y + region.h / 2 + fontSize / 3

        const elevated = region.kind === 'elevated'
        const plant = region.kind === 'plant'

        return (
          <text
            key={`label-${region.id}`}
            x={cx}
            y={y}
            textAnchor="middle"
            fontSize={plant ? fontSize * 1.5 : fontSize}
            fontWeight={plant ? 800 : 650}
            letterSpacing="0.14em"
            fill={
              elevated
                ? 'var(--bp-elevated)'
                : plant
                  ? 'var(--bp-plant)'
                  : 'var(--bp-label)'
            }
            stroke="var(--bp-bg)"
            strokeWidth={fontSize / 4}
            paintOrder="stroke"
            opacity={plant ? 0.92 : 0.85}
          >
            {region.name}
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
