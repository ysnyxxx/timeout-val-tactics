/**
 * How every player died in a lost match, round by round.
 *
 * GRID says who killed whom, with which gun or skill, where both stood, who else
 * did damage and who got an assist. It does not say what a flash or a scan hit.
 * So a skill counts as a cause only when it did damage, or when its player got
 * an assist without any damage. Every other enemy skill is only listed as used
 * shortly before.
 *
 * `scripts/build_coach.py` counts the habits the same way for all teams, so a
 * change to them belongs there too.
 */
import type { Side } from '../types/tactics.ts'
import { AGENT_SKILLS } from './agentSkills.ts'
import type { Cast, Kill, PlaceFinder, Round, Spot } from './lossFeed.ts'
import { onMap, siteAt } from './lossFeed.ts'
import { placeAt } from './mapAreas.ts'
import type { Count } from './losses.ts'
import type { AbilityFamily } from './tactics.ts'
import { abilityFamily, abilityName, agentName, clock } from './tactics.ts'
import { withName } from './weapons.ts'

/** A kill of the killer within this time is a trade. */
const TRADE_MS = 5000
/** Damage and skills this long before a death belong to the same fight. */
const FIGHT_MS = 6000
/** Skills used further away than this are not listed. */
const NEAR_M = 30
/** Skills that can help a kill without damage. Smokes get no assist in the game. */
const HELPS: ReadonlySet<AbilityFamily> = new Set(['flash', 'recon', 'control', 'trap', 'wall', 'support'])
const ENOUGH_ALIVE = 4

export interface Fighter {
  readonly id: string
  readonly agent: string
  readonly name: string
  readonly ours: boolean
  /** Map position and named place, when GRID has them. */
  readonly at: Spot | null
  readonly place: string | null
}

/** Damage or help from someone else than the killer's last shots. */
export interface Hurt { readonly by: Fighter; readonly with: string; readonly amount: number }
/** An assist without damage. `skills` are the ones the player had used that can do that. */
export interface Help { readonly by: Fighter; readonly skills: readonly string[] }
export interface Used { readonly by: Fighter; readonly skill: string; readonly ago: number }

export interface Death {
  readonly id: string
  /** Seconds since the round went live. */
  readonly time: number
  readonly who: Fighter
  readonly killer: Fighter | null
  /** A gun or a skill. */
  readonly with: string | null
  readonly head: boolean
  /** Metres between the two. */
  readonly far: number | null
  /** Players left of [our team, the enemy], before this death. */
  readonly alive: Count
  /** Seconds until a teammate got the killer. Null when nobody did in time. */
  readonly traded: number | null
  readonly hurt: readonly Hurt[]
  readonly helped: readonly Help[]
  /** An enemy skill did damage before or with the kill. */
  readonly bySkill: boolean
  readonly used: readonly Used[]
  /** Damage the player did to the killer in this fight. */
  readonly back: number
}

export interface RoundStory {
  readonly number: number
  readonly side: Side
  readonly won: boolean
  readonly how: string | null
  /** Seconds the round lasted. */
  readonly length: number
  readonly planted: number | null
  /** Such as "a". Null without a plant, or when the data has no place for it. */
  readonly site: string | null
  readonly skills: { readonly ours: readonly SkillUse[]; readonly theirs: readonly SkillUse[] }
  /** Both teams' deaths, in order. */
  readonly deaths: readonly Death[]
  /** Our players alive at the plant. */
  readonly aliveAtPlant: number | null
}

/** How often one agent used one skill, from the buy time until the round was decided. */
export interface SkillUse { readonly agent: string; readonly skill: string; readonly times: number }

type Agents = Readonly<Record<string, string>>

/** Skills that show on a map. A dash or a heal says little about someone else's death. */
const onMapSkills = new Set(Object.values(AGENT_SKILLS).flat())

