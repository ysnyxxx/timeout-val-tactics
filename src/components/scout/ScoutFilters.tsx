import type { ScoutFilter, Slice, TeamMapScout } from '../../data/scout.ts'
import { GROUPS, groupOf, GUNS, isGun, WINDOWS } from '../../data/scout.ts'
import { abilityName, agentName } from '../../data/tactics.ts'
import { GameIcon } from '../common/GameIcons.tsx'
import { AbilityIcon } from '../tactics/AbilityIcon.tsx'
import { AgentPortrait } from '../tactics/AgentPortrait.tsx'

interface ScoutFiltersProps {
  readonly data: TeamMapScout
  readonly slice: Slice
  /** 'patch-0', 'comp-0' or 'once-0'. */
  readonly matches: string
  readonly onMatches: (id: string) => void
  readonly filter: ScoutFilter
  readonly onFilter: (change: Partial<ScoutFilter>) => void
}

const GROUP_ICONS = { trap: 'trap', recon: 'recon', smoke: 'smoke', stall: 'slow', flash: 'flash' } as const

/** One for each of WINDOWS, as on the round timeline. */
const WINDOW_ICONS = ['setup', 'start', 'mid', 'mid', 'late', 'postplant'] as const

/** Which skills or guns to show. */
export function SkillFilter({ slice, filter, onFilter }: Pick<ScoutFiltersProps, 'slice' | 'filter' | 'onFilter'>) {
  const uses = slice.uses.filter((u) => u[0] === filter.side)
  const guns = slice.guns.filter((g) => g[1] === filter.side)
  const abilities = isGun(filter.show) ? [] : [...new Set(
    uses.filter((u) => (filter.show === 'all' || groupOf(u[3]) === filter.show)
      && (filter.player === null || u[1] === filter.player) && (filter.agent === null || u[2] === filter.agent)).map((u) => u[3]),
  )]
  return (
    <section className="panel__section">
      <h3 className="panel__title">Show</h3>
      <div className="tac-chips">
        <button aria-pressed={filter.show === 'all'} onClick={() => onFilter({ show: 'all', ability: null })}><GameIcon name="all" size={13} /> All skills</button>
        {GROUPS.map((g) => (
          <button
            key={g.id} aria-pressed={filter.show === g.id} disabled={!uses.some((u) => groupOf(u[3]) === g.id)}
            onClick={() => onFilter({ show: g.id, ability: null })}
          >
            <GameIcon name={GROUP_ICONS[g.id]} size={13} /> {g.name}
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
            <GameIcon name={g.id} size={g.id === 'odin' ? 16 : 13} /> {g.name}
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
  )
}

export function PersonFilter({ data, slice, filter, onFilter }: Pick<ScoutFiltersProps, 'data' | 'slice' | 'filter' | 'onFilter'>) {
  const people = slice.agents.filter((a) => a[0] === filter.side)
  const players = [...new Set(people.map((a) => a[1]))]
    .map((id) => ({ id, rounds: people.filter((a) => a[1] === id).reduce((sum, a) => sum + a[3], 0) }))
    .sort((a, b) => b.rounds - a.rounds)
  const agents = [...new Set(people.filter((a) => filter.player === null || a[1] === filter.player).map((a) => a[2]))].sort()
  return (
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
  )
}

export function MatchFilter({ data, matches, onMatches }: Pick<ScoutFiltersProps, 'data' | 'matches' | 'onMatches'>) {
  return (
    <section className="panel__section">
      <h3 className="panel__title">Patch or line-up</h3>
      <select className="scout-select" aria-label="Patch or line-up" value={matches} onChange={(event) => onMatches(event.target.value)}>
        {data.patches.length > 0 && (
          <optgroup label="Patch">
            {data.patches.map((p, i) => <option key={p.from} value={`patch-${i}`}>{p.from} to {p.to} ({p.data.maps} maps)</option>)}
          </optgroup>
        )}
        {data.comps.length + data.once.length > 0 && (
          <optgroup label="Line-up">
            {data.comps.map((c, i) => (
              <option key={c.agents.join()} value={`comp-${i}`}>{c.agents.map(agentName).join(', ')} ({c.data.maps} maps)</option>
            ))}
            {data.once.map((agents, i) => <option key={agents.join()} value={`once-${i}`}>{agents.map(agentName).join(', ')} (1 map)</option>)}
          </optgroup>
        )}
      </select>
    </section>
  )
}

export function TimeFilter({ filter, onFilter }: Pick<ScoutFiltersProps, 'filter' | 'onFilter'>) {
  return (
    <section className="panel__section">
      <h3 className="panel__title">Time in the round</h3>
      <div className="tac-chips">
        <button aria-pressed={filter.window === null} onClick={() => onFilter({ window: null })}><GameIcon name="all" size={12} /> Any</button>
        {WINDOWS.map((name, i) => (
          <button key={name} aria-pressed={filter.window === i} disabled={i === 0 && isGun(filter.show)} onClick={() => onFilter({ window: i })}>
            <GameIcon name={WINDOW_ICONS[i]!} size={12} /> {name}
          </button>
        ))}
      </div>
    </section>
  )
}
