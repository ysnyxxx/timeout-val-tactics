/**
 * TIMEOUT - 5v5 player tokens.
 *
 * ORIGINAL TOKENS. Each player is an abstract circle carrying a two-letter
 * role slug. There are no Riot agent portraits, no agent names and no player
 * likenesses anywhere in this component.
 *
 * Attackers are teal, defenders coral - but team is ALSO encoded by the ring
 * style (solid vs dashed), so the two sides stay separable without colour.
 */

import type { PlayerSnapshot } from '../../data/roster.ts'

/** Radius of a player token, in map units. */
export const TOKEN_R = 15

/** How far a non-Operator view cone reaches. */
const CONE_RANGE = 120

/** Half-angle of a non-Operator view cone, in radians. */
const CONE_HALF = (55 * Math.PI) / 180 / 2

interface PlayerTokensProps {
  readonly idPrefix: string
  readonly players: readonly PlayerSnapshot[]
  /** The Operator whose duel the sandbox is built around. */
  readonly focusId: string
  /** Dim everyone except the Operator, so the duel reads at a glance. */
  readonly dimOthers: boolean
  readonly onSelect?: (id: string) => void
}

/** A wedge path for a player's facing. */
function conePath(
  x: number,
  y: number,
  facing: number,
  range: number,
  half: number,
): string {
  const a = facing - half
  const b = facing + half
  const ax = x + Math.cos(a) * range
  const ay = y + Math.sin(a) * range
  const bx = x + Math.cos(b) * range
  const by = y + Math.sin(b) * range
  return `M ${x} ${y} L ${ax} ${ay} A ${range} ${range} 0 0 1 ${bx} ${by} Z`
}

export function PlayerTokens(props: PlayerTokensProps) {
  const { idPrefix, players, focusId, dimOthers } = props

  return (
    <g className="tokens">
      {players.map((player) => {
        const isFocus = player.id === focusId
        const attack = player.team === 'attack'
        const colour = attack ? 'var(--team-atk)' : 'var(--team-def)'
        const coneFill = `url(#${idPrefix}-${attack ? 'atk' : 'def'}-cone)`

        // The Operator's real sightline is drawn by the raycast engine, so its
        // token only needs the brighter ring - not a second, fake cone.
        const dim = dimOthers && !isFocus

        return (
          <g
            key={player.id}
            className={`token${dim ? ' token--dim' : ''}${isFocus ? ' token--focus' : ''}`}
            onPointerDown={
              props.onSelect === undefined
                ? undefined
                : (event) => {
                    event.stopPropagation()
                    props.onSelect?.(player.id)
                  }
            }
            style={{ cursor: props.onSelect === undefined ? 'default' : 'pointer' }}
          >
            {!isFocus && (
              <path
                d={conePath(player.at.x, player.at.y, player.facing, CONE_RANGE, CONE_HALF)}
                fill={coneFill}
                stroke={colour}
                strokeWidth="1"
                strokeOpacity="0.28"
              />
            )}

            <circle
              cx={player.at.x}
              cy={player.at.y}
              r={TOKEN_R}
              fill="var(--fp-void)"
              fillOpacity="0.9"
              stroke={colour}
              strokeWidth={isFocus ? 4 : 2.4}
              strokeDasharray={attack ? undefined : '7 3.5'}
            />

            {isFocus && (
              <circle
                className="token__halo"
                cx={player.at.x}
                cy={player.at.y}
                r={TOKEN_R + 6}
                fill="none"
                stroke={colour}
                strokeWidth="1.6"
                strokeOpacity="0.65"
              />
            )}

            <text
              x={player.at.x}
              y={player.at.y + 5}
              textAnchor="middle"
              fontSize="13.5"
              fontWeight="800"
              letterSpacing="0.03em"
              fill={colour}
            >
              {player.role}
            </text>

            <title>
              {`${player.handle} · ${player.role} · ${attack ? 'Attack' : 'Defense'}${
                isFocus ? ' · active Operator' : ''
              }`}
            </title>
          </g>
        )
      })}
    </g>
  )
}
