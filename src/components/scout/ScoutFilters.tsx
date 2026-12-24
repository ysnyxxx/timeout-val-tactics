import type { Side } from '../../types/tactics.ts'
import type { ScoutFilter, ScoutTeam, Slice, TeamMapScout } from '../../data/scout.ts'
import { GROUPS, groupOf, GUNS, isGun, isOwnTeam, SCOUT_TEAMS, WINDOWS } from '../../data/scout.ts'
import { abilityName, agentName } from '../../data/tactics.ts'
import { LEAGUES, mapName } from '../../data/teams.ts'
import { GameIcon } from '../common/GameIcons.tsx'
import { AbilityIcon } from '../tactics/AbilityIcon.tsx'
import { AgentPortrait } from '../tactics/AgentPortrait.tsx'

interface ScoutFiltersProps {
  readonly team: ScoutTeam
  readonly onTeam: (id: string) => void
  readonly mapId: string
  readonly onMap: (id: string) => void
  readonly data: TeamMapScout
  readonly slice: Slice
  /** 'all', 'patch-0' or 'comp-0'. */
  readonly matches: string
  readonly onMatches: (id: string) => void
  readonly filter: ScoutFilter
  readonly onFilter: (change: Partial<ScoutFilter>) => void
}

export function TeamPicker({ team, onTeam }: Pick<ScoutFiltersProps, 'team' | 'onTeam'>) {
  const options = (teams: readonly ScoutTeam[]) => teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)
  return (
    <section className="panel__section">
      <h3 className="panel__title">Team to scout</h3>
      <select className="scout-select" aria-label="Team to scout" value={team.id} onChange={(event) => onTeam(event.target.value)}>
        {LEAGUES.map((l) => (
          <optgroup key={l.id} label={l.name}>{options(SCOUT_TEAMS.filter((t) => t.league === l.id && !isOwnTeam(t)))}</optgroup>
        ))}
        <optgroup label="Check ourselves">{options(SCOUT_TEAMS.filter(isOwnTeam))}</optgroup>
      </select>
    </section>
  )
}

const SIDES: readonly (readonly [Side, string])[] = [['defense', 'Defense'], ['attack', 'Attack']]

