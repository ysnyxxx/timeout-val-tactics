import { useState } from 'react'

import { agentName } from '../../data/tactics.ts'
import type { Roster, RosterSort, Tally, Team, TeamsFile } from '../../data/teams.ts'
import { daysText, mapName, monthsText, sortRosters } from '../../data/teams.ts'
import { LOW_SAMPLE_THRESHOLD } from '../../types/tactics.ts'
import { WINS_HIDDEN } from '../common/sampleText.ts'
import { TeamBadge } from '../common/TeamBadge.tsx'
import { AgentPortrait } from '../tactics/AgentPortrait.tsx'
import { SORT_ICONS } from './TeamIcons.tsx'
import { SampleTag, WinRate } from './WinRate.tsx'

const SORTS: readonly (readonly [RosterSort, string])[] = [['used', 'Most used'], ['rate', 'Best win rate'], ['recent', 'Most recent']]

/** Every five players a team used, with where, against whom and how they did. */
export function TeamRosters({ team, leagues }: { readonly team: Team; readonly leagues: TeamsFile['leagues'] }) {
  const [sort, setSort] = useState<RosterSort>('used')
  const rosters = sortRosters(team.rosters, sort)
  const mostUsed = team.rosters[0]!
  return (
    <section>
      <div className="team__bar">
        <h3 className="panel__title">{team.rosters.length === 1 ? 'Only one roster used' : `All ${team.rosters.length} rosters they used`}</h3>
        {team.rosters.length > 1 && (
          <div className="tac-chips" role="group" aria-label="Sort rosters">
            {SORTS.map(([id, name]) => (
              <button key={id} aria-pressed={sort === id} onClick={() => setSort(id)}>{SORT_ICONS[id]} {name}</button>
            ))}
          </div>
        )}
      </div>
      {sort === 'rate' && rosters.some((r) => r.played < LOW_SAMPLE_THRESHOLD) && (
        <p className="tac-dim team__hint">Rosters with under {LOW_SAMPLE_THRESHOLD} maps come last.</p>
      )}
      {rosters.some((r) => r.won === null) && <p className="tac-dim team__hint">{WINS_HIDDEN}</p>}
      <div className="team__rosters">
        {rosters.map((roster, i) => (
          <details key={`${sort} ${roster.players.map((p) => p.name).join()}`} open={i === 0}>
            <summary>
              <span className="roster__names">
                <strong>{roster.players.map((p) => p.name).join(', ')}</strong>
                {roster === mostUsed && <em className="team-tag">Most used</em>}
                {roster.latest && <em className="team-tag">Latest</em>}
                <SampleTag played={roster.played} />
              </span>
              <span className="tac-dim">
                Used on {roster.played} of {team.played} maps, {monthsText(roster.from, roster.to)}
              </span>
              <span className="roster__rate">
                {roster.won === null ? <span className="tac-dim">Wins hidden</span> : (
                  <><WinRate played={roster.played} won={roster.won} /> <span className="tac-dim">· {roster.won} won, {roster.played - roster.won} lost</span></>
                )}
              </span>
            </summary>
            <RosterDetail roster={roster} leagues={leagues} />
          </details>
        ))}
      </div>
    </section>
  )
}

function RosterDetail({ roster, leagues }: { readonly roster: Roster; readonly leagues: TeamsFile['leagues'] }) {
  return (
    <div className="roster">
      <ul className="team__roster">
        {roster.players.map((player) => (
          <li key={player.name}>
            <AgentPortrait agent={player.agents[0]!} size={52} />
            <div>
              <strong>{player.name}</strong>
              <span className="tac-dim">{player.agents.map(agentName).join(', ')}</span>
            </div>
          </li>
        ))}
      </ul>
      <div className="roster__split">
        <Records title="Maps" rows={roster.maps} name={mapName} />
        <Records title="Played against" rows={roster.opponents} badges name={(id) => roster.opponents.find((o) => o.id === id)!.name} />
        <Records title="Leagues" rows={roster.leagues} name={(id) => leagues[id]!.name} hint={(id) => daysText(leagues[id]!)} />
      </div>
    </div>
  )
}

function Records<Id extends string | number>({ title, rows, name, hint, badges = false }: {
  readonly title: string
  readonly rows: readonly Tally<Id>[]
  readonly name: (id: Id) => string
  readonly hint?: (id: Id) => string
  /** The rows are teams. */
  readonly badges?: boolean
}) {
  return (
    <table className="records">
      <thead>
        <tr><th>{title}</th><th>Won</th><th>Lost</th><th>Win rate</th></tr>
      </thead>
      <tbody>
        {rows.map(({ id, played, won }) => (
          <tr key={id}>
            <th scope="row">{badges && <TeamBadge name={name(id)} size={20} />} {name(id)} {won !== null && <SampleTag played={played} />}{hint !== undefined && <span className="tac-dim">{hint(id)}</span>}</th>
            {won === null ? <td colSpan={3} className="tac-dim">{played} {played === 1 ? 'map' : 'maps'}</td> : (
              <>
                <td>{won}</td>
                <td>{played - won}</td>
                <td><WinRate played={played} won={won} /></td>
              </>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
