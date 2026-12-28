/**
 * One gun of one team on every map together.
 *
 * On a single map a team often has the Operator in only a few rounds. All maps
 * together show who the sniper is and how they play.
 */
import type { Side } from '../types/tactics.ts'
import type { Gun, TeamScout } from './scout.ts'

export interface SniperMap {
  readonly mapId: string
  readonly had: number
  readonly rounds: number
  readonly player: string | null
  readonly agent: string | null
  /** First place of the player who holds it most. */
  readonly place: string | null
  readonly at: number
  readonly of: number
}

export interface SniperPlayer {
  readonly name: string
  readonly current: boolean
  readonly agents: readonly string[]
  readonly rounds: number
  readonly won: number
}

export interface SniperProfile {
  readonly rounds: number
  readonly won: number
  readonly had: number
  readonly wonWith: number
  readonly couldPay: number
  readonly hadWhenPaying: number
  /** Holder rounds. Two holders in one round count twice. */
  readonly held: number
  readonly players: readonly SniperPlayer[]
  readonly maps: readonly SniperMap[]
  /** Still at their first place 20 s later, out of the rounds they were alive then. */
  readonly stay: { readonly n: number; readonly of: number }
  /** Rounds far forward, early and 20 s later. */
  readonly early: { readonly n: number; readonly of: number }
  readonly later: { readonly n: number; readonly of: number }
}

const EARLY = 1
const LATER = 2

export function sniperProfile(scout: TeamScout, gun: Gun, side: Side): SniperProfile {
  const people = new Map<string, { current: boolean; agents: Map<string, number>; rounds: number; won: number }>()
  const team = [0, 0, 0, 0]
  let rounds = 0
  let won = 0
  let held = 0
  const stay = { n: 0, of: 0 }
  const early = { n: 0, of: 0 }
  const later = { n: 0, of: 0 }
  const maps: SniperMap[] = []
  for (const [mapId, data] of Object.entries(scout.maps)) {
    const [played = 0, mapWon = 0] = data.all.rounds[side] ?? []
    rounds += played
    won += mapWon
    const totals = data.all.gunTeam[`${gun}-${side}`] ?? []
    team.forEach((_, i) => (team[i]! += totals[i] ?? 0))
    const guns = data.all.guns.filter((g) => g[0] === gun && g[1] === side)
    for (const [, , player, agent, n, w, , , alive, front, spots] of guns) {
      const name = data.players[player]!
      const row = people.get(name) ?? { current: false, agents: new Map<string, number>(), rounds: 0, won: 0 }
      row.current ||= data.current.includes(player)
      row.agents.set(agent, (row.agents.get(agent) ?? 0) + n)
      row.rounds += n
      // Only hidden under 3 maps, and a team has 4 or more here.
      row.won += w ?? 0
      people.set(name, row)
      held += n
      early.n += front[1 + EARLY]!
      early.of += alive[EARLY]!
      later.n += front[1 + LATER]!
      later.of += alive[LATER]!
      const first = spots.reduce<readonly number[] | null>((a, b) => (b[3 + EARLY]! > (a?.[3 + EARLY] ?? 1) ? b : a), null)
      if (first !== null) {
        stay.n += first[3 + LATER]!
        stay.of += alive[LATER]!
      }
    }
    const top = guns.reduce<(typeof guns)[number] | null>((a, b) => (a === null || b[4] > a[4] ? b : a), null)
    const spot = top?.[10].reduce<readonly number[] | null>((a, b) => (b[3 + EARLY]! > (a?.[3 + EARLY] ?? 1) ? b : a), null) ?? null
    maps.push({
      mapId, had: totals[0] ?? 0, rounds: played,
      player: top === null ? null : data.players[top[2]]!, agent: top?.[3] ?? null,
      place: spot === null ? null : data.places[spot[0]!]!, at: spot?.[3 + EARLY] ?? 0, of: top?.[8][EARLY] ?? 0,
    })
  }
  return {
    rounds, won, had: team[0]!, wonWith: team[1]!, couldPay: team[2]!, hadWhenPaying: team[3]!, held, stay, early, later,
    players: [...people].map(([name, p]) => ({
      name, current: p.current, rounds: p.rounds, won: p.won,
      agents: [...p.agents].sort((a, b) => b[1] - a[1]).map(([agent]) => agent),
    })).sort((a, b) => b.rounds - a.rounds),
    maps: maps.sort((a, b) => b.had - a.had),
  }
}