export function ScoutFilters({ team, onTeam, mapId, onMap, data, slice, matches, onMatches, filter, onFilter }: ScoutFiltersProps) {
  const uses = slice.uses.filter((u) => u[0] === filter.side)
  const guns = slice.guns.filter((g) => g[1] === filter.side)
  const people = slice.agents.filter((a) => a[0] === filter.side)
  const players = [...new Set(people.map((a) => a[1]))]
    .map((id) => ({ id, rounds: people.filter((a) => a[1] === id).reduce((sum, a) => sum + a[3], 0) }))
    .sort((a, b) => b.rounds - a.rounds)
  const agents = [...new Set(people.filter((a) => filter.player === null || a[1] === filter.player).map((a) => a[2]))].sort()
  const abilities = isGun(filter.show) ? [] : [...new Set(
    uses.filter((u) => (filter.show === 'all' || groupOf(u[3]) === filter.show)
      && (filter.player === null || u[1] === filter.player) && (filter.agent === null || u[2] === filter.agent)).map((u) => u[3]),
  )]
  return (
    <aside className="panel">
      <div className="panel__body">
        <TeamPicker team={team} onTeam={onTeam} />
        <section className="panel__section">
          <h3 className="panel__title">Map</h3>
          <div className="tac-chips">
            {team.maps.map(([id, played]) => (
              <button key={id} aria-pressed={id === mapId} title={`${played} maps played`} onClick={() => onMap(id)}>
                {mapName(id)} <span className="mono">{played}</span>
              </button>
            ))}
          </div>
          <h3 className="panel__title scout-gap">{isOwnTeam(team) ? 'Our side' : 'Their side'}</h3>
          <div className="segmented scout-wide" role="group" aria-label="Their side">
            {SIDES.map(([id, name]) => (
              <button key={id} aria-pressed={filter.side === id} onClick={() => onFilter({ side: id })}>
                <GameIcon name={id} size={15} /> {name}
              </button>
            ))}
          </div>
        </section>
        <section className="panel__section">
          <h3 className="panel__title">Show</h3>
          <div className="tac-chips">
            <button aria-pressed={filter.show === 'all'} onClick={() => onFilter({ show: 'all', ability: null })}>All skills</button>
            {GROUPS.map((g) => (
              <button
                key={g.id} aria-pressed={filter.show === g.id} disabled={!uses.some((u) => groupOf(u[3]) === g.id)}
                onClick={() => onFilter({ show: g.id, ability: null })}
              >
                {g.name}
              </button>
            ))}
          </div>
          <div className="tac-chips scout-gap">
            {GUNS.map((g) => (
              <button
                key={g.id} aria-pressed={filter.show === g.id} disabled={!guns.some((x) => x[0] === g.id)}
                title={guns.some((x) => x[0] === g.id) ? undefined : `No ${g.name} rounds on this side`}
                onClick={() => onFilter({ show: g.id, ability: null, window: filter.window === 0 ? null : filter.window })}
              >
                {g.id === 'operator' && <GameIcon name="operator" size={13} />} {g.name}
              </button>
            ))}
          </div>
          {abilities.length > 0 && (
            <div className="tac-chips scout-gap" role="group" aria-label="Skill">
              {abilities.map((id) => (
                <button
                  key={id} className="scout-skill" aria-pressed={filter.ability === id} aria-label={abilityName(id)} title={abilityName(id)}
                  onClick={() => onFilter({ ability: filter.ability === id ? null : id })}
                >
                  <AbilityIcon ability={id} size={24} />
                </button>
              ))}
            </div>
          )}
        </section>
        <section className="panel__section">
          <h3 className="panel__title">Time in the round</h3>
          <div className="tac-chips">
            <button aria-pressed={filter.window === null} onClick={() => onFilter({ window: null })}>Any</button>
            {WINDOWS.map((name, i) => (
              <button key={name} aria-pressed={filter.window === i} disabled={i === 0 && isGun(filter.show)} onClick={() => onFilter({ window: i })}>
                {name}
              </button>
            ))}
          </div>
        </section>
        <section className="panel__section">
          <h3 className="panel__title">Player and agent</h3>
          <select
            className="scout-select" aria-label="Player" value={filter.player ?? ''}
            onChange={(event) => onFilter({ player: event.target.value === '' ? null : Number(event.target.value), agent: null, ability: null })}
          >
            <option value="">All players</option>
            {([['Last line-up', true], ['Earlier players', false]] as const).map(([label, now]) => {
              const group = players.filter((p) => data.current.includes(p.id) === now)
              return group.length > 0 && (
                <optgroup key={label} label={label}>
                  {group.map((p) => <option key={p.id} value={p.id}>{data.players[p.id]} ({p.rounds} rounds)</option>)}
                </optgroup>
              )
            })}
          </select>
          <div className="tac-chips scout-gap">
            {agents.map((id) => (
              <button
                key={id} className="scout-skill" aria-pressed={filter.agent === id} aria-label={agentName(id)} title={agentName(id)}
                onClick={() => onFilter({ agent: filter.agent === id ? null : id, ability: null })}
              >
                <AgentPortrait agent={id} size={28} />
              </button>
            ))}
          </div>
        </section>
        <section className="panel__section">
          <h3 className="panel__title">Patch or line-up</h3>
          <select className="scout-select" aria-label="Patch or line-up" value={matches} onChange={(event) => onMatches(event.target.value)}>
            <option value="all">All {data.all.maps} maps</option>
            {data.patches.length > 0 && (
              <optgroup label="Patch">
                {data.patches.map((p, i) => <option key={p.from} value={`patch-${i}`}>{p.from} to {p.to} ({p.data.maps} maps)</option>)}
              </optgroup>
            )}
            {data.comps.length > 0 && (
              <optgroup label="Line-up">
                {data.comps.map((c, i) => (
                  <option key={c.agents.join()} value={`comp-${i}`}>{c.agents.map(agentName).join(', ')} ({c.data.maps} maps)</option>
                ))}
              </optgroup>
            )}
          </select>
        </section>
      </div>
    </aside>
  )
}
