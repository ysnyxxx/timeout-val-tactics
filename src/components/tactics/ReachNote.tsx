import { abilityFamily } from '../../data/tactics.ts'
import type { AbilityReach, ReachMode } from '../../data/abilityReach.ts'
import { ABILITY_REACH, isSky, metres, withChoice } from '../../data/abilityReach.ts'

const TRAVEL: Readonly<Record<ReachMode, string>> = {
  map: 'Goes over walls.',
  sight: 'Goes on the floor, in view.',
  wall: 'Sticks to a wall in view.',
  throw: 'Bounces off walls and lands on the floor.',
  bolt: 'Flies straight and sticks to the first wall.',
  beam: 'Goes through walls.',
  lane: 'Aim over a box and the walls go through it. A real wall, black on the map, stops them.',
  steer: 'You can bend it. Walls stop it.',
  walk: 'Goes around corners.',
  run: 'Runs straight and bounces off walls.',
  slide: 'Runs straight. Slides along slanted walls, stops at flat ones.',
  self: 'Goes off around the agent.',
  fixed: 'Always lands the same distance away, even through a wall.',
  bounce: 'Bounces off walls, then pops.',
  curve: 'Curves left or right around a corner. Bounces off walls, then pops.',
  through: 'Goes through a wall and goes off on the other side.',
}

/** The travel line for skills that differ from the rest of their kind. */
function travel(spec: AbilityReach): string {
  if (spec.floor) return 'Goes on a wall or on the floor, in view. Close to a wall, it sticks to the wall.'
  if (spec.sticks) return 'Sticks to the first thing it hits.'
  if (spec.mode === 'fixed' && !spec.known) return 'Stays in the air in front of the agent.'
  if (spec.choice === 'far-side') return 'Sticks to a wall, or goes through it to the other side.'
  if (spec.everyHit) return 'Bounces off the first wall. Goes off at both walls it hits.'
  if (spec.mode === 'bolt' && spec.bounces! > 0) {
    return `Bounces off walls up to ${spec.bounces === 1 ? 'once' : 'twice'}, then goes off.`
  }
  return TRAVEL[spec.mode] + (spec.mode === 'beam' && spec.bends ? ' You can bend it.' : '')
}

function covers(spec: AbilityReach): string | null {
  const known = spec.rough !== true
  switch (spec.shape) {
    case 'cone':
      if (spec.mode === 'beam') return `Covers a cone, ${2 * spec.size}° wide.`
      return 'Watches what is in front of it. Walls block its view.'
    case 'divide':
      return 'Makes a wall across the whole map.'
    case 'bar':
      return `Wall is ${metres(spec.length!, known)} long.`
    case 'cross':
      return `Makes 4 walls, up to ${metres(spec.size, known)} each.`
    case 'wire':
      return `Needs a second wall within ${metres(spec.size, known)}.`
    case 'fence':
      return `Makes a wall up to ${metres(spec.size, known)} long.`
    case 'box':
    case 'strip':
      return `Covers ${metres(spec.length!, known)} by ${metres(2 * spec.size, known)}.`
  }
  if (spec.size < 1) return null
  if (spec.mode === 'bounce') return `Hits enemies it can see within ${metres(spec.size, known)}.`
  if (spec.mode === 'lane') return `Makes 2 walls, ${metres(2 * spec.size, known)} apart.`
  if (spec.length !== undefined) return `Covers ${metres(spec.length, known)} by ${metres(2 * spec.size, known)}.`
  if (spec.mode === 'beam') return `Covers ${metres(2 * spec.size, known)} across.`
  return `Covers ${metres(spec.size, known)} around it. ${spec.blocked ? 'Walls block that.' : 'Walls do not block that.'}`
}

/** How the ability moves, how far it goes, what it covers and for how long. */
export function ReachNote({ ability, choice = 0 }: { readonly ability: string; readonly choice?: number }) {
  const base = ABILITY_REACH[ability]
  if (base === undefined) return null
  const spec = withChoice(base, choice)
  const sky = isSky(spec, choice)
  const far =
    spec.mode === 'self' ? null : spec.range === Infinity ? 'Reaches the whole map.'
    : spec.everyHit ? null : `Reaches ${metres(spec.range, spec.known)}.`
  const flat = sky || spec.flat === undefined ? null : `A flat throw lands ${metres(spec.flat, false)} away.`
  const lines = [sky ? 'Goes up and over walls. A roof stops it.' : travel(spec), [far, flat].filter(Boolean).join(' '), abilityFamily(ability) === 'smoke' && spec.shape === undefined ? `The smoke is ${metres(2 * spec.size, spec.rough !== true)} wide.` : covers(spec), spec.time && `${spec.time[0]} ${spec.time[1]} s.`]
  return (
    <>
      <ul className="tac-facts">{lines.map((line) => (line ? <li key={line}>{line}</li> : null))}</ul>
      <p className="tac-dim">Numbers are from the VALORANT wiki. &quot;About&quot; is our estimate. The map is flat, so heights are not counted.</p>
    </>
  )
}
