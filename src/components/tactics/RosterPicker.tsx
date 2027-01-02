import { agentName } from '../../data/tactics.ts'
import { WINS_HIDDEN } from '../common/sampleText.ts'
import { AgentPortrait } from './AgentPortrait.tsx'
import type { Rival } from './useRival.ts'

/**
 * The rosters the team used on this map, most used first. The first one is
 * picked at the start. `others` lists the ones that are not picked.
 */
export function RosterPicker({ rival, mapName, others = false }: { readonly rival: Rival; readonly mapName: string; readonly others?: boolean }) {
  const { data, slice, side, roster, matches, setMatches, isOnce } = rival
  if (data === null) return null
  const rosters = [
    ...data.comps.map(({ agents, data: { maps, won } }, i) => ({ id: `comp-${i}`, agents, record: `${maps} maps${won === null ? '' : `, won ${won}`}` })),
    ...data.once.map((agents, i) => ({ id: `once-${i}`, agents, record: '1 map' })),
  ]
  const unseen = isOnce ? roster!.filter((id) => !slice!.uses.some((u) => u[0] === side && u[2] === id)) : []
  // Where they stood in one match would tell about that match, so the data has no place for them.
  const unplaced = isOnce ? roster!.filter((id) => !data.comps.some((c) => c.agents.includes(id)) && data.once.filter((five) => five.includes(id)).length === 1) : []
  // With one map each, no roster is used the most.
  const tag = rosters.length === 1 ? 'Only roster' : data.comps.length > 0 ? 'Most used' : null
  const listed = rosters.filter((r) => (r.id === matches) !== others)
  if (others && listed.length === 0) return null
  return (
    <>
      {others && <h3 className="panel__title">Other rosters</h3>}
      <div className="tac-rival__rosters" role="group" aria-label={others ? 'Other rosters' : 'Roster'}>
        {listed.map(({ id, agents, record }) => {
          const i = rosters.findIndex((r) => r.id === id)
          return (
            <button
              key={id} aria-pressed={matches === id} onClick={() => setMatches(id)}
              aria-label={`${agents.map(agentName).join(', ')}, ${record}${i === 0 && tag !== null ? `, ${tag.toLowerCase()}` : ''}`}
            >
              <span className="tac-lineup__agents">{agents.map((a) => <AgentPortrait key={a} agent={a} size={26} />)}</span>
              <span className="tac-rival__record">{i === 0 && tag !== null && <em className="team-tag">{tag}</em>} {record}</span>
            </button>
          )
        })}
      </div>
      {others && listed.some((r) => !r.record.includes('won')) && <p className="tac-dim">{WINS_HIDDEN}</p>}
      {isOnce && !others && <p className="tac-dim">One map is too little to judge. So this shows what these five agents do on all {data.all.maps} of the team&apos;s {mapName} maps.{unseen.length > 0 && ` Too few rounds to show skills for ${unseen.map(agentName).join(', ')}.`}{unplaced.length > 0 && ` Not placed on the map, because the team used them there only once: ${unplaced.map(agentName).join(', ')}.`}</p>}
    </>
  )
}
