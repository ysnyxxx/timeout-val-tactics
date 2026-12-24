import type { AbilityFamily } from '../../data/tactics.ts'
import { abilityFamily } from '../../data/tactics.ts'
import { abilityImage } from './agentArt.ts'

/** Used when an ability has no icon file. Drawn on a 24-unit grid, centred on 0,0. */
const GLYPHS: Readonly<Record<AbilityFamily, string>> = {
  smoke: 'M-6 3a4 4 0 0 1 1-7 5 5 0 0 1 9 0 4 4 0 0 1 1 7z',
  flash: 'M1-8-5 2h4l-1 6 6-10H0z',
  recon: 'M-8 0q8-9 16 0q-8 9-16 0zM-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0z',
  trap: 'M-6 6 0-7 6 6zM0-2v4',
  wall: 'M-7-5h14v10h-14zM-7 0h14M0-5v5M-3 0v5M4 0v5',
  control: 'M-7 0h4l2-6 3 12 2-6h3',
  damage: 'M0-8 2-2 8 0 2 2 0 8-2 2-8 0-2-2z',
  support: 'M-2-7h4v5h5v4h-5v5h-4v-5h-5v-4h5z',
}
const FILLED: ReadonlySet<AbilityFamily> = new Set(['smoke', 'flash', 'damage', 'support'])

/** The icon alone, `size` wide and centred on 0,0, for use inside an svg. */
export function AbilityMark({ ability, size }: { readonly ability: string; readonly size: number }) {
  const src = abilityImage(ability)
  if (src !== null) return <image href={src} x={-size / 2} y={-size / 2} width={size} height={size} />
  const family = abilityFamily(ability)
  const filled = FILLED.has(family)
  return (
    <path
      transform={`scale(${size / 20})`}
      d={GLYPHS[family]}
      fill={filled ? '#fff' : 'none'}
      stroke="#fff"
      strokeWidth={filled ? 0.6 : 1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  )
}

/** The ability's icon, on the corner of a portrait. */
export function AbilityBadge({ ability, x, y, color }: {
  readonly ability: string
  readonly x: number
  readonly y: number
  readonly color: string
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r="11.5" fill="#0b0f18" stroke={color} strokeWidth="1.8" />
      <AbilityMark ability={ability} size={17} />
    </g>
  )
}

/** Icon on a dark tile, beside the ability's name in the panels, so it is decorative there. */
export function AbilityIcon({ ability, size }: { readonly ability: string; readonly size: number }) {
  return (
    <svg className="tac-ability" viewBox="-12 -12 24 24" width={size} height={size} aria-hidden>
      <AbilityMark ability={ability} size={19} />
    </svg>
  )
}
