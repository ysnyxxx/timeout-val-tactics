import { agentName } from '../../data/tactics.ts'
import { agentImage } from './agentArt.ts'

/** Portrait beside the agent's name in the panels, so it is decorative there. */
export function AgentPortrait({ agent, size }: { readonly agent: string; readonly size: number }) {
  const src = agentImage(agent)
  return src === null ? (
    <span className="tac-face" style={{ width: size, height: size }} aria-hidden>{agentName(agent).charAt(0)}</span>
  ) : (
    <img className="tac-face" src={src} width={size} height={size} alt="" draggable={false} />
  )
}

/** Round portrait on the map. `ring` says solo or combo. */
export function AgentDisc({ agent, x, y, r, ring, dashed = false, thick = false }: {
  readonly agent: string
  readonly x: number
  readonly y: number
  readonly r: number
  readonly ring: string
  readonly dashed?: boolean
  readonly thick?: boolean
}) {
  const src = agentImage(agent)
  const width = thick ? 4.5 : 2.8
  return (
    <g>
      <circle className="tac-halo" cx={x} cy={y} r={r + width / 2 + 1.4} fill="#0b0f18" />
      <circle cx={x} cy={y} r={r} fill="#26324a" />
      {src === null ? (
        <text x={x} y={y + r * 0.35} textAnchor="middle" fontSize={r} fontWeight="800" fill="#fff">
          {agentName(agent).charAt(0)}
        </text>
      ) : (
        <image href={src} x={x - r} y={y - r} width={2 * r} height={2 * r} clipPath="url(#tac-disc)" />
      )}
      <circle
        className="tac-ring" cx={x} cy={y} r={r} fill="none" stroke={ring} strokeWidth={width}
        strokeDasharray={dashed ? '6 3' : undefined}
      />
    </g>
  )
}
