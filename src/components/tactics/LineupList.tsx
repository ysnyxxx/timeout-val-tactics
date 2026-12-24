import { agentName, ROSTER_SIZE } from '../../data/tactics.ts'
import type { Lineup, ProPlay } from '../../data/proPlay.ts'
import { lineupOf, winPct } from '../../data/proPlay.ts'
import { SampleCountBadge } from '../common/SampleBadges.tsx'
import { TeamBadge } from '../common/TeamBadge.tsx'
import { AgentPortrait } from './AgentPortrait.tsx'

const TEAMS_SHOWN = 3

interface LineupListProps {
  readonly play: ProPlay
  readonly mapName: string
  readonly roster: readonly string[]
  readonly onRoster: (roster: readonly string[]) => void
}

function Teams({ teams }: Pick<Lineup, 'teams'>) {
  const row = (t: Lineup['teams'][number]) => (
    <li key={t.name}><span className="with-badge"><TeamBadge name={t.name} size={20} /> {t.name}</span> <span className="mono">{t.won} of {t.played} won</span></li>
  )
  return (
    <>
      <ul className="tac-lineup__teams">{teams.slice(0, TEAMS_SHOWN).map(row)}</ul>
      {teams.length > TEAMS_SHOWN && (
        <details>
          <summary>{teams.length - TEAMS_SHOWN} more {teams.length === TEAMS_SHOWN + 1 ? 'team' : 'teams'}</summary>
          <ul className="tac-lineup__teams">{teams.slice(TEAMS_SHOWN).map(row)}</ul>
        </details>
      )}
    </>
  )
}

/** The five-agent teams pros play on this map, with win rate and who played them. */
export function LineupList({ play, mapName, roster, onRoster }: LineupListProps) {
  const own = lineupOf(play, roster)
  return (
    <section aria-label="Pro rosters">
      <h2 className="tac-heading">Pro rosters on {mapName}</h2>
      <p className="tac-dim">
        {own !== null
          ? `Your team won ${winPct(own)}% of ${own.played} pro maps.`
          : roster.length === ROSTER_SIZE
            ? 'Pros rarely play your team on this map.'
            : 'Click a roster to use it as your team.'}
      </p>
      <ol className="tac-lineups">
        {play.lineups.map((l) => (
          <li key={l.agents.join()} className="tac-lineup" data-on={l === own}>
            <button
              aria-pressed={l === own} title="Use as your team"
              aria-label={`Use ${l.agents.map(agentName).join(', ')}`}
              onClick={() => onRoster(l.agents)}
            >
              <span className="tac-lineup__agents">
                {l.agents.map((id) => <AgentPortrait key={id} agent={id} size={36} />)}
              </span>
              <span className="tac-lineup__win"><b className="mono">{winPct(l)}%</b> wins <SampleCountBadge n={l.played} of="maps" /></span>
            </button>
            <p className="tac-dim">{l.agents.map(agentName).join(', ')}</p>
            <p>Won {l.won} of {l.played} maps, by {l.teams.length} {l.teams.length === 1 ? 'team' : 'teams'}:</p>
            <Teams teams={l.teams} />
          </li>
        ))}
      </ol>
      <p className="tac-source">
        Rosters played 5 or more times, from {play.maps} pro maps on {mapName}. With few maps, the win rate says little. Data: GRID.
      </p>
    </section>
  )
}
