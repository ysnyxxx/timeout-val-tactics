import { useEffect, useState } from 'react'
import { Map as MapIcon } from 'lucide-react'

import { agentName, clock, TACTIC_MAPS } from '../../data/tactics.ts'
import type { League, Team, TeamsFile } from '../../data/teams.ts'
import {
  LEAGUES, loadTeams, mapName, monthText, rankTeams, STYLE_ROWS, traitTexts, winPct,
} from '../../data/teams.ts'
import { AgentPortrait } from '../tactics/AgentPortrait.tsx'
import type { TacticsStart } from '../tactics/TacticsView.tsx'

interface TeamsViewProps {
  /** Show one of the team's line-ups on the tactics map. */
  readonly onOpenTactics: (start: TacticsStart) => void
}

/** Pro teams, their players, win rate and how they play. */
export function TeamsView({ onOpenTactics }: TeamsViewProps) {
  const [file, setFile] = useState<TeamsFile | null>(null)
  const [failed, setFailed] = useState(false)
  const [league, setLeague] = useState<League>('vct')
  const [map, setMap] = useState<string | null>(null)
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

  const maps = [...new Set(file.teams.filter((t) => t.league === league).flatMap((t) => t.maps.map((m) => m.map)))].sort()
  const ranked = rankTeams(file.teams, league, map)
  const picked = ranked.find((r) => r.team.id === teamId) ?? ranked[0]

  return (
    <div className="sandbox teams">
      <aside className="panel">
        <div className="panel__body">
          <section className="panel__section">
            <h3 className="panel__title">League</h3>
            <div className="tac-chips">
              {LEAGUES.map((l) => (
                <button
                  key={l.id} aria-pressed={league === l.id}
                  onClick={() => {
                    setLeague(l.id)
                    setMap(null)
                    setTeamId(null)
                  }}
                >
                  {l.name}
                </button>
              ))}
            </div>
            <label className="teams__map">
              Win rate on
              <select value={map ?? ''} onChange={(event) => setMap(event.target.value || null)}>
                <option value="">All maps</option>
                {maps.map((m) => <option key={m} value={m}>{mapName(m)}</option>)}
              </select>
            </label>
          </section>
          <ol className="teams__list">
            {ranked.map(({ team, played, won }) => (
              <li key={team.id}>
                <button aria-pressed={team === picked?.team} onClick={() => setTeamId(team.id)}>
                  <strong>{team.name}</strong>
                  <b className="mono">{winPct({ played, won })}%</b>
                  <i className="teams__meter"><b style={{ width: `${winPct({ played, won })}%` }} /></i>
                  <span className="tac-dim">{won}-{played - won}</span>
                </button>
              </li>
            ))}
          </ol>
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

function TeamDetail({ team, file, onOpenTactics }: TeamsViewProps & { readonly team: Team; readonly file: TeamsFile }) {
  const league = team.league as League
  const traits = traitTexts(team)
  const withTactics = new Set(TACTIC_MAPS.filter((m) => m.load !== null).map((m) => m.id))
  return (
    <div className="team">
      <header className="team__head">
        <div>
          <h2>{team.name}</h2>
          <p className="tac-dim">
            {LEAGUES.find((l) => l.id === league)!.name} · {monthText(team.from)}
            {team.from !== team.to && ` to ${monthText(team.to)}`}
          </p>
        </div>
        <p className="team__rate"><b>{winPct(team)}%</b> maps won <span>{team.won} won, {team.played - team.won} lost</span></p>
      </header>

      <section>
        <h3 className="panel__title">Roster in {monthText(team.to)}</h3>
        <ul className="team__roster">
          {team.roster.map((player) => (
            <li key={player.name}>
              <AgentPortrait agent={player.agents[0]!} size={52} />
              <div>
                <strong>{player.name}</strong>
                <span className="tac-dim">{player.agents.map(agentName).join(', ')}</span>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h3 className="panel__title">How they play</h3>
        <ul className="team__traits">
          {traits.map(({ text, kind }) => <li key={text} data-kind={kind}>{text}</li>)}
          {traits.length === 0 && <li>Close to average in everything</li>}
          {team.plantAt !== null && <li>Usual plant: {clock(team.plantAt)} left</li>}
        </ul>
        <div className="team__style">
          {STYLE_ROWS.map(({ id, label, hint }) => {
            const value = team.style[id]
            const average = file.average[id][league]
            return (
              <div key={id} title={hint}>
                <span>{label}</span>
                {value === undefined ? <span className="tac-dim team__none">Not enough rounds</span> : (
                  <>
                    <i className="teams__meter">
                      <b style={{ width: `${value.pct}%` }} />
                      <u style={{ left: `${average}%` }} />
                    </i>
                    <b className="mono">{value.pct}%</b>
                    <span className="tac-dim">avg {average}%</span>
                  </>
                )}
              </div>
            )
          })}
        </div>
      </section>

      <section>
        <h3 className="panel__title">Maps and usual agents</h3>
        <div className="team__maps">
          {team.maps.map((m) => (
            <div key={m.map}>
              <strong>{mapName(m.map)}</strong>
              <span><b className="mono">{winPct(m)}%</b> <span className="tac-dim">{m.won}-{m.played - m.won}</span></span>
              <span className="team__comp" title={m.comp.map(agentName).join(', ')}>
                {m.comp.map((a) => <AgentPortrait key={a} agent={a} size={32} />)}
                <span className="visually-hidden">{m.comp.map(agentName).join(', ')}</span>
              </span>
              <span className="tac-dim">Used {m.compPlayed}x, won {m.compWon}</span>
              {withTactics.has(m.map) ? (
                <button onClick={() => onOpenTactics({ mapId: m.map, roster: m.comp })}>
                  <MapIcon size={13} /> Show tactics
                </button>
              ) : <span />}
            </div>
          ))}
        </div>
      </section>

      <p className="tac-source">
        Data: GRID. Players may have changed since {monthText(team.to)}. How they play comes from {team.styleRounds} rounds
        on {file.styleMaps.map(mapName).join(', ')}. Average = the {LEAGUES.find((l) => l.id === league)!.name} teams listed here.
      </p>
    </div>
  )
}
