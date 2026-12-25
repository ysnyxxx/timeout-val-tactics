import { Map as MapIcon } from 'lucide-react'

import { agentName, clock, TACTIC_MAPS } from '../../data/tactics.ts'
import type { League, Team, TeamsFile } from '../../data/teams.ts'
import {
  daysText, isCloud9, LEAGUES, mapName, monthsText, monthText, STYLE_ROWS, traitTexts,
} from '../../data/teams.ts'
import { fromText } from '../common/sampleText.ts'
import { TeamBadge } from '../common/TeamBadge.tsx'
import { AgentPortrait } from '../tactics/AgentPortrait.tsx'
import type { TacticsStart } from '../tactics/TacticsView.tsx'
import { TeamRosters } from './TeamRosters.tsx'
import { SampleTag, WinRate } from './WinRate.tsx'

/** One team: rosters, leagues, how they play and their maps. */
export function TeamDetail({ team, file, onOpenTactics }: {
  readonly team: Team
  readonly file: TeamsFile
  /** Show one of the team's line-ups on the tactics map. */
  readonly onOpenTactics: (start: TacticsStart) => void
}) {
  const league = team.league as League
  const leagueName = LEAGUES.find((l) => l.id === league)!.name
  const traits = traitTexts(team)
  const withTactics = new Set(TACTIC_MAPS.filter((m) => m.load !== null).map((m) => m.id))
  return (
    <div className="team">
      <header className="team__head">
        <TeamBadge name={team.name} size={52} />
        <div>
          <h2>
            {team.name} <em className="team-tag" data-own={isCloud9(team) || undefined}>{isCloud9(team) ? 'Cloud9 team' : 'Other team'}</em> <SampleTag played={team.played} />
          </h2>
          <p className="tac-dim">{leagueName}, {monthsText(team.from, team.to)}</p>
        </div>
        <p className="team__rate"><WinRate {...team} /> <span>Maps won: {team.won} won, {team.played - team.won} lost</span></p>
      </header>

      <TeamRosters team={team} leagues={file.leagues} />

      <section>
        <h3 className="panel__title">Leagues they played</h3>
        <ul className="team__leagues">
          {[...team.leagues].reverse().map(({ id, played, won }) => (
            <li key={id}>
              <strong>{file.leagues[id]!.name} <SampleTag played={played} /></strong>
              <span className="tac-dim">{daysText(file.leagues[id]!)}</span>
              <span>
                <WinRate played={played} won={won ?? 0} /> <span className="tac-dim">· {won}-{played - (won ?? 0)}</span>
              </span>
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
                    <span className="tac-dim">{fromText(value.n)}</span>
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
              <strong>{mapName(m.map)} <SampleTag played={m.played} /></strong>
              <span><WinRate {...m} /> <span className="tac-dim">· {m.won}-{m.played - m.won}</span></span>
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
        Data: real matches from GRID, for the hackathon. Win rates count maps, not matches: n is how many. Rosters may have changed
        since {monthText(team.to)}. How they play comes from {team.styleRounds} rounds. Average = all {leagueName} teams here.
      </p>
    </div>
  )
}
