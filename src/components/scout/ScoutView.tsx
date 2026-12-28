import { useMemo, useState } from 'react'
import { ChevronDown, FileSearch, Target as TargetIcon } from 'lucide-react'

import type { Insight, ScoutFilter, ScoutTeam, Slice, TeamMapScout, TeamScout } from '../../data/scout.ts'
import {
  gunName, gunReport, GROUPS, heatCells, ideas, insights, isGun, isOwnTeam, SCOUT_TEAMS, spotCounts, spotPoint, WINDOWS,
} from '../../data/scout.ts'
import { ourAgents } from '../../data/counter.ts'
import type { MapTactics } from '../../data/tactics.ts'
import { abilityName, agentName } from '../../data/tactics.ts'
import { mapName, monthText } from '../../data/teams.ts'
import type { Side } from '../../types/tactics.ts'
import type { Match, Target } from '../../hooks/useMatch.ts'
import type { CounterStart } from '../counter/CounterView.tsx'
import type { TacticsStart } from '../tactics/TacticsView.tsx'
import { ScoutFilters, TeamPicker } from './ScoutFilters.tsx'
import { ScoutMap } from './ScoutMap.tsx'
import { EvidenceModal } from './EvidenceModal.tsx'
import { ProofPanel } from './ProofPanel.tsx'
import { SniperPanel } from './SniperPanel.tsx'
import { GunPanel, IdeaList, InsightList, SpotTable } from './ScoutReport.tsx'

interface ScoutViewProps {
  readonly target: Target
  /** Null while it loads. */
  readonly match: Match | null
  readonly failed: boolean
  readonly onTarget: (target: Target) => void
  /** Show a pro spot on the tactics map, for our side. */
  readonly onOpenTactics: (start: TacticsStart, side: Side) => void
  /** Work out an answer to one habit. */
  readonly onCounter: (start: CounterStart) => void
}

const MAP_BADGES = 5
const LISTED = 12
/** Enough to read at a glance. The rest opens with a click. */
const FIRST_INSIGHTS = 4

/** One opponent: what they do, how sure that is, and what to do about it. */
export function ScoutView({ target, match, failed, onTarget, onOpenTactics, onCounter }: ScoutViewProps) {
  const team = SCOUT_TEAMS.find((t) => t.id === target.teamId)!
  const pickTeam = (id: string) => {
    const next = SCOUT_TEAMS.find((t) => t.id === id)!
    // Stay on the map when they play it too.
    onTarget({ teamId: id, mapId: next.maps.some(([m]) => m === target.mapId) ? target.mapId : next.maps[0]![0] })
  }
  if (match === null) {
    return (
      <div className="sandbox scout">
        <aside className="panel"><div className="panel__body"><TeamPicker team={team} onTeam={pickTeam} /></div></aside>
        <section className="panel tac-wait">{failed ? "Team didn't load. Reload the page." : 'Loading team'}</section>
        <aside className="panel" />
      </div>
    )
  }
  return (
    <LoadedScout
      key={`${team.id}-${target.mapId}`} team={team} onTeam={pickTeam} mapId={target.mapId}
      onMap={(mapId) => onTarget({ teamId: team.id, mapId })}
      scout={match.scout} ours={match.ours} data={match.data} map={match.map} onOpenTactics={onOpenTactics} onCounter={onCounter}
    />
  )
}

function sliceOf(data: TeamMapScout, matches: string): Slice {
  const [kind, i] = matches.split('-')
  return kind === 'patch' ? data.patches[Number(i)]!.data : kind === 'comp' ? data.comps[Number(i)]!.data : data.all
}

interface LoadedScoutProps extends Pick<ScoutViewProps, 'onOpenTactics' | 'onCounter'> {
  readonly team: ScoutTeam
  readonly onTeam: (id: string) => void
  readonly mapId: string
  readonly onMap: (id: string) => void
  readonly scout: TeamScout
  readonly ours: TeamScout
  readonly data: TeamMapScout
  readonly map: MapTactics
}

