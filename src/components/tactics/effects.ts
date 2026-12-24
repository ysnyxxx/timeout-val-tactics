import type { Effect } from './board.ts'

export const EFFECT_NAMES: Readonly<Record<Effect, string>> = {
  smoke: 'Smoke', fire: 'Fire', flash: 'Flash', stun: 'Stun', slow: 'Slow', reveal: 'Reveal',
}

/** Names in `GameIcons`. */
export const EFFECT_ICONS = {
  smoke: 'smoke', fire: 'fire', flash: 'flash', stun: 'stun', slow: 'slow', reveal: 'recon',
} as const satisfies Readonly<Record<Effect, string>>
