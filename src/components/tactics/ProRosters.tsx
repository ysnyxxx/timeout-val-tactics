import { useMemo, useState } from 'react'
import { CalendarClock } from 'lucide-react'

import type { ProRoster, RosterFilter } from '../../data/proPlay.ts'
import { ALL_ROSTERS, filterRosters, teamKey } from '../../data/proPlay.ts'
import { agentName } from '../../data/tactics.ts'
import { isCloud9, LEAGUES, monthText } from '../../data/teams.ts'
import { GameIcon } from '../common/GameIcons.tsx'
import { MoreButton } from '../common/MoreButton.tsx'
import { TeamBadge } from '../common/TeamBadge.tsx'
import { WINS_HIDDEN } from '../common/sampleText.ts'
import { TeamSelect } from '../common/TeamSelect.tsx'
import { SORT_ICONS, TeamTagIcon } from '../teams/TeamIcons.tsx'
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

/** Rosters that Cloud9 and other teams played on this map, to use as your own. Closed until asked for. */
export function ProRosters(props: ProRostersProps) {
  const [open, setOpen] = useState(false)
  return (
    <section className="panel__section tac-pro-rosters">
      <MoreButton open={open} onClick={() => setOpen(!open)}><GameIcon name="combo" size={13} /> {open ? 'Close pro comps' : `Load pro comp (${props.rosters.length})`}</MoreButton>
      {open && <RosterList {...props} />}
    </section>
  )
}

function RosterList({ rosters, mapName, roster, onRoster }: ProRostersProps) {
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
    <>
      <div className="tac-chips" role="group" aria-label="Team type">
        {TAGS.map(([id, label]) => (
          <button key={id} aria-pressed={filter.tag === id} onClick={() => change({ tag: id, team: null })}><TeamTagIcon tag={id} /> {label}</button>
        ))}
      </div>
      <div className="tac-chips scout-gap" role="group" aria-label="Order">
        {SORTS.map(([id, label]) => (
          <button key={id} aria-pressed={filter.sort === id} onClick={() => change({ sort: id })}>{SORT_ICONS[id]} {label}</button>
        ))}
      </div>
      <div className="tac-pro-rosters__more">
        <select aria-label="Lowest win rate" value={filter.minRate} onChange={(event) => change({ minRate: Number(event.target.value) })}>
          {RATES.map((r) => <option key={r} value={r}>{r === 0 ? 'Any win rate' : `Wins ${r}% or more`}</option>)}
        </select>
        <button aria-pressed={filter.recentOnly} title="Played in the last 3 months of its league's data" onClick={() => change({ recentOnly: !filter.recentOnly })}>
          <CalendarClock size={13} /> Recent only
        </button>
        <TeamSelect
          label="Team" value={filter.team} anyLabel="Any team" onChange={(team) => change({ team, tag: 'all' })}
          groups={LEAGUES.map((l) => ({
            name: l.name, teams: teams.filter((t) => t.league === l.id).map((t) => ({ value: teamKey(t), name: t.name })),
          }))}
        />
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
                aria-label={`Use ${r.name}: ${r.agents.map(agentName).join(', ')}`} title={`${r.name}: ${r.agents.map(agentName).join(', ')}`}
              >
                <span className="tac-pro-rosters__team">
                  <strong className="with-badge"><TeamBadge name={r.name} /> <span>{r.name}</span></strong>
                  <em className="team-tag" data-own={isCloud9(r) || undefined}>{isCloud9(r) ? 'Cloud9 team' : 'Other team'}</em>
                </span>
                <span className="tac-lineup__agents">{r.agents.map((id) => <AgentPortrait key={id} agent={id} size={32} />)}</span>
                <span className="tac-pro-rosters__team">
                  <span>{r.won === null ? `${r.played} maps, wins hidden` : <><WinRate played={r.played} won={r.won} /> <SampleTag played={r.played} /></>}</span>
                  <span className="tac-dim">{monthText(r.to)}</span>
                </span>
              </button>
            </li>
          )
        })}
      </ol>
      {found.length > SHOWN && (
        <MoreButton open={all} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${found.length} rosters`}</MoreButton>
      )}
      <p className="tac-source">Rosters a team played 2 or more times on {mapName}. {WINS_HIDDEN} Data: GRID.</p>
    </>
  )
}
