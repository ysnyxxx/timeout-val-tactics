import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { ArrowLeft, Eye, EyeOff, Minus, Plus, RotateCcw, Trash2 } from 'lucide-react'

import type { MapTactics, Phase, TacticSite } from '../../data/tactics.ts'
import {
  abilityName,
  agentName,
  bestPerAbility,
  rosterCombos,
  topAgents,
  filterTactics,
  markerTime,
  phaseGuide,
  phaseHint,
  phaseLabel,
  TACTIC_MAPS,
  toMap,
} from '../../data/tactics.ts'
import { MAP_SIZE } from '../../data/sampleData.ts'
import { useViewport } from '../../hooks/useViewport.ts'
import type { Side, Vec2 } from '../../types/tactics.ts'
import { GameIcon } from '../common/GameIcons.tsx'
import { AbilityIcon } from './AbilityIcon.tsx'
import { AgentPortrait } from './AgentPortrait.tsx'
import { roofOf } from '../../data/roofs.ts'
import { onFloor, reachMap } from '../../engine/reach.ts'
import { PlanDetail } from './PlanDetail.tsx'
import type { Board, BoardState, EnemyMark } from './board.ts'
import { changeBoard, EMPTY_BOARD, moveMark, removeFrom, undoBoard } from './board.ts'
import { EnemyDetail } from './EnemyDetail.tsx'
import { MarkTools } from './MarkTools.tsx'
import type { Tool } from './tools.ts'
import { lineTool } from './tools.ts'
import type { SharedPlan } from './saved.ts'
import { boardKey, keepShared, loadSaved, storeSaved, writeShared } from './saved.ts'
import { SharePlan } from './SharePlan.tsx'
import { Clips } from './Clips.tsx'
import type { Cloud } from '../../data/cloud.ts'
import { matchClips, skillClips } from '../../data/cloud.ts'
import { choosePlanItem, makePlanItem, movePlanItem, proSpotNear } from './plan.ts'
import type { Armed } from './RosterPanel.tsx'
import { RosterPanel } from './RosterPanel.tsx'
import { AgentTimeline } from './AgentTimeline.tsx'
import { RoundBar } from './RoundBar.tsx'
import { SpotRow } from './SpotRow.tsx'
import { TacticsMap } from './TacticsMap.tsx'
import { TacticDetail } from './TacticDetail.tsx'

/** A map and a team of agents to open with. */
export interface TacticsStart {
  readonly mapId: string
  readonly roster: readonly string[]
}

interface TacticsViewProps {
  readonly side: Side
  readonly start: TacticsStart | null
  readonly cloud: Cloud
  /** A plan opened from a link. It is shown without touching the one saved here. */
  readonly shared: SharedPlan | null
  readonly onCloseShared: () => void
}

/** Angle of a throw towards the top of the map, where defenders start. */
const UP = -Math.PI / 2

const SITE_LABELS: Readonly<Record<TacticSite, string>> = { a: 'A', mid: 'Mid', b: 'B', c: 'C' }