export function storyOf(round: Round, number: number, team: string, ours: Agents, theirs: Agents, finder: PlaceFinder): RoundStory {
  const live = round.live!
  const seconds = (time: number) => (time - live) / 1000
  const inMatch = (id: string) => id in ours || id in theirs
  const fighter = (id: string, at: Spot | null): Fighter => {
    const point = at === null ? null : onMap(finder, at)
    return {
      id, agent: ours[id] ?? theirs[id]!, name: round.names[id] ?? '', ours: id in ours, at: point,
      place: point === null ? null : placeAt(finder.areas, finder.drawing, point),
    }
  }
  const metres = (a: Spot | null, b: Spot | null) => (a === null || b === null ? null : Math.hypot(a.x - b.x, a.y - b.y) / 100)
  const kills = round.kills
    .filter((k) => inMatch(k.player) && k.time >= live && k.time <= round.end!)
    .sort((a, b) => a.time - b.time)

  const alive = new Set([...Object.keys(ours), ...Object.keys(theirs)])
  const left = (): Count => {
    const mine = [...alive].filter((id) => id in ours).length
    return [mine, alive.size - mine]
  }
  /** Everything about the fight since the player last came back to life. */
  const deathOf = (kill: Kill, before: Count, since: number): Death => {
    const { player, by } = kill
    const enemyOf = (id: string) => inMatch(id) && (id in ours) !== (player in ours)
    const taken = round.hits.filter((h) => h.player === player && enemyOf(h.by) && h.time >= since && h.time <= kill.time)
    const last = taken.findLast((h) => h.by === by)
    const weapon = kill.gun ?? last?.with ?? null
    const hurt = new Map<string, Hurt>()
    for (const h of taken) {
      // The killer's own shots with the same gun are the kill itself.
      if ((h.by === by && h.with === weapon) || h.with === 'unknown') continue
      const key = `${h.by} ${h.with}`
      const at = round.casts.findLast((c) => c.by === h.by && c.skill === h.with && c.time <= h.time)?.at ?? h.at
      hurt.set(key, { by: fighter(h.by, at), with: h.with, amount: (hurt.get(key)?.amount ?? 0) + h.amount })
    }
    const casts = round.casts.filter((c) => enemyOf(c.by) && c.time <= kill.time)
    const recent = (c: Cast) => kill.time - c.time <= FIGHT_MS
    const helped = kill.helpers
      .filter((id) => enemyOf(id) && !taken.some((h) => h.by === id))
      .map((id): Help => {
        // Traps wait where they are put. The others work at once.
        const could = casts.filter((c) => c.by === id && onMapSkills.has(c.skill) && HELPS.has(abilityFamily(c.skill))
          && (recent(c) || (abilityFamily(c.skill) === 'trap' && c.time >= since)))
        return { by: fighter(id, could.at(-1)?.at ?? null), skills: [...new Set(could.map((c) => c.skill))] }
      })
    const listed = new Set([...[...hurt.values()].map((h) => `${h.by.id} ${h.with}`), ...helped.flatMap((h) => h.skills.map((skill) => `${h.by.id} ${skill}`)), `${by} ${weapon}`])
    const used = casts.filter((c) => {
      const key = `${c.by} ${c.skill}`
      if (!recent(c) || !onMapSkills.has(c.skill) || listed.has(key) || (metres(c.at, kill.at) ?? Infinity) > NEAR_M) return false
      listed.add(key)
      return true
    })
    const trade = by === null ? undefined : kills.find((k) => k.player === by && k.time >= kill.time && k.time <= kill.time + TRADE_MS && k.by !== null && !enemyOf(k.by))
    return {
      id: `${number}-${kills.indexOf(kill)}`, time: seconds(kill.time),
      who: fighter(player, kill.at), killer: by !== null && inMatch(by) ? fighter(by, kill.byAt) : null,
      with: weapon, head: last !== undefined && kill.gun !== null && last.head, far: metres(kill.at, kill.byAt),
      alive: before, traded: trade === undefined ? null : (trade.time - kill.time) / 1000,
      hurt: [...hurt.values()].sort((a, b) => b.amount - a.amount), helped,
      bySkill: onMapSkills.has(weapon ?? '') || taken.some((h) => onMapSkills.has(h.with)),
      used: used.map((c) => ({ by: fighter(c.by, c.at), skill: c.skill, ago: (kill.time - c.time) / 1000 })),
      back: round.hits.filter((h) => h.player === by && h.by === player && h.time <= kill.time && kill.time - h.time <= FIGHT_MS)
        .reduce((sum, h) => sum + h.amount, 0),
    }
  }

  const plant = round.plant === null ? null : round.plant.time
  let aliveAtPlant: number | null = null
  const revives = [...round.revives]
  const since = new Map<string, number>()
  const comeBack = (until: number) => {
    while (revives.length > 0 && revives[0]!.time <= until) {
      const { player, time } = revives.shift()!
      if (inMatch(player)) alive.add(player)
      since.set(player, time)
    }
  }
  const atPlant = (time: number) => {
    if (plant === null || aliveAtPlant !== null || time < plant) return
    comeBack(plant)
    aliveAtPlant = left()[0]
  }
  const deaths = kills.map((kill) => {
    atPlant(kill.time)
    comeBack(kill.time)
    const death = deathOf(kill, left(), since.get(kill.player) ?? live)
    alive.delete(kill.player)
    return death
  })
  atPlant(Infinity)

  const skillsOf = (team: Agents): readonly SkillUse[] => {
    const uses = new Map<string, SkillUse>()
    for (const { by, skill, time } of round.casts) {
      if (!(by in team) || time > round.end!) continue
      const key = `${team[by]} ${skill}`
      uses.set(key, { agent: team[by]!, skill, times: (uses.get(key)?.times ?? 0) + 1 })
    }
    return [...uses.values()].sort((a, b) => a.agent.localeCompare(b.agent) || b.times - a.times)
  }
  return {
    number: number + 1, side: round.sides[team] === 'attacker' ? 'attack' : 'defense', won: round.winner === team, how: round.how,
    length: seconds(round.end!), planted: plant === null ? null : seconds(plant),
    site: round.plant?.at == null ? null : siteAt(finder, round.plant.at), skills: { ours: skillsOf(ours), theirs: skillsOf(theirs) }, deaths, aliveAtPlant,
  }
}

