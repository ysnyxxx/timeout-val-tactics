import { agentName } from '../../data/tactics.ts'
import { GameIcon } from '../common/GameIcons.tsx'
import { AgentPortrait } from './AgentPortrait.tsx'
import type { Rival } from './useRival.ts'

const record = ({ maps, won }: { readonly maps: number; readonly won: number | null }) => `${maps} maps${won === null ? '' : `, won ${won}`}`

/** Which five agents of the team to look at. The most used one is picked first. */
export function RosterPicker({ rival, mapName }: { readonly rival: Rival; readonly mapName: string }) {
  const { data, matches, setMatches } = rival
  if (data === null) return null
  // One roster on every map: all maps together would be the same thing.
  const always = data.comps[0]?.data.maps === data.all.maps
  return (
    <>
      <div className="tac-rival__rosters" role="group" aria-label="Roster">
        {data.comps.map((c, i) => (
          <button
            key={c.agents.join()} aria-pressed={matches === `comp-${i}`} onClick={() => setMatches(`comp-${i}`)}
            aria-label={`${c.agents.map(agentName).join(', ')}, ${record(c.data)}${i === 0 ? ', most used' : ''}`}
          >
            <span className="tac-lineup__agents">{c.agents.map((a) => <AgentPortrait key={a} agent={a} size={26} />)}</span>
            <span className="tac-rival__record">{i === 0 && <em className="team-tag">{always ? 'Only roster' : 'Most used'}</em>} {record(c.data)}</span>
          </button>
        ))}
        {!always && (
          <button aria-pressed={matches === 'all'} onClick={() => setMatches('all')}>
            <span className="with-badge"><GameIcon name="combo" size={16} /> All rosters mixed</span> <span>{record(data.all)}</span>
          </button>
        )}
      </div>
      {data.comps.length === 0 && <p className="tac-dim">They never used the same five agents twice on {mapName}, so this mixes all their rosters.</p>}
      {data.comps.length > 0 && matches === 'all' && <p className="tac-dim">This mixes rosters, so agents can change from phase to phase.</p>}
    </>
  )
}
