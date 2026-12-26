import { badgeHue, shortName } from '../../data/teamBadge.ts'
import { teamLogo, useLogos } from './teamLogos.ts'

const FONT_SIZES = [14, 14, 14, 11, 9] as const

function Shield({ name }: { readonly name: string }) {
  const short = shortName(name)
  const hue = badgeHue(name)
  return (
    <>
      <path
        d="M4 2.5h24a2 2 0 0 1 2 2V18c0 5.5-5.5 9.5-14 12.5C7.5 27.5 2 23.5 2 18V4.5a2 2 0 0 1 2-2z"
        fill={`hsl(${hue} 60% 26%)`} stroke={`hsl(${hue} 75% 66%)`} strokeWidth="2"
      />
      <text
        x="16" y="15" textAnchor="middle" dominantBaseline="central" fill="#fff"
        fontSize={FONT_SIZES[[...short].length] ?? 9} fontWeight="800"
      >
        {short}
      </text>
    </>
  )
}

/** A team's logo, or a drawn shield with its short name when there is none or logos are off. Decorative, so always put the team's name beside it. */
export function TeamBadge({ name, size = 22 }: { readonly name: string; readonly size?: number }) {
  const [logos] = useLogos()
  const logo = logos ? teamLogo(name) : null
  if (logo !== null) return <img className="team-badge team-badge--logo" src={logo} width={size} height={size} alt="" />
  return <svg className="team-badge" viewBox="0 0 32 32" width={size} height={size} aria-hidden><Shield name={name} /></svg>
}

/** The same badge inside an svg, `size` wide and centred on `x`,`y`. */
export function TeamMark({ name, x, y, size }: { readonly name: string; readonly x: number; readonly y: number; readonly size: number }) {
  const [logos] = useLogos()
  const logo = logos ? teamLogo(name) : null
  return (
    <svg x={x - size / 2} y={y - size / 2} width={size} height={size} viewBox="0 0 32 32">
      {logo === null ? <Shield name={name} /> : (
        <>
          <rect width="32" height="32" rx="5" fill="#425068" />
          <image href={logo} width="32" height="32" />
        </>
      )}
    </svg>
  )
}
