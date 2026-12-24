import { useEffect, useState } from 'react'

import type { League, TeamFilter, TeamsFile, TeamSort } from '../../data/teams.ts'
import {
  ALL_TEAMS, dayText, daysText, ENOUGH_MAPS, filterTeams, isCloud9, LEAGUES, loadTeams, mapName, MIN_SAMPLE_MAPS, monthText, recentSince, winPct,
} from '../../data/teams.ts'
import type { TacticsStart } from '../tactics/TacticsView.tsx'
import { TeamBadge } from '../common/TeamBadge.tsx'
import { TeamDetail } from './TeamDetail.tsx'
import { TeamTagIcon } from './TeamIcons.tsx'
import { SampleTag, WinRate } from './WinRate.tsx'

interface TeamsViewProps {
  /** Show one of the team's line-ups on the tactics map. */
  readonly onOpenTactics: (start: TacticsStart) => void
}

const LEAGUE_CHIPS: readonly { readonly id: TeamFilter['league']; readonly name: string }[] = [{ id: 'all', name: 'All' }, ...LEAGUES]
const TAG_CHIPS: readonly (readonly [TeamFilter['tag'], string])[] = [['all', 'All'], ['cloud9', 'Cloud9'], ['other', 'Other teams']]
const RATE_CHIPS = [0, 40, 50, 60, 70] as const
const SORTS: readonly (readonly [TeamSort, string])[] = [['rate', 'Best win rate'], ['recent', 'Played last'], ['maps', 'Most maps']]

/** Pro teams, every roster they used, win rate and how they play. */
export function TeamsView({ onOpenTactics }: TeamsViewProps) {
  const [file, setFile] = useState<TeamsFile | null>(null)
  const [failed, setFailed] = useState(false)
  const [filter, setFilter] = useState<TeamFilter>(ALL_TEAMS)
  const [teamId, setTeamId] = useState<string | null>(null)

  useEffect(() => {
    let current = true
    loadTeams().then(
      (loaded) => current && setFile(loaded),
      () => current && setFailed(true),
    )
    return () => {
      current = false
    }
  }, [])

  if (file === null) {
    return (
      <div className="sandbox teams">
        <section className="panel tac-wait teams__only">
          {failed ? "Teams didn't load. Reload the page." : 'Loading teams'}
        </section>
      </div>
    )
  }

  const change = (next: Partial<TeamFilter>) => setFilter({ ...filter, ...next })
  const found = filterTeams(file.teams, filter)
  const picked = found.find((r) => r.team.id === teamId) ?? found[0]

  return (
    <div className="sandbox teams">
      <aside className="panel">
        <div className="panel__body">
          <TeamFilters file={file} filter={filter} onFilter={change} />
          <p className="tac-dim teams__count" role="status">{found.length} {found.length === 1 ? 'team' : 'teams'}</p>
          <ol className="teams__list">
            {found.map(({ team, played, won }) => (
              <li key={team.id}>
                <button aria-pressed={team === picked?.team} onClick={() => setTeamId(team.id)}>
                  <TeamBadge name={team.name} size={34} />
                  <strong>{team.name} {isCloud9(team) && <em className="team-tag" data-own>Cloud9</em>} <SampleTag played={played} /></strong>
                  <WinRate played={played} won={won} />
                  {played < MIN_SAMPLE_MAPS ? <span /> : <i className="teams__meter"><b style={{ width: `${winPct({ played, won })}%` }} /></i>}
                  <span className="tac-dim">{won}-{played - won}</span>
                  <span className="tac-dim teams__when">
                    {LEAGUES.find((l) => l.id === team.league)!.name}, last played {monthText(team.to)}
                  </span>
                </button>
              </li>
            ))}
          </ol>
          {found.length === 0 && (
            <div className="teams__empty">
              <p>No team fits these filters.</p>
              <button onClick={() => setFilter(ALL_TEAMS)}>Clear filters</button>
            </div>
          )}
        </div>
      </aside>
      <section className="panel">
        <div className="panel__body" key={picked?.team.id}>
          {picked !== undefined && <TeamDetail team={picked.team} file={file} onOpenTactics={onOpenTactics} />}
        </div>
      </section>
    </div>
  )
}

