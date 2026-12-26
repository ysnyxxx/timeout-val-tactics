import type { Aim } from '../../data/tactics.ts'
import type { Vec2 } from '../../types/tactics.ts'

/** Which way to look, without saying how far. */
export function AimArrow({ from, aim, length, color }: {
  readonly from: Vec2
  readonly aim: Aim
  readonly length: number
  readonly color: string
}) {
  const a = (aim.deg * Math.PI) / 180
  const tip = { x: from.x + Math.cos(a) * length, y: from.y + Math.sin(a) * length }
  const wing = (turn: number) =>
    `${tip.x - Math.cos(a + turn) * 10} ${tip.y - Math.sin(a + turn) * 10}`
  const d = `M${from.x} ${from.y}L${tip.x} ${tip.y}M${wing(0.5)}L${tip.x} ${tip.y}L${wing(-0.5)}`
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} stroke="#0b0f18" strokeWidth="6" />
      <path d={d} stroke={color} strokeWidth="2.8" />
    </g>
  )
}
