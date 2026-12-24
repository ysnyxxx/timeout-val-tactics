import { useEffect, useMemo, useState } from 'react'

import type { Insight, ScoutFilter, ScoutTeam, Slice, TeamMapScout, TeamScout } from '../../data/scout.ts'
import {
  gunName, gunReport, GROUPS, heatCells, ideas, insights, isGun, isOwnTeam, loadScout, SCOUT_TEAMS, spotCounts, spotPoint, WINDOWS,
} from '../../data/scout.ts'
import type { MapTactics } from '../../data/tactics.ts'
import { abilityName, agentName, TACTIC_MAPS } from '../../data/tactics.ts'
import { mapName, monthText } from '../../data/teams.ts'
import type { Side } from '../../types/tactics.ts'
import type { TacticsStart } from '../tactics/TacticsView.tsx'
import { ScoutFilters, TeamPicker } from './ScoutFilters.tsx'
import { ScoutMap } from './ScoutMap.tsx'
import { GunPanel, IdeaList, InsightList, SpotTable } from './ScoutReport.tsx'

interface ScoutViewProps {
  /** Show a pro spot on the tactics map, for our side. */
  readonly onOpenTactics: (start: TacticsStart, side: Side) => void
}

const MAP_BADGES = 5
const LISTED = 12

/** Leviatán Esports, a VCT Americas rival with a lot of data on Haven. */
const FIRST_TEAM = SCOUT_TEAMS.find((t) => t.id === '1611') ?? SCOUT_TEAMS[0]!

/** One opponent: what they do, how sure that is, and what to do about it. */
export function ScoutView({ onOpenTactics }: ScoutViewProps) {
  const [team, setTeam] = useState<ScoutTeam>(FIRST_TEAM)
  const [mapId, setMapId] = useState(FIRST_TEAM.maps[0]![0])
  const [loaded, setLoaded] = useState<{ scout: TeamScout; map: MapTactics } | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let current = true
    Promise.all([loadScout(team.id), TACTIC_MAPS.find((m) => m.id === mapId)!.load!()]).then(
      ([scout, map]) => current && setLoaded({ scout, map }),
      () => current && setFailed(true),
    )
    return () => {
      current = false
    }
  }, [team, mapId])

  const pickTeam = (id: string) => {
    const next = SCOUT_TEAMS.find((t) => t.id === id)!
    setFailed(false)
    setTeam(next)
    // Stay on the map when they play it too.
    if (!next.maps.some(([m]) => m === mapId)) setMapId(next.maps[0]![0])
  }
  const data = loaded?.scout.id === team.id && loaded.map.id === mapId ? loaded.scout.maps[mapId] : undefined

  if (loaded === null || data === undefined || failed) {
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
      key={`${team.id}-${mapId}`} team={team} onTeam={pickTeam} mapId={mapId} onMap={setMapId}
      data={data} map={loaded.map} onOpenTactics={onOpenTactics}
    />
  )
}

function sliceOf(data: TeamMapScout, matches: string): Slice {
  const [kind, i] = matches.split('-')
  return kind === 'patch' ? data.patches[Number(i)]!.data : kind === 'comp' ? data.comps[Number(i)]!.data : data.all
}

interface LoadedScoutProps extends ScoutViewProps {
  readonly team: ScoutTeam
  readonly onTeam: (id: string) => void
  readonly mapId: string
  readonly onMap: (id: string) => void
  readonly data: TeamMapScout
  readonly map: MapTactics
}

function LoadedScout({ team, onTeam, mapId, onMap, data, map, onOpenTactics }: LoadedScoutProps) {
  const [matches, setMatches] = useState('all')
  const [filter, setFilter] = useState<ScoutFilter>({ side: 'defense', show: 'trap', ability: null, player: null, agent: null, window: null })
  const [pickedId, setPickedId] = useState<string | null>(null)
  const [hovered, setHovered] = useState<string | null>(null)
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
  const plan = useMemo(
    () => (picked === null ? [] : ideas({ data, slice, map, side: filter.side, insight: picked, own })),
    [data, slice, map, filter.side, picked, own],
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
                <InsightList insights={found} picked={picked} onPick={pick}>
                  {plan.length > 0 && (
                    <div className="scout-plan">
                      <h4 className="panel__title">{own ? 'What we can change' : 'What Cloud9 can do'}</h4>
                      <IdeaList
                        ideas={plan}
                        onOpen={(t) => onOpenTactics({ mapId, roster: [t.agent], tacticId: t.id }, t.side)}
                      />
                    </div>
                  )}
                </InsightList>
              )}
          </section>
          {isGun(filter.show) && <GunPanel report={gunReport(data, slice, filter.show, filter)} data={data} />}
          <section>
            <h3 className="panel__title">{what}: where they stand</h3>
            {spots.length === 0 ? <p className="tac-dim">No place used in 2 or more rounds.</p>
              : <SpotTable spots={spots.slice(0, LISTED)} data={data} filter={filter} hovered={hovered} onHover={setHovered} />}
          </section>
          <p className="tac-source">
            Data: GRID. A place is where the player stood, not where the skill landed. % = rounds there out of all rounds
            that player had that agent{isGun(filter.show) ? ' and gun' : ''} on this side. Few rounds = under 20.
            {' '}Clear and scan ideas come from where pros aimed, so test them in a custom game.
          </p>
        </div>
      </aside>
    </div>
  )
}
