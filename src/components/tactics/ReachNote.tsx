import type { ReachMode } from '../../data/abilityReach.ts'
import { ABILITY_REACH } from '../../data/abilityReach.ts'

const NOTES: Readonly<Record<ReachMode, string>> = {
  map: 'Goes over walls.',
  sight: 'Walls stop it.',
  beam: 'Goes through walls.',
  walk: 'Goes around corners.',
  self: 'Goes off around the agent.',
  bounce: 'Bounces off walls, then pops.',
  through: 'Goes through a wall and pops on the other side.',
}

/** How far the ability goes and what stops it, in one line. */
export function ReachNote({ ability }: { readonly ability: string }) {
  const spec = ABILITY_REACH[ability]
  if (spec === undefined) return null
  const far =
    spec.mode === 'self' ? '' : spec.range === Infinity ? 'Reaches the whole map. ' : `Reaches ${spec.known ? '' : 'about '}${Math.round(spec.range)} m. `
  return <p className="tac-dim">{far}{NOTES[spec.mode]} Our estimate, so test it in a custom game.</p>
}