export type HabitKey = 'traded' | 'reply' | 'helped' | 'skillhit' | 'operator' | 'plantalive' | 'siteleft'

/** How often each habit came up, as [times, chances]. */
export type Habits = Readonly<Record<HabitKey, Count>>

export function deathCounts(rounds: readonly RoundStory[]): Habits {
  const killed = rounds.flatMap((r) => r.deaths).filter((d) => d.who.ours && d.killer !== null)
  const count = <T>(all: readonly T[], good: (one: T) => boolean): Count => [all.filter(good).length, all.length]
  const planted = (side: Side) => rounds.filter((r) => r.side === side && r.aliveAtPlant !== null)
  return {
    // The last player alive has nobody left to trade.
    traded: count(killed.filter((d) => d.alive[0] > 1), (d) => d.traded !== null),
    reply: count(killed, (d) => d.back > 0),
    helped: count(killed, (d) => d.helped.length > 0),
    skillhit: count(killed, (d) => d.bySkill),
    operator: count(killed, (d) => d.with === 'operator'),
    plantalive: count(planted('attack'), (r) => r.aliveAtPlant! >= ENOUGH_ALIVE),
    siteleft: count(planted('defense'), (r) => r.aliveAtPlant! >= ENOUGH_ALIVE),
  }
}

/** Whole seconds before or after the plant matter more to players than the round clock once the bomb is down. */
export const deathTime = (round: RoundStory, time: number) =>
  round.planted !== null && time > round.planted ? `+${Math.round(time - round.planted)} s` : clock(time)

/** How many skills in all. */
export const usesIn = (uses: readonly SkillUse[]) => uses.reduce((sum, u) => sum + u.times, 0)

