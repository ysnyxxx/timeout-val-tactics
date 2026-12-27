/**
 * The user's drawing on the map, as the app sends it to the AI: what stands or
 * goes where, by the names of the places. No coordinates and no text.
 *
 * Only types are imported, so the server can run it as it is.
 */
import type { Lane, Side } from './chat.ts'

export const LOOKS = ['go', 'walk', 'line', 'wall'] as const
export const EFFECTS = ['smoke', 'fire', 'flash', 'stun', 'slow', 'reveal'] as const
export const DRAWN_MAX = 40
/** Places on the way of one line. */
export const WAY_MAX = 8

export type Drawn =
  | { readonly kind: 'agent'; readonly ours: boolean; readonly agent: string; readonly at: string; readonly lane: Lane | null }
  | { readonly kind: 'skill'; readonly ours: boolean; readonly agent: string; readonly skill: string; readonly from: string; readonly to: string }
  /** `by` is the agent the line starts at, if any. */
  | { readonly kind: 'line'; readonly look: (typeof LOOKS)[number]; readonly way: readonly string[]; readonly by: { readonly ours: boolean; readonly agent: string } | null }
  /** An enemy skill put down without an agent. */
  | { readonly kind: 'effect'; readonly effect: (typeof EFFECTS)[number]; readonly at: string }
  | { readonly kind: 'kill' | 'cross'; readonly at: string }

export interface Drawing { readonly side: Side; readonly items: readonly Drawn[] }
