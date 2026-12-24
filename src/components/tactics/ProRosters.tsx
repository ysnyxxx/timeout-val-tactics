import { useMemo, useState } from 'react'

import type { ProRoster, RosterFilter } from '../../data/proPlay.ts'
import { ALL_ROSTERS, filterRosters, teamKey } from '../../data/proPlay.ts'
import { agentName } from '../../data/tactics.ts'
import { isCloud9, LEAGUES, monthText } from '../../data/teams.ts'
import { GameIcon } from '../common/GameIcons.tsx'
import { SampleTag, WinRate } from '../teams/WinRate.tsx'
import { AgentPortrait } from './AgentPortrait.tsx'

const TAGS: readonly (readonly [RosterFilter['tag'], string])[] = [['all', 'All'], ['cloud9', 'Cloud9'], ['other', 'Other teams']]
const SORTS: readonly (readonly [RosterFilter['sort'], string])[] = [['rate', 'Best win rate'], ['recent', 'Most recent'], ['maps', 'Most used']]
const RATES = [0, 40, 50, 60, 70] as const
const SHOWN = 5

interface ProRostersProps {
  readonly rosters: readonly ProRoster[]
  readonly mapName: string
  /** The user's team now. */
  readonly roster: readonly string[]
  readonly onRoster: (roster: readonly string[]) => void
}

/** Rosters that Cloud9 and other teams played on this map, to use as your own. */
export function ProRosters({ rosters, mapName, roster, onRoster }: ProRostersProps) {
  const [filter, setFilter] = useState<RosterFilter>(ALL_ROSTERS)
  const [all, setAll] = useState(false)
  const found = useMemo(() => filterRosters(rosters, filter), [rosters, filter])
  const change = (next: Partial<RosterFilter>) => {
    setFilter({ ...filter, ...next })
    setAll(false)
  }
  const teams = useMemo(
    () => [...new Map(rosters.map((r) => [teamKey(r), r])).values()].sort((a, b) => a.name.localeCompare(b.name)),
    [rosters],
  )
  const own = [...roster].sort().join()

  return (
    <section className="panel__section tac-pro-rosters">
      <h3 className="panel__title"><GameIcon name="combo" size={13} /> Use a pro roster</h3>
      <div className="tac-chips" role="group" aria-label="Team type">
        {TAGS.map(([id, label]) => (
          <button key={id} aria-pressed={filter.tag === id} onClick={() => change({ tag: id, team: null })}>{label}</button>
        ))}
      </div>
      <div className="tac-chips scout-gap" role="group" aria-label="Order">
        {SORTS.map(([id, label]) => (
          <button key={id} aria-pressed={filter.sort === id} onClick={() => change({ sort: id })}>{label}</button>
        ))}
      </div>
      <div className="tac-pro-rosters__more">
        <select aria-label="Lowest win rate" value={filter.minRate} onChange={(event) => change({ minRate: Number(event.target.value) })}>
          {RATES.map((r) => <option key={r} value={r}>{r === 0 ? 'Any win rate' : `Wins ${r}% or more`}</option>)}
        </select>
        <select aria-label="Team" value={filter.team ?? ''} onChange={(event) => change({ team: event.target.value === '' ? null : event.target.value, tag: 'all' })}>
          <option value="">Any team</option>
          {teams.map((t) => {
            const twice = teams.some((o) => o !== t && o.name === t.name)
            return <option key={teamKey(t)} value={teamKey(t)}>{t.name}{twice && ` (${LEAGUES.find((l) => l.id === t.league)?.name})`}</option>
          })}
        </select>
        <button aria-pressed={filter.recentOnly} title="Played in the last 3 months of its league's data" onClick={() => change({ recentOnly: !filter.recentOnly })}>
          Recent only
        </button>
      </div>
      {found.length === 0 && (
        <p className="tac-dim">
          {filter.tag === 'cloud9' && !rosters.some(isCloud9) ? `Cloud9 has no roster with 2 or more maps on ${mapName}.` : 'No roster fits. Try fewer filters.'}
        </p>
      )}
      <ol>
        {(all ? found : found.slice(0, SHOWN)).map((r) => {
          const key = r.agents.join()
          return (
            <li key={`${teamKey(r)}-${r.to}-${key}`}>
              <button
                aria-pressed={key === own} onClick={() => onRoster(r.agents)}
                aria-label={`Use ${r.name}: ${r.agents.map(agentName).join(', ')}`} title={r.agents.map(agentName).join(', ')}
              >
                <span className="tac-pro-rosters__team">
                  <strong>{r.name}</strong>
                  <em className="team-tag" data-own={isCloud9(r) || undefined}>{isCloud9(r) ? 'Cloud9 team' : 'Other team'}</em>
                </span>
                <span className="tac-lineup__agents">{r.agents.map((id) => <AgentPortrait key={id} agent={id} size={32} />)}</span>
                <span className="tac-pro-rosters__team">
                  <span><WinRate played={r.played} won={r.won ?? 0} /> <SampleTag played={r.played} /></span>
                  <span className="tac-dim">{monthText(r.to)}</span>
                </span>
              </button>
            </li>
          )
        })}
      </ol>
      {found.length > SHOWN && (
        <button className="tac-link" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${found.length} rosters`}</button>
      )}
      <p className="tac-source">Rosters a team played 2 or more times on {mapName}. n = maps. Data: GRID.</p>
    </section>
  )
}
