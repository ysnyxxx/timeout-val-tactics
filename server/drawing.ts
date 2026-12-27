/** Reads the user's drawing for the AI, and says it in words. */
import type { Lane } from '../src/coach/chat.ts'
import { LANES, laneName } from '../src/coach/chat.ts'
import type { Drawing, Drawn } from '../src/coach/drawing.ts'
import { DRAWN_MAX, EFFECTS, LOOKS, WAY_MAX } from '../src/coach/drawing.ts'
import { PLACES } from '../src/coach/places.ts'
import { AGENT_SKILLS } from '../src/data/agentSkills.ts'
import { isAgent, isObject, isSide, readAll, titled } from './coach.ts'

/** The drawing, rebuilt from checked parts, or null. */
export function readDrawing(value: unknown, map: string): Drawing | null {
  if (!isObject(value) || !isSide(value.side)) return null
  const isPlace = (place: unknown): place is string => PLACES[map]!.includes(place as string)
  const items = readAll(value.items, DRAWN_MAX, (d): Drawn | null => {
    const { kind, ours, agent, at } = d
    if (kind === 'line') {
      const { look, way, by } = d
      if (!LOOKS.includes(look as never) || !Array.isArray(way) || way.length === 0 || way.length > WAY_MAX || !way.every(isPlace)) return null
      if (by !== null && !(isObject(by) && typeof by.ours === 'boolean' && isAgent(by.agent))) return null
      return { kind, look: look as (typeof LOOKS)[number], way, by: by === null ? null : { ours: by.ours as boolean, agent: by.agent as string } }
    }
    if (kind === 'skill') {
      return typeof ours === 'boolean' && isAgent(agent) && typeof d.skill === 'string' && AGENT_SKILLS[agent]!.includes(d.skill) && isPlace(d.from) && isPlace(d.to)
        ? { kind, ours, agent, skill: d.skill, from: d.from, to: d.to } : null
    }
    if (!isPlace(at)) return null
    if (kind === 'agent') {
      return typeof ours === 'boolean' && isAgent(agent) && (d.lane === null || LANES.includes(d.lane as Lane)) ? { kind, ours, agent, at, lane: d.lane as Lane | null } : null
    }
    if (kind === 'effect') return EFFECTS.includes(d.effect as never) ? { kind, effect: d.effect as (typeof EFFECTS)[number], at } : null
    return kind === 'kill' || kind === 'cross' ? { kind, at } : null
  })
  return items === null || items.length === 0 ? null : { side: value.side, items }
}

const whose = (ours: boolean) => (ours ? 'our' : 'enemy')

function drawnText(d: Drawn): string {
  switch (d.kind) {
    case 'agent': return `${whose(d.ours)} ${titled(d.agent)} stands at ${d.at}`
    case 'skill': return `${whose(d.ours)} ${titled(d.agent)} uses ${titled(d.skill)} from ${d.from} to ${d.to}`
    case 'effect': return `an enemy ${d.effect} at ${d.at}`
    case 'kill': return `a kill mark at ${d.at}`
    case 'cross': return `an X at ${d.at}`
    case 'line': {
      const way = d.way.length === 1 ? `inside ${d.way[0]}` : `from ${d.way[0]}${d.way.length > 2 ? ` through ${d.way.slice(1, -1).join(', ')}` : ''} to ${d.way.at(-1)}`
      if (d.look === 'wall') return `an enemy wall ${way}`
      if (d.look === 'line') return `a line ${way}`
      return `${d.by === null ? 'an arrow' : `an arrow for ${whose(d.by.ours)} ${titled(d.by.agent)}`} ${way}${d.look === 'walk' ? ', walking quietly' : ''}`
    }
  }
}

export function drawingText({ side, items }: Drawing): string {
  const lanes = items.flatMap((d) => (d.kind === 'agent' && d.ours && d.lane !== null ? [d.lane] : []))
  const counts = LANES.flatMap((lane) => {
    const n = lanes.filter((l) => l === lane).length
    return n === 0 ? [] : [`${n} ${lane === 'mid' ? 'in mid' : `on ${laneName(lane)}`}`]
  })
  return [
    `The user drew a tactic on the map. Their team is on ${side}.`,
    ...items.map((d) => `- ${drawnText(d)}`),
    ...(counts.length === 0 ? [] : [`So our agents on the map are: ${counts.join(', ')}.`]),
  ].join('\n')
}