function LoadedScout({ team, onTeam, mapId, onMap, scout, ours, data, map, onOpenTactics, onCounter }: LoadedScoutProps) {
  const [matches, setMatches] = useState('all')
  const [filter, setFilter] = useState<ScoutFilter>({ side: 'defense', show: 'trap', ability: null, player: null, agent: null, window: null })
  const [pickedId, setPickedId] = useState<string | null>(null)
  const [hovered, setHovered] = useState<string | null>(null)
  const [allShown, setAllShown] = useState(false)
  const [evidenceOpen, setEvidenceOpen] = useState(false)
  const slice = sliceOf(data, matches)
  const own = isOwnTeam(team)

  const found = useMemo(
    () => insights(data, slice, { side: filter.side, show: 'all', ability: null, player: filter.player, agent: null, window: null }),
    [data, slice, filter.side, filter.player],
  )
  const picked = found.find((i) => i.id === pickedId) ?? found[0] ?? null
  const spots = useMemo(() => spotCounts(data, slice, filter), [data, slice, filter])
  const cells = useMemo(() => heatCells(slice, filter), [slice, filter])
  const pinned = useMemo(
    () => spots.slice(0, MAP_BADGES).map((spot) => ({
      spot, at: spotPoint(map, slice, filter.side, spot),
      label: `${data.players[spot.player]!}, ${agentName(spot.agent)} ${spot.ability === null ? gunName(spot.gun!) : abilityName(spot.ability)}, ${spot.place}: ${spot.rounds} of ${spot.of} rounds`,
    })),
    [spots, map, slice, filter.side, data],
  )
  const pool = useMemo(() => ourAgents(ours), [ours])
  const plan = useMemo(
    () => (picked === null ? [] : ideas({ data, slice, map, side: filter.side, insight: picked, own, agents: new Set(pool.map((p) => p.agent)) })),
    [data, slice, map, filter.side, picked, own, pool],
  )
  const change = (next: Partial<ScoutFilter>) => {
    const other = next.side !== undefined && next.side !== filter.side
    setFilter((f) => ({ ...f, ...next, ...(other ? { ability: null, player: null, agent: null } : {}) }))
    setHovered(null)
    if (other) setPickedId(null)
  }
  const pick = (insight: Insight) => {
    setPickedId(insight.id)
    if (insight.show !== null) setFilter((f) => ({ ...f, ...insight.show, player: f.player === null ? null : insight.show!.player! }))
  }

  const what = filter.ability !== null ? abilityName(filter.ability)
    : isGun(filter.show) ? gunName(filter.show)
      : filter.show === 'all' ? 'All skills' : GROUPS.find((g) => g.id === filter.show)!.name
  const title = [team.name, what, filter.side === 'defense' ? 'on defense' : 'on attack',
    ...(filter.window === null ? [] : [`· ${WINDOWS[filter.window]!}`])].join(' ')
  const [rounds = 0, won = 0] = slice.rounds[filter.side] ?? []

  return (
    <div className="sandbox scout">
      <ScoutFilters
        team={team} onTeam={onTeam} mapId={mapId} onMap={onMap} data={data} slice={slice}
        matches={matches}
        onMatches={(id) => {
          setMatches(id)
          setPickedId(null)
          change({ ability: null, player: null, agent: null })
        }}
        filter={filter} onFilter={change}
      />
      <section className="panel">
        <ScoutMap map={map} cells={cells} spots={pinned} hovered={hovered} onHover={setHovered} title={title} />
      </section>
      <aside className="panel">
        <div className="panel__body scout-report">
          <header>
            <h2>{team.name} <span>{mapName(mapId)}</span></h2>
            <p className="tac-dim">
              {slice.maps} maps, won {slice.won}. {rounds} {filter.side === 'defense' ? 'defense' : 'attack'} rounds, won {won}.
              {' '}Last seen {monthText(team.to)}.
            </p>
          </header>
          <section>
            <h3 className="panel__title">{own ? 'What others can read in us' : 'What stands out'}</h3>
            {found.length === 0 ? <p className="tac-dim">No clear habit in these rounds.</p>
              : (
                <InsightList insights={allShown ? found : found.slice(0, FIRST_INSIGHTS)} picked={picked} onPick={pick}>
                  {picked !== null && (
                    <div className="scout-acts">
                      {!own && (picked.kind !== 'site' || filter.side === 'attack') && (
                        <button className="cta-auto" onClick={() => onCounter({ side: filter.side, insightId: picked.id, slice })}>
                          <TargetIcon size={15} /> Counter this
                        </button>
                      )}
                      {picked.spot !== null && (
                        <button onClick={() => setEvidenceOpen(true)}><FileSearch size={14} /> {picked.spot.rounds} of {picked.spot.of}: see why</button>
                      )}
                    </div>
                  )}
                  {plan.length > 0 && (
                    <div className="scout-plan">
                      <h4 className="panel__title">{own ? 'What we can change' : 'What Cloud9 can do'}</h4>
                      <IdeaList
                        ideas={plan} players={pool}
                        onOpen={(t) => onOpenTactics({ mapId, roster: [t.agent], tacticId: t.id }, t.side)}
                      />
                    </div>
                  )}
                </InsightList>
              )}
            {found.length > FIRST_INSIGHTS && !allShown && (
              <button className="scout-more" onClick={() => setAllShown(true)}><ChevronDown size={14} /> Show {found.length - FIRST_INSIGHTS} more</button>
            )}
          </section>
          {isGun(filter.show) && <SniperPanel scout={scout} gun={filter.show} side={filter.side} mapId={mapId} onMap={onMap} />}
          {isGun(filter.show) && <GunPanel report={gunReport(data, slice, filter.show, filter)} data={data} />}
          <section>
            <h3 className="panel__title">{what}: where they stand</h3>
            {spots.length === 0 ? <p className="tac-dim">No place used in 2 or more rounds.</p>
              : <SpotTable spots={spots.slice(0, LISTED)} data={data} filter={filter} hovered={hovered} onHover={setHovered} />}
          </section>
          <ProofPanel scout={scout} />
          <p className="tac-source">
            Data: GRID. A place is where the player stood, not where the skill landed. % = rounds there out of all rounds
            that player had that agent{isGun(filter.show) ? ' and gun' : ''} on this side. Few rounds = under 20.
            {' '}Clear and scan ideas come from where pros aimed, so test them in a custom game.
          </p>
        </div>
      </aside>
      {evidenceOpen && picked !== null && picked.spot !== null && (
        <EvidenceModal data={data} slice={slice} side={filter.side} insight={picked} onClose={() => setEvidenceOpen(false)} />
      )}
    </div>
  )
}
