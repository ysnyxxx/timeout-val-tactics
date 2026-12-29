import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { CalendarClock } from 'lucide-react'

import type { ProRoster, RosterFilter } from '../../data/proPlay.ts'
import { ALL_ROSTERS, filterRosters, teamKey } from '../../data/proPlay.ts'
import { agentName } from '../../data/tactics.ts'
import { isCloud9, monthText } from '../../data/teams.ts'
import { GameIcon } from '../common/GameIcons.tsx'
import { Modal } from '../common/Modal.tsx'
import { MoreButton } from '../common/MoreButton.tsx'
import { TeamBadge } from '../common/TeamBadge.tsx'
import { TeamTagIcon } from '../teams/TeamIcons.tsx'
import { SampleTag, WinRate } from '../teams/WinRate.tsx'
import { AgentPortrait } from './AgentPortrait.tsx'
import { searchRosters } from './rosterSearch.ts'

const TAGS: readonly (readonly [RosterFilter['tag'], string])[] = [['all', 'All'], ['cloud9', 'Cloud9'], ['other', 'Other teams']]
const SORTS: readonly (readonly [RosterFilter['sort'], string])[] = [['rate', 'Best win rate'], ['recent', 'Most recent'], ['maps', 'Most used']]
const RATES = [0, 40, 50, 60, 70] as const
const SHOWN = 20

interface ProRostersProps {
  readonly rosters: readonly ProRoster[]
  readonly mapName: string
  /** The user's team now. */
  readonly roster: readonly string[]
  readonly onRoster: (roster: readonly string[]) => void
  readonly onClose: () => void
}

/** Rosters that Cloud9 and other teams played on this map. A click uses one as your own. */
export function ProRosters({ rosters, mapName, roster, onRoster, onClose }: ProRostersProps) {
  const [filter, setFilter] = useState<RosterFilter>(ALL_ROSTERS)
  const [query, setQuery] = useState('')
  const [all, setAll] = useState(false)
  const found = useMemo(() => searchRosters(filterRosters(rosters, filter), query), [rosters, filter, query])
  const change = (next: Partial<RosterFilter>) => {
    setFilter({ ...filter, ...next })
    setAll(false)
  }
  const own = [...roster].sort().join()

  return createPortal(
    <Modal title={`Pro comps on ${mapName}`} icon={<GameIcon name="combo" size={17} />} onClose={onClose}>
      <div className="tac-pick tac-pick--comps">
        <input
          type="search" placeholder="Find a team or agents, like sova omen" aria-label="Find a team or agents" autoComplete="off"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
            setAll(false)
          }}
        />
        <div className="tac-pick__bar">
          <div className="tac-chips" role="group" aria-label="Team type">
            {TAGS.map(([id, label]) => (
              <button key={id} aria-pressed={filter.tag === id} onClick={() => change({ tag: id })}><TeamTagIcon tag={id} /> {label}</button>
            ))}
            <button aria-pressed={filter.recentOnly} title="Played in the last 3 months of its league's data" onClick={() => change({ recentOnly: !filter.recentOnly })}>
              <CalendarClock size={13} /> Recent only
            </button>
          </div>
          <select aria-label="Lowest win rate" value={filter.minRate} onChange={(event) => change({ minRate: Number(event.target.value) })}>
            {RATES.map((r) => <option key={r} value={r}>{r === 0 ? 'Any win rate' : `Wins ${r}% or more`}</option>)}
          </select>
          <select aria-label="Order" value={filter.sort} onChange={(event) => change({ sort: event.target.value as RosterFilter['sort'] })}>
            {SORTS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </div>
        <div className="tac-pick__list">
          {found.length === 0 && (
            <p className="tac-dim">
              {filter.tag === 'cloud9' && !rosters.some(isCloud9) ? `Cloud9 has no roster with 2 or more maps on ${mapName}.` : 'No comp fits. Try another search or fewer filters.'}
            </p>
          )}
          <ul>
            {(all ? found : found.slice(0, SHOWN)).map((r) => {
              const key = r.agents.join()
              const names = r.agents.map(agentName).join(', ')
              return (
                <li key={`${teamKey(r)}-${r.to}-${key}`}>
                  <button
                    aria-pressed={key === own} aria-label={`Use ${r.name}: ${names}`} title={names}
                    onClick={() => {
                      onRoster(r.agents)
                      onClose()
                    }}
                  >
                    <span className="tac-pick__row">
                      <strong className="with-badge"><TeamBadge name={r.name} /> {r.name}</strong>
                      <em className="team-tag" data-own={isCloud9(r) || undefined}>{isCloud9(r) ? 'Cloud9 team' : 'Other team'}</em>
                    </span>
                    <span className="tac-lineup__agents">{r.agents.map((id) => <AgentPortrait key={id} agent={id} size={32} />)}</span>
                    <span className="tac-pick__row">
                      <span>{r.won === null ? `${r.played} maps, wins hidden` : <><WinRate played={r.played} won={r.won} /> <SampleTag played={r.played} /></>}</span>
                      <span className="tac-dim">{monthText(r.to)}</span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
          {found.length > SHOWN && (
            <MoreButton open={all} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${found.length} comps`}</MoreButton>
          )}
        </div>
        <p className="tac-source">Comps played on 2 or more maps. Wins need 3 or more (data license). Data: GRID.</p>
      </div>
    </Modal>,
    document.body,
  )
}
