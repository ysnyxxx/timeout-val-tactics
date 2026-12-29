import { describe, expect, it } from 'vitest'

import { AGENT_SKILLS } from '../../../data/agentSkills.ts'
import type { ProRoster } from '../../../data/proPlay.ts'
import { AGENT_ROLES, ROLES } from '../agentRoles.ts'
import { searchRosters } from '../rosterSearch.ts'

const roster = (name: string, ...agents: string[]): ProRoster => ({ name, league: 'vct', agents, played: 5, won: 3, to: '2025-08' })

describe('AGENT_ROLES', () => {
  it('has a role for every agent that can be picked, and no other agent', () => {
    expect(Object.keys(AGENT_ROLES).sort()).toEqual(Object.keys(AGENT_SKILLS).sort())
  })

  it('leaves no role filter empty', () => {
    for (const [role] of ROLES) expect(Object.values(AGENT_ROLES)).toContain(role)
  })
})

describe('searchRosters', () => {
  const all = [roster('Leviatán Esports', 'cypher', 'sova'), roster('Cloud9', 'kay/o', 'omen'), roster('GIANTX', 'omen', 'sova')]
  const names = (query: string) => searchRosters(all, query).map((r) => r.name)

  it('finds a team without its accents or capitals', () => {
    expect(names('leviatan')).toEqual(['Leviatán Esports'])
  })

  it('finds an agent, and only rosters with every word', () => {
    expect(names('sova')).toEqual(['Leviatán Esports', 'GIANTX'])
    expect(names('sova omen')).toEqual(['GIANTX'])
    expect(names('kay/o')).toEqual(['Cloud9'])
  })

  it('keeps all for an empty search and none for an unknown word', () => {
    expect(names('  ')).toHaveLength(3)
    expect(names('nobody')).toEqual([])
  })
})