/** 75 as "1:15". */
export const lengthText = (seconds: number) => `${Math.floor(Math.round(seconds) / 60)}:${String(Math.round(seconds) % 60).padStart(2, '0')}`

/** How the round ended, in the words of our team. */
export function endText({ how, won, side }: RoundStory): string {
  switch (how) {
    case 'bombDefused': return won ? 'We defused the bomb' : 'They defused the bomb'
    case 'bombExploded': return won ? 'Our bomb exploded' : 'Their bomb exploded'
    case 'timeExpired': return side === 'attack' ? 'Time ran out before a plant' : 'We held until the time ran out'
    case 'opponentEliminated': return won ? 'We killed them all' : 'They killed us all'
    default: return won ? 'Won' : 'Lost'
  }
}

export type PointKind = 'shot' | 'hurt' | 'helped' | 'used' | 'numbers' | 'reply' | 'trade'
/** One plain sentence about a death. `skills` and `by` say whose pictures go with it. */
export interface Point { readonly kind: PointKind; readonly text: string; readonly by: Fighter | null; readonly skills: readonly string[] }

/** "Jett (kaya)" */
export const nameOf = ({ agent, name }: Fighter) => (name === '' ? agentName(agent) : `${agentName(agent)} (${name})`)

/** Our players by agent, such as jett: "Sample One". The data names a player only when something happens to them. */
export function playersOf(rounds: readonly RoundStory[]): ReadonlyMap<string, string> {
  const seen = rounds.flatMap((r) => r.deaths).flatMap((d) => [d.who, ...(d.killer === null ? [] : [d.killer]), ...[...d.hurt, ...d.helped, ...d.used].map((h) => h.by)])
  return new Map(seen.filter((f) => f.ours && f.name !== '').map((f) => [f.agent, f.name]))
}

/** Why a player died: first what the data proves, then what only happened near it. */
export function pointsOf(death: Death): readonly Point[] {
  const { who, killer, alive } = death
  const [mine, others] = who.ours ? alive : [alive[1], alive[0]]
  const near = death.far === null ? '' : `, ${Math.round(death.far)} m away`
  const shot = killer === null ? `${nameOf(who)} died without a killer, such as a fall.`
    : `${nameOf(killer)} killed ${nameOf(who)} with ${withName(death.with)}${near}.${death.head ? ' Headshot.' : ''}`
  const points: Point[] = [{ kind: 'shot', text: shot, by: killer, skills: [] }]
  for (const { by, with: weapon, amount } of death.hurt) {
    points.push({ kind: 'hurt', text: `${nameOf(by)} had already hit for ${amount} with ${withName(weapon)}.`, by, skills: [weapon] })
  }
  for (const { by, skills } of death.helped) {
    points.push({
      kind: 'helped', by, skills,
      text: skills.length === 0 ? `${nameOf(by)} got the assist without doing damage.` : `${nameOf(by)} got the assist with ${skills.map(abilityName).join(' or ')}.`,
    })
  }
  for (const { by, skill, ago } of death.used) {
    points.push({ kind: 'used', text: `${nameOf(by)} used ${abilityName(skill)} ${Math.max(1, Math.round(ago))} s before, close by. It may not have hit.`, by, skills: [skill] })
  }
  if (mine < others) points.push({ kind: 'numbers', text: `It was ${mine} against ${others} at that moment.`, by: null, skills: [] })
  if (killer !== null) {
    points.push({ kind: 'reply', text: death.back > 0 ? `${agentName(who.agent)} hit back for ${death.back}.` : `${agentName(who.agent)} did not hit back.`, by: null, skills: [] })
    if (mine > 1) {
      points.push({
        kind: 'trade', by: null, skills: [],
        text: death.traded === null ? 'Nobody killed the killer within 5 seconds.' : `A teammate killed ${agentName(killer.agent)} ${Math.max(1, Math.round(death.traded))} s later.`,
      })
    }
  }
  return points
}
