import { badgeHue, shortName, TEAM_LOGOS } from '../../data/teamBadge.ts'

const FONT_SIZES = [14, 14, 14, 11, 9] as const

/** A team's badge: a shield with its short name. Decorative, so always put the team's name beside it. */
export function TeamBadge({ name, size = 22 }: { readonly name: string; readonly size?: number }) {
  const logo = TEAM_LOGOS[name]
  if (logo !== undefined) return <img className="team-badge" src={logo} width={size} height={size} alt="" />
  const short = shortName(name)
  const hue = badgeHue(name)
  return (
    <svg className="team-badge" viewBox="0 0 32 32" width={size} height={size} aria-hidden>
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
    </svg>
  )
}
