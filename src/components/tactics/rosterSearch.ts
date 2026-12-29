import type { ProRoster } from '../../data/proPlay.ts'
import { agentName } from '../../data/tactics.ts'

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** Rosters where every word is in the team's name or in the name of one of its agents, so "sova omen" finds both together. */
export function searchRosters(rosters: readonly ProRoster[], query: string): readonly ProRoster[] {
  const words = plain(query).split(/\s+/).filter((word) => word !== '')
  if (words.length === 0) return rosters
  return rosters.filter((r) => {
    const names = [r.name, ...r.agents.map(agentName)].map(plain)
    return words.every((word) => names.some((name) => name.includes(word)))
  })
}
