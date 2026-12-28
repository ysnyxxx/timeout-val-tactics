/** One round as the AI gets it: agents, places and times, without names of players or teams. */
import { GUNS, OTHER_SKILLS } from '../coach/arms.ts'
import type { Moment, Part, RoundFacts, Use } from '../coach/round.ts'
import { ENDINGS } from '../coach/round.ts'
import { AGENT_SKILLS } from './agentSkills.ts'
import type { Death, RoundStory, SkillUse } from './deaths.ts'
import { deathTime } from './deaths.ts'

const MAP_SKILLS = new Set(Object.values(AGENT_SKILLS).flat())
/** The server refuses a name it doesn't know, so new ones are left out. */
const isKnown = (id: string) => MAP_SKILLS.has(id) || Object.hasOwn(OTHER_SKILLS, id) || GUNS.has(id) || id === 'knife' || id === 'melee'

function momentOf(round: RoundStory, death: Death): Moment {
  const part = (agent: string, id: string, how: Part['how'], amount = 0): readonly Part[] => (isKnown(id) ? [{ agent, with: id, how, amount: Math.round(amount) }] : [])
  return {
    clock: deathTime(round, death.time), ours: death.who.ours, agent: death.who.agent, place: death.who.place,
    killer: death.killer?.agent ?? null, from: death.killer?.place ?? null,
    with: death.with !== null && isKnown(death.with) ? death.with : null, head: death.head,
    metres: death.far === null ? null : Math.round(death.far), alive: [death.alive[0], death.alive[1]],
    traded: death.traded === null ? null : Math.max(1, Math.round(death.traded)), back: Math.round(death.back),
    parts: [
      ...death.hurt.flatMap((h) => part(h.by.agent, h.with, 'damage', h.amount)),
      ...death.helped.flatMap((h) => h.skills.flatMap((skill) => part(h.by.agent, skill, 'assist'))),
      ...death.used.flatMap((u) => part(u.by.agent, u.skill, 'near')),
    ].slice(0, 12),
  }
}

/** Only skills that go on the map. The data counts Neon's run again and again, up to 72 times a round. */
const usesOf = (uses: readonly SkillUse[]): readonly Use[] => uses.filter((u) => MAP_SKILLS.has(u.skill)).map(({ agent, skill, times }) => ({ agent, skill, times }))

/** The round a message names, such as "why did we lose round 3?", or null. */
export function roundIn(text: string, rounds: readonly RoundStory[]): RoundStory | null {
  const named = /\brounds?\s*#?(\d{1,2})\b/i.exec(text)
  return named === null ? null : (rounds.find((r) => r.number === Number(named[1])) ?? null)
}

export function roundFacts(round: RoundStory): RoundFacts {
  return {
    number: round.number, side: round.side, won: round.won, how: ENDINGS.find((e) => e === round.how) ?? null, seconds: Math.round(round.length),
    planted: round.planted === null ? null : deathTime(round, round.planted), site: round.site, aliveAtPlant: round.aliveAtPlant,
    moments: round.deaths.map((d) => momentOf(round, d)),
    skills: { ours: usesOf(round.skills.ours), theirs: usesOf(round.skills.theirs) },
  }
}