/** Map picker and loading; the panels below only ever see a loaded map. */
export function TacticsView({ side, start, cloud, shared, onCloseShared }: TacticsViewProps) {
  const [saved] = useState(() => shared?.saved ?? loadSaved())
  const [mapId, setMapId] = useState(start?.mapId ?? saved?.mapId ?? 'haven')
  const [map, setMap] = useState<MapTactics | null>(null)
  const [failed, setFailed] = useState(false)
  // Kept here so they survive a map change. Null until the first map suggests a team.
  const [roster, setRoster] = useState<readonly string[] | null>(start?.roster ?? saved?.roster ?? null)
  const [showPros, setShowPros] = useState(saved?.showPros ?? true)
  const [boards, setBoards] = useState<Readonly<Record<string, BoardState>>>(() =>
    Object.fromEntries(Object.entries(saved?.boards ?? {}).map(([key, board]) => [key, { ...EMPTY_BOARD, ...board }])),
  )

  const latest = useEffectEvent(() => {
    if (shared === null) storeSaved({ mapId, roster, showPros, boards })
  })
  useEffect(() => {
    // A drag changes the board many times a second, so wait for a pause.
    const timer = setTimeout(latest, 300)
    return () => clearTimeout(timer)
  }, [mapId, roster, showPros, boards])
  useEffect(() => {
    // Leaving within that pause must not lose the last change.
    window.addEventListener('pagehide', latest)
    return () => {
      window.removeEventListener('pagehide', latest)
      latest()
    }
  }, [])

  useEffect(() => {
    let current = true
    TACTIC_MAPS.find((m) => m.id === mapId)?.load?.().then(
      (loaded) => current && setMap(loaded),
      () => current && setFailed(true),
    )
    return () => {
      current = false
    }
  }, [mapId])

  const picker = (
    <section className="panel__section">
      <h3 className="panel__title">Map</h3>
      <div className="tac-chips">
        {TACTIC_MAPS.map((m) => (
          <button
            key={m.id}
            aria-pressed={m.id === mapId}
            disabled={m.load === null}
            title={m.load === null ? 'Not enough matches yet' : m.current ? undefined : 'Not in ranked now'}
            onClick={() => {
              setFailed(false)
              setMapId(m.id)
            }}
          >
            {m.name}
          </button>
        ))}
      </div>
    </section>
  )

  if (map === null || failed) {
    return (
      <div className="sandbox tac-view">
        <aside className="panel"><div className="panel__body">{picker}</div></aside>
        <section className="panel tac-wait">
          {failed ? "Map didn't load. Click it again." : 'Loading map'}
        </section>
        <aside className="panel" />
      </div>
    )
  }
  const key = boardKey(map.id, side)
  const team = roster ?? topAgents(map, side)
  const board = boards[key] ?? EMPTY_BOARD
  return (
    <LoadedTactics
      key={map.id} map={map} side={side} picker={picker}
      roster={team} onRoster={setRoster}
      board={board}
      showPros={showPros} onShowPros={setShowPros}
      onBoard={(change) => setBoards((all) => ({ ...all, [key]: change(all[key] ?? EMPTY_BOARD) }))}
      cloud={cloud}
      shareText={writeShared({ side, saved: { mapId: map.id, roster: team, showPros, boards: { [key]: board } } })}
      notice={shared !== null && (
        <SharedNotice
          replaces={hasPlan(shared)}
          onKeep={() => {
            storeSaved(keepShared(loadSaved(), shared))
            onCloseShared()
          }}
          onClose={onCloseShared}
        />
      )}
    />
  )
}

/** True when the user already has their own plan on the shared plan's map and side. */
function hasPlan({ side, saved }: SharedPlan): boolean {
  const own = loadSaved()?.boards[boardKey(saved.mapId, side)]
  return own !== undefined && own.plan.length + own.marks.length > 0
}

interface SharedNoticeProps {
  readonly replaces: boolean
  readonly onKeep: () => void
  readonly onClose: () => void
}

function SharedNotice({ replaces, onKeep, onClose }: SharedNoticeProps) {
  return (
    <div className="tac-shared">
      <strong>Shared plan</strong>
      <p className="tac-dim">Changes you make here are not saved.</p>
      <button className="tac-back" onClick={onKeep}>{replaces ? 'Keep it and replace mine' : 'Keep it'}</button>
      <button className="tac-back" onClick={onClose}>Close</button>
    </div>
  )
}

interface LoadedTacticsProps {
  readonly map: MapTactics
  readonly side: Side
  readonly picker: ReactNode
  readonly roster: readonly string[]
  readonly onRoster: (roster: readonly string[]) => void
  readonly board: BoardState
  readonly onBoard: (change: (board: BoardState) => BoardState) => void
  /** Off leaves only the user's own plan on the map. */
  readonly showPros: boolean
  readonly onShowPros: (show: boolean) => void
  readonly cloud: Cloud
  /** This map and side as text, for a share link. */
  readonly shareText: string
  /** Shown first when this is a shared plan, which is not saved here. */
  readonly notice: ReactNode
}