function TeamFilters({ file, filter, onFilter }: {
  readonly file: TeamsFile
  readonly filter: TeamFilter
  readonly onFilter: (change: Partial<TeamFilter>) => void
}) {
  const { league, scope } = filter
  const inLeague = (id: string) => league === 'all' || id === league
  const maps = [...new Set(file.teams.filter((t) => inLeague(t.league)).flatMap((t) => t.maps.map((m) => m.map)))].sort()
  const runs = file.leagues.map((run, id) => ({ ...run, id })).filter((run) => inLeague(run.league)).reverse()
  const run = scope !== null && 'run' in scope ? file.leagues[scope.run] : undefined
  const since = (id: League) => monthText(recentSince(file.teams, id))
  return (
    <section className="panel__section teams__filters">
      <input
        type="search" placeholder="Find a team" aria-label="Find a team" value={filter.search}
        onChange={(event) => onFilter({ search: event.target.value })}
      />
      <h3 className="panel__title">Teams</h3>
      <div className="tac-chips" role="group" aria-label="Teams">
        {TAG_CHIPS.map(([id, name]) => (
          // Cloud9 has one team in each league, so show both.
          <button
            key={id} aria-pressed={filter.tag === id}
            onClick={() => onFilter(id === 'cloud9' ? { tag: id, league: 'all', scope: null } : { tag: id })}
          >
            <TeamTagIcon tag={id} /> {name}
          </button>
        ))}
      </div>
      <h3 className="panel__title">League</h3>
      <div className="tac-chips" role="group" aria-label="League">
        {LEAGUE_CHIPS.map((l) => (
          <button key={l.id} aria-pressed={league === l.id} onClick={() => onFilter({ league: l.id, scope: null })}>{l.name}</button>
        ))}
      </div>
      <label>
        Count wins in
        <select
          value={scope === null ? '' : 'map' in scope ? `map:${scope.map}` : `run:${scope.run}`}
          onChange={(event) => {
            const [kind, id] = event.target.value.split(':')
            onFilter({ scope: kind === 'map' ? { map: id! } : kind === 'run' ? { run: Number(id) } : null })
          }}
        >
          <option value="">All maps and leagues</option>
          <optgroup label="One map">
            {maps.map((m) => <option key={m} value={`map:${m}`}>{mapName(m)}</option>)}
          </optgroup>
          {LEAGUES.filter((l) => inLeague(l.id)).map((l) => (
            <optgroup key={l.id} label={`One league: ${l.name}`}>
              {runs.filter((r) => r.league === l.id).map((r) => <option key={r.id} value={`run:${r.id}`}>{r.name}</option>)}
            </optgroup>
          ))}
        </select>
      </label>
      {run !== undefined && <p className="tac-dim">Played {daysText(run)}. {run.teams} teams, {run.played} maps.</p>}
      <h3 className="panel__title">Win rate</h3>
      <div className="tac-chips" role="group" aria-label="Win rate">
        {RATE_CHIPS.map((rate) => (
          <button key={rate} aria-pressed={filter.minRate === rate} onClick={() => onFilter({ minRate: rate })}>
            {rate === 0 ? 'Any' : `${rate}%+`}
          </button>
        ))}
      </div>
      <label>
        Sort by
        <select value={filter.sort} onChange={(event) => onFilter({ sort: event.target.value as TeamSort })}>
          {SORTS.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
      <label
        className="teams__check"
        title={`Played since ${since('vct')} in VCT, or since ${since('gc')} in Game Changers`}
      >
        <input type="checkbox" checked={filter.recentOnly} onChange={(event) => onFilter({ recentOnly: event.target.checked })} />
        Recent rosters only
      </label>
      {filter.recentOnly && (
        <p className="tac-dim">
          {LEAGUES.filter((l) => inLeague(l.id)).map((l) => `${l.name}: played since ${since(l.id)}.`).join(' ')}
        </p>
      )}
      <label className="teams__check">
        <input type="checkbox" checked={filter.fewMaps} onChange={(event) => onFilter({ fewMaps: event.target.checked })} />
        Show teams with under {ENOUGH_MAPS} maps
      </label>
      <details className="teams__dates">
        <summary>When each league was played ({runs.length})</summary>
        <table>
          <thead><tr><th>League</th><th>First day</th><th>Last day</th></tr></thead>
          <tbody>
            {runs.map((r) => (
              <tr key={r.id}>
                <td>{r.name}{league === 'all' && r.league === 'gc' && ' (GC)'}</td>
                <td>{dayText(r.from)}</td>
                <td>{dayText(r.to)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  )
}
