import type { Gun, TeamScout } from '../../data/scout.ts'
import { gunName, pctText } from '../../data/scout.ts'
import { sniperProfile } from '../../data/sniper.ts'
import { agentName } from '../../data/tactics.ts'
import { mapName } from '../../data/teams.ts'
import type { Side } from '../../types/tactics.ts'
import { AgentPortrait } from '../tactics/AgentPortrait.tsx'
import { EvidencePill } from './ScoutReport.tsx'

const SHOWN = 3

/** The sniper on every map together, since one map alone has few rounds. */
export function SniperPanel({ scout, gun, side, mapId, onMap }: {
  readonly scout: TeamScout
  readonly gun: Gun
  readonly side: Side
  readonly mapId: string
  readonly onMap: (id: string) => void
}) {
  const p = sniperProfile(scout, gun, side)
  const name = gunName(gun)
  if (p.held === 0) return <section><h3 className="panel__title">{name} on all maps</h3><p className="tac-dim">They never held it on {side} in our data.</p></section>
  const without = p.rounds - p.had
  const moves = p.stay.of === 0 ? null : p.stay.of - p.stay.n
  return (
    <section>
      <h3 className="panel__title">{name} on all maps <EvidencePill rounds={p.held} /></h3>
      {p.players.slice(0, SHOWN).map((player) => (
        <p className="sniper-player" key={player.name}>
          <AgentPortrait agent={player.agents[0]!} size={32} />
          <span>
            <strong>{player.name}</strong>{!player.current && ' (earlier player)'} on {player.agents.map(agentName).join(', ')}
            <span className="tac-dim">Holds {player.rounds} of {p.held}. Won {pctText(player.won, player.rounds)}</span>
            <span className="scout-meter"><i style={{ width: pctText(player.rounds, p.held) }} /></span>
          </span>
          <b className="mono">{pctText(player.rounds, p.held)}</b>
        </p>
      ))}
      <dl className="scout-stats">
        <div><dt>Has it</dt><dd>{pctText(p.had, p.rounds)}</dd><dd className="tac-dim">{p.had} of {p.rounds} rounds</dd></div>
        <div><dt>Wins with it</dt><dd>{pctText(p.wonWith, p.had)}</dd><dd className="tac-dim">Without: {pctText(p.won - p.wonWith, without)}</dd></div>
        <div><dt>Away from usual spot</dt><dd>{moves === null ? '-' : pctText(moves, p.stay.of)}</dd><dd className="tac-dim">{moves === null ? 'Not enough rounds' : `${moves} of ${p.stay.of} rounds, at 20-40 s`}</dd></div>
        <div><dt>Far forward</dt><dd>{pctText(p.early.n, p.early.of)}</dd><dd className="tac-dim">early, then {pctText(p.later.n, p.later.of)} at 20-40 s</dd></div>
      </dl>
      <table className="sniper-maps">
        <thead><tr><th>Map</th><th>Has it</th><th>Most</th><th>Starts at</th></tr></thead>
        <tbody>
          {p.maps.map((m) => (
            <tr key={m.mapId} data-on={m.mapId === mapId}>
              <td><button className="tac-back" onClick={() => onMap(m.mapId)}>{mapName(m.mapId)}</button></td>
              <td>{m.had}/{m.rounds}</td>
              <td>{m.player ?? '-'}</td>
              <td>{m.place === null ? '-' : `${m.place} ${m.at}/${m.of}`}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="tac-source">Whether a shot hit is not in the data, so this shows where they go after the first 20 seconds.</p>
    </section>
  )
}