function LoadedTactics({ map, side, picker, roster, onRoster, board, onBoard, showPros, onShowPros, cloud, shareText, notice }: LoadedTacticsProps) {
  const view = useViewport(MAP_SIZE)
  const { plan, marks } = board
  /** Changes the board; pass `remember` false for the later steps of one drag. */
  const update = (change: (board: Board) => Board, remember = true) =>
    onBoard((state) => changeBoard(state, change(state), remember))
  const reach = useMemo(() => reachMap(map.geometry, map.id === 'abyss'), [map])
  const places = useMemo(
    () => map.places.map((p) => ({ name: p.name, at: p.position, roof: roofOf(map.id, p.name) })),
    [map],
  )
  const [focus, setFocus] = useState<string | null>(null)
  const [site, setSite] = useState<TacticSite | 'all'>('all')
  const [ability, setAbility] = useState<string | null>(null)
  const [phase, setPhase] = useState<Phase | null>(null)
  const [combosOnly, setCombosOnly] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [comboIndex, setComboIndex] = useState(0)
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const [armed, setArmed] = useState<Armed | null>(null)
  const [planId, setPlanId] = useState<string | null>(null)
  const [tool, setTool] = useState<Tool>('move')
  const [markId, setMarkId] = useState<string | null>(null)
  const nextId = useRef(0)

  const agent = focus !== null && roster.includes(focus) ? focus : roster.length === 1 ? roster[0]! : null
  const abilities = useMemo(
    () => [...new Set(map.spots.filter((t) => t.agent === agent && t.side === side).map((t) => t.ability))],
    [map, agent, side],
  )
  // An ability picked for another agent or side doesn't carry over.
  const activeAbility = ability !== null && abilities.includes(ability) ? ability : null
  // With a team picked, only combos inside that team count.
  const pool = useMemo(
    () => (roster.length > 1 ? { ...map, spots: rosterCombos(map.spots, roster) } : map),
    [map, roster],
  )
  const tactics = useMemo(
    () =>
      (agent === null ? roster : [agent]).flatMap((id) =>
        filterTactics(pool, { agent: id, side, site, ability: activeAbility, phase, combosOnly }),
      ),
    [pool, roster, agent, side, site, activeAbility, phase, combosOnly],
  )
  const selected = tactics.find((t) => t.id === selectedId) ?? null
  // Five agents have too many spots for one map, so the team view shows the best ones.
  const shown = useMemo(() => {
    // A spot opened from the user's own skill still shows, alone.
    if (!showPros) return selected === null ? [] : [selected]
    if (agent !== null) return tactics
    const best = bestPerAbility(tactics, phase)
    return selected === null || best.includes(selected) ? best : [...best, selected]
  }, [agent, tactics, phase, selected, showPros])
  const guide = phase === null || agent === null ? null : phaseGuide(map, agent, side, phase)
  const planItem = plan.find((item) => item.id === planId) ?? null
  const mark = marks.find((m) => m.id === markId) ?? null
  const enemy = mark?.kind === 'enemy' ? mark : null
  const newId = () => `mine-${Date.now()}-${nextId.current++}`

  const addItem = (id: string, name: string, from: Vec2, angle: number, by?: EnemyMark) => {
    const made = makePlanItem(reach, newId(), id, name, from, angle)
    if (made === null) return
    const item = by === undefined ? made : { ...made, enemy: by.id }
    update((b) => ({ ...b, plan: [...b.plan, item] }))
    setSelectedId(null)
    setMarkId(null)
    setPlanId(item.id)
    setArmed(null)
  }

  const select = (id: string | null) => {
    setSelectedId(id)
    setPlanId(null)
    setMarkId(null)
    setComboIndex(0)
    setHoveredId(null)
  }

  const pickTool = (next: Tool) => {
    setTool(next)
    setArmed(null)
    if (next !== 'move') select(null)
  }
  const place = (at: Vec2) => {
    if (armed !== null) {
      addItem(armed.agent, armed.ability, at, side === 'attack' ? UP : -UP)
    } else if (tool === 'kill' || tool === 'cross') {
      update((b) => ({ ...b, marks: [...b.marks, { id: newId(), kind: tool, at }] }))
    } else if (typeof tool === 'object' && onFloor(reach, at)) {
      const added: EnemyMark = { id: newId(), kind: 'enemy', agent: tool.enemy, at }
      update((b) => ({ ...b, marks: [...b.marks, added] }))
      setTool('move')
      setMarkId(added.id)
    }
  }
  const remove = (id: string) => {
    update((b) => removeFrom(b, id))
    select(null)
  }

  const clear = () => {
    update(() => ({ plan: [], marks: [] }))
    select(null)
  }

  const { focusOn, reset } = view
  useEffect(() => {
    const zone = map.places.filter((c) => c.site === site)
    if (site === 'all' || zone.length === 0) {
      reset()
      return
    }
    focusOn(
      {
        x: zone.reduce((sum, c) => sum + c.position.x, 0) / zone.length,
        y: zone.reduce((sum, c) => sum + c.position.y, 0) / zone.length,
      },
      1.75,
    )
  }, [map, site, focusOn, reset])

  const ownPlan = plan.filter((item) => item.enemy === undefined)
  const pickedId = planItem?.id ?? mark?.id ?? null
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if ((event.key === 'Delete' || event.key === 'Backspace') && pickedId !== null) remove(pickedId)
    if ((event.ctrlKey || event.metaKey) && !event.shiftKey && event.key.toLowerCase() === 'z') onBoard(undoBoard)
  })
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      onKey(event)
      if (event.key === 'Escape') {
        setSelectedId(null)
        setPlanId(null)
        setMarkId(null)
        setArmed(null)
        setTool('move')
      }
      // The sandbox stays mounted underneath; don't let undo reach it from here.
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') event.stopImmediatePropagation()
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [])

  return (
    <div className="sandbox tac-view">
      <aside className="panel">
        <div className="panel__body">
          {notice}
          {picker}
          <section className="panel__section">
            <h3 className="panel__title">Area</h3>
            <div className="tac-chips">
              <button aria-pressed={site === 'all'} onClick={() => setSite('all')}><GameIcon name="all" size={13} /> All</button>
              {map.sites.map((id) => (
                <button key={id} aria-pressed={site === id} onClick={() => setSite(id)}>{SITE_LABELS[id]}</button>
              ))}
            </div>
          </section>

          <RosterPanel
            map={map} roster={roster}
            onRoster={(next) => {
              onRoster(next)
              update((b) => ({ ...b, plan: b.plan.filter((item) => item.enemy !== undefined || next.includes(item.agent)) }))
              select(null)
            }}
            focus={agent}
            onFocus={(id) => {
              setFocus(id)
              setAbility(null)
              select(null)
            }}
            armed={armed}
            onArm={(next) => {
              setTool('move')
              setArmed(next)
              select(null)
            }}
          />

          {showPros && agent !== null && (
            <section className="panel__section">
              <h3 className="panel__title">Ability</h3>
              <div className="tac-chips">
                <button aria-pressed={activeAbility === null} onClick={() => setAbility(null)}><GameIcon name="all" size={13} /> All</button>
                {abilities.map((id) => (
                  <button key={id} aria-pressed={activeAbility === id} onClick={() => setAbility(id)}>
                    <AbilityIcon ability={id} size={22} />
                    {abilityName(id)}
                  </button>
                ))}
              </div>
            </section>
          )}

          {showPros && (
            <section className="panel__section">
              <button className="tac-toggle" aria-pressed={combosOnly} onClick={() => setCombosOnly((v) => !v)}>
                <GameIcon name="combo" size={16} /> Combos only
              </button>
            </section>
          )}
        </div>
      </aside>

      <section className="panel">
        <RoundBar side={side} phase={phase} onPhase={setPhase} tactics={shown} hoveredId={hoveredId ?? selected?.id ?? null} />
        <TacticsMap
          map={map}
          side={side}
          tactics={shown}
          phase={phase}
          selectedId={selected?.id ?? null}
          comboIndex={comboIndex}
          onSelect={select}
          hoveredId={hoveredId}
          view={view}
          reach={reach}
          places={places}
          plan={plan}
          planId={planId}
          onPlan={(id) => {
            select(null)
            setPlanId(id)
          }}
          onPlanMove={(id, end, point, first) =>
            update((b) => ({ ...b, plan: b.plan.map((item) => (item.id === id ? movePlanItem(reach, item, end, point) : item)) }), first)
          }
          marks={marks}
          markId={markId}
          onMark={(id) => {
            select(null)
            setMarkId(id)
          }}
          onMarkMove={(id, part, to, by, first) => update((b) => moveMark(reach, b, id, part, to, by), first)}
          onDelete={remove}
          drawing={lineTool(tool)}
          onDraw={(points) => {
            const look = lineTool(tool)
            if (look !== null) update((b) => ({ ...b, marks: [...b.marks, { id: newId(), kind: 'line', points, ...look }] }))
          }}
          placing={armed !== null || tool === 'kill' || tool === 'cross' || typeof tool === 'object'}
          onPlace={place}
        >
          <MarkTools
            tool={tool} onTool={pickTool}
            canUndo={board.past.length > 0} onUndo={() => onBoard(undoBoard)}
            canClear={plan.length + marks.length > 0}
            onClear={clear}
          />
          <div className="tac-foot">
            <div className="tac-legend">
              {showPros && (
                <>
                  <span>
                    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden>
                      <circle cx="12" cy="12" r="8" fill="none" stroke="var(--tac-solo)" strokeWidth="2.4" />
                    </svg>
                    One agent
                  </span>
                  <span>
                    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden>
                      <circle cx="15" cy="9" r="7" fill="none" stroke="var(--tac-combo)" strokeWidth="2.2" />
                      <circle cx="9" cy="14" r="8" fill="var(--bp-bg)" stroke="var(--tac-combo)" strokeWidth="2.4" />
                    </svg>
                    Teammate combo
                  </span>
                </>
              )}
              <span>
                <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden>
                  <circle cx="12" cy="12" r="8" fill="none" stroke="var(--tac-plan)" strokeWidth="2.4" />
                </svg>
                My plan
              </span>
              {marks.some((m) => m.kind === 'enemy') && (
                <span>
                  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden>
                    <circle cx="12" cy="12" r="8" fill="none" stroke="var(--tac-enemy)" strokeWidth="2.4" />
                  </svg>
                  Enemy
                </span>
              )}
              {showPros && (
                <span className="tac-dim">
                  1:12 = round time · +12 s = after plant · Pre = before round
                </span>
              )}
            </div>
            <p className="tac-notice">
              Art and maps belong to Riot Games. Riot Games does not endorse this app.
            </p>
          </div>
          <div className="canvas-toolbar">
            <button
              className="tac-pros" role="switch" aria-checked={showPros}
              title={showPros ? 'Hide pro tactics' : 'Show pro tactics'}
              onClick={() => {
                onShowPros(!showPros)
                if (selected !== null) select(null)
              }}
            >
              {showPros ? <Eye size={14} /> : <EyeOff size={14} />} Pro tactics {showPros ? 'on' : 'off'}
            </button>
            <button onClick={view.zoomIn} aria-label="Zoom in" title="Zoom in"><Plus size={14} /></button>
            <button onClick={view.zoomOut} aria-label="Zoom out" title="Zoom out"><Minus size={14} /></button>
            <button onClick={view.reset} aria-label="Reset view" title="Reset zoom and pan"><RotateCcw size={14} /></button>
          </div>
        </TacticsMap>
      </section>

      <aside className="panel">
        <div className="panel__body" key={selected?.id ?? planItem?.id ?? enemy?.id ?? 'list'}>
          {selected !== null ? (
            <TacticDetail
              map={map}
              tactic={selected}
              comboIndex={comboIndex}
              onCombo={setComboIndex}
              clips={skillClips(cloud.videos, selected.agent, selected.ability)}
              onBack={() => select(null)}
              onAdd={() =>
                addItem(selected.agent, selected.ability, toMap(map.geometry, selected.pos), ((selected.aim?.deg ?? -90) * Math.PI) / 180)
              }
            />
          ) : planItem !== null ? (
            <PlanDetail
              clips={skillClips(cloud.videos, planItem.agent, planItem.ability)}
              map={reach} places={places} item={planItem} pro={planItem.enemy === undefined ? proSpotNear(map, side, planItem) : undefined}
              onPro={(id) => {
                setFocus(planItem.agent)
                setSite('all')
                setAbility(null)
                setPhase(null)
                setCombosOnly(false)
                select(id)
              }}
              onDelete={() => remove(planItem.id)}
              onChoose={(choice) =>
                update((b) => ({ ...b, plan: b.plan.map((item) => (item.id === planItem.id ? choosePlanItem(reach, item, choice) : item)) }))
              }
              onBack={() => {
                setPlanId(null)
                setMarkId(planItem.enemy ?? null)
              }}
            />
          ) : enemy !== null ? (
            <EnemyDetail
              map={map} enemy={enemy} skills={plan.filter((item) => item.enemy === enemy.id)}
              onAdd={(ability) => {
                // Enemies face the other way. Fan out, so two skills don't cover each other.
                const n = plan.filter((item) => item.enemy === enemy.id).length
                const turn = Math.ceil(n / 2) * (n % 2 === 0 ? 0.5 : -0.5)
                addItem(enemy.agent, ability, enemy.at, (side === 'attack' ? -UP : UP) + turn, enemy)
              }}
              onPick={(id) => {
                select(null)
                setPlanId(id)
              }}
              onDelete={() => remove(enemy.id)}
              onBack={() => select(null)}
            />
          ) : (
            <>
              <h2 className="tac-heading">
                {agent !== null && <AgentPortrait agent={agent} size={40} />}
                <GameIcon name={side} size={20} />
                {!showPros ? 'My plan' : agent === null ? 'Your team' : `${agentName(agent)}: ${tactics.length} ${tactics.length === 1 ? 'spot' : 'spots'}`}
              </h2>
              {ownPlan.length > 0 && (
                <div className="tac-plan">
                  {showPros && <h3 className="panel__title">My plan</h3>}
                  {ownPlan.map((item) => (
                    <button key={item.id} onClick={() => setPlanId(item.id)}>
                      <AgentPortrait agent={item.agent} size={24} />
                      <AbilityIcon ability={item.ability} size={24} /> {abilityName(item.ability)}
                    </button>
                  ))}
                </div>
              )}
              {plan.length + marks.length > 0 && (
                <p className="tac-saved">
                  {!notice && <span className="tac-dim">Saved in this browser.</span>}
                  <button className="tac-back" title="Undo in the drawing tools brings it back" onClick={clear}><Trash2 size={13} /> Clear this map</button>
                </p>
              )}
              {cloud.share && plan.length + marks.length > 0 && <SharePlan plan={shareText} />}
              {!showPros && (
                <p className="tac-dim">
                  {ownPlan.length === 0 && 'Click a skill on the left, then the map, to place it. '}Pro tactics are off.
                </p>
              )}
              {roster.length === 0 && <p className="tac-dim">Pick up to 5 agents.</p>}
              {showPros && agent === null && roster.length > 0 && (
                <p className="tac-dim">The map shows the best spot for each skill. Click an agent to see all.</p>
              )}
              {showPros && guide !== null && agent !== null && phase !== null && (
                <div className="tac-guide">
                  <GameIcon name={phase} /> <strong>{phaseLabel(phase, side)}</strong> · {phaseHint(phase)}
                  {guide.total === 0 ? (
                    <p>Pros don't use {agentName(agent)} here.</p>
                  ) : (
                    <p>
                      Most used: {guide.abilities.map((a) => `${abilityName(a.ability)} (${a.pct}%)`).join(', ')}.
                      {guide.total < 30 && ` Only ${guide.total} uses.`}
                    </p>
                  )}
                  {tactics.length === 0 && guide.total > 0 && <p>No common spot.</p>}
                </div>
              )}
              {showPros && tactics.length === 0 && guide === null && roster.length > 0 && (
                <p className="tac-dim">No spots here. Try another area or ability.</p>
              )}
              {!showPros ? null : phase === null ? (
                tactics.length > 0 && (
                  <AgentTimeline
                    agent={agent} side={side} tactics={tactics}
                    onSelect={select} onHover={setHoveredId} onPhase={setPhase}
                  />
                )
              ) : (
                <div className="stack">
                  <button className="tac-back" onClick={() => setPhase(null)}><ArrowLeft size={14} /> Whole round</button>
                  {[...tactics]
                    .sort((a, b) => b.when[phase]! - a.when[phase]!)
                    .map((t) => (
                      <SpotRow
                        key={t.id} tactic={t} phase={phase} n={t.when[phase]!} time={phase === 'setup' ? null : markerTime(t, phase)}
                        showAgent={agent === null}
                        onSelect={select} onHover={setHoveredId}
                      />
                    ))}
                </div>
              )}
              <Clips heading="Match videos" clips={matchClips(cloud.videos, map.id)} />
              <p className="tac-source" title={map.source.events.join(', ')}>
                From {map.source.matches} pro matches on {map.name}. Data: GRID.
              </p>
            </>
          )}
        </div>
      </aside>
    </div>
  )
}
