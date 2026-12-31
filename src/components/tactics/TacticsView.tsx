import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Crosshair, ArrowLeft, Flame, Hash, Link2, Maximize2, MessageCircleQuestion, Minimize2, Minus, Plus, RotateCcw, Shield, SquareDashed, Trash2, X } from 'lucide-react'

import type { MapTactics, Phase, Tactic, TacticSite } from '../../data/tactics.ts'
import {
  abilityName,
  agentName,
  bestPerAbility,
  MIN_PHASE_USES,
  rosterCombos,
  STAGES,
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
import { LOW_SAMPLE_THRESHOLD } from '../../types/tactics.ts'
import { fromText } from '../common/sampleText.ts'
import { SampleCountBadge } from '../common/SampleBadges.tsx'
import { GameIcon } from '../common/GameIcons.tsx'
import { GoalCaption, GoalElsewhere, GoalKey } from '../scout/SkillGoals.tsx'
import { TeamBadge } from '../common/TeamBadge.tsx'
import { BORDERS_ABOUT, useBorders, useHints } from '../common/hint.ts'
import { LOGOS_ABOUT, useLogos } from '../common/teamLogos.ts'
import { MapCredit } from '../common/MapCredit.tsx'
import { MapStrip } from '../common/MapStrip.tsx'
import { Hints } from '../common/Hints.tsx'
import { SideSwitch } from '../common/SideSwitch.tsx'
import { AbilityIcon } from './AbilityIcon.tsx'
import { AgentPortrait } from './AgentPortrait.tsx'
import { roofOf } from '../../data/roofs.ts'
import { nearestFloor, onFloor, reachMap } from '../../engine/reach.ts'
import { PlanDetail } from './PlanDetail.tsx'
import type { AgentMark, Board, BoardState, MarkColor } from './board.ts'
import { allyOf, changeBoard, EMPTY_BOARD, isAgentMark, keepTeam, moveMark, putAlly, recolor, removeFrom, tint, undoBoard } from './board.ts'
import { AgentMarkDetail } from './AgentMarkDetail.tsx'
import { EnemyPhases } from './EnemyPhases.tsx'
import { LineupList } from './LineupList.tsx'
import { RivalCard } from './RivalCard.tsx'
import { CallScreen } from '../next/CallScreen.tsx'
import { MatchPlan } from '../next/MatchPlan.tsx'
import { PlanLayer } from '../next/PlanLayer.tsx'
import { planBox } from '../next/planBox.ts'
import { useNextStep } from '../next/useNextStep.ts'
import { RivalPhase, RivalSkills } from './RivalPhase.tsx'
import type { RivalChoice } from './useRival.ts'
import { FIRST_CHOICE, PHASE_WINDOWS, useRival } from './useRival.ts'
import { HeatLegend } from '../scout/ScoutLayers.tsx'
import { gunName, isGun, WINDOWS } from '../../data/scout.ts'
import { usePhaseScroll } from '../../hooks/usePhaseScroll.ts'
import type { InspectAt } from './InspectCard.tsx'
import { InspectCard } from './InspectCard.tsx'
import { LayerMenu } from './LayerMenu.tsx'
import { MarkTools } from './MarkTools.tsx'
import type { Tool } from './tools.ts'
import { colorInUse, effectTool, isUndoKey, lineTool } from './tools.ts'
import type { SharedPlan } from './saved.ts'
import { boardKey, keepShared, loadSaved, storeSaved, writeShared } from './saved.ts'
import { SharePlan } from './SharePlan.tsx'
import { Clips } from './Clips.tsx'
import type { Cloud } from '../../data/cloud.ts'
import { matchClips, skillClips } from '../../data/cloud.ts'
import type { PlanItem } from './plan.ts'
import { choosePlanItem, makePlanItem, movePlanItem, ownerOf, proSpotNear } from './plan.ts'
import type { Armed } from './RosterPanel.tsx'
import { RosterPanel } from './RosterPanel.tsx'
import { AgentTimeline } from './AgentTimeline.tsx'
import { RoundBar } from './RoundBar.tsx'
import { SpotRow } from './SpotRow.tsx'
import type { PointOnMap } from './TacticsMap.tsx'
import { TacticsMap } from './TacticsMap.tsx'
import { TacticDetail } from './TacticDetail.tsx'
import { StepCaption } from './StepList.tsx'
import { tacticSteps } from '../../data/tacticSteps.ts'

/** A map and a team of agents to open with. */
export interface TacticsStart {
  readonly mapId: string
  readonly roster: readonly string[]
  /** A pro spot to open on that map. */
  readonly tacticId?: string
}

interface TacticsViewProps {
  readonly side: Side
  readonly onSide: (side: Side) => void
  readonly start: TacticsStart | null
  readonly cloud: Cloud
  /** The guide is open. It points at the side panels, so they show even when hidden. */
  readonly guiding: boolean
  /** A plan opened from a link. It is shown without touching the one saved here. */
  readonly shared: SharedPlan | null
  readonly onCloseShared: () => void
}

/** Angle of a throw towards the top of the map, where defenders start. */
const UP = -Math.PI / 2

/** What the panel on the right lists. */
type Tab = 'timeline' | 'rosters' | 'enemies'
const TABS: readonly (readonly [Tab, string])[] = [['timeline', 'Timeline'], ['rosters', 'Rosters'], ['enemies', 'Enemies']]
const NO_ENEMIES: readonly never[] = []

const SITE_LABELS: Readonly<Record<TacticSite, string>> = { a: 'A', mid: 'Mid', b: 'B', c: 'C' }

const usedIn = (t: Tactic, phase: Phase) => (t.when[phase] ?? 0) >= MIN_PHASE_USES

/** Map picker and loading; the panels below only ever see a loaded map. */
export function TacticsView({ side, onSide, start, cloud, guiding, shared, onCloseShared }: TacticsViewProps) {
  const [saved] = useState(() => shared?.saved ?? loadSaved())
  const [mapId, setMapId] = useState(start?.mapId ?? saved?.mapId ?? 'haven')
  const [map, setMap] = useState<MapTactics | null>(null)
  const [failed, setFailed] = useState(false)
  /** Goes up to load the same map again after it failed. */
  const [tries, setTries] = useState(0)
  // Kept here so they survive a map change. Null until the first map suggests a team.
  const [roster, setRoster] = useState<readonly string[] | null>(start?.roster ?? saved?.roster ?? null)
  const [showPros, setShowPros] = useState(saved?.showPros ?? false)
  const [showEnemies, setShowEnemies] = useState(saved?.showEnemies ?? false)
  const [choice, setChoice] = useState(FIRST_CHOICE)
  const [boards, setBoards] = useState<Readonly<Record<string, BoardState>>>(() =>
    Object.fromEntries(Object.entries(saved?.boards ?? {}).map(([key, board]) => [key, { ...EMPTY_BOARD, ...board }])),
  )

  const latest = useEffectEvent(() => {
    if (shared === null) storeSaved({ mapId, roster, showPros, showEnemies, boards })
  })
  useEffect(() => {
    // A drag changes the board many times a second, so wait for a pause.
    const timer = setTimeout(latest, 300)
    return () => clearTimeout(timer)
  }, [mapId, roster, showPros, showEnemies, boards])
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
  }, [mapId, tries])

  const picker = (
    <section className="panel__section" data-guide="map">
      <label className="tac-map">
        <span className="panel__title">Map</span>
        <select
          value={mapId}
          onChange={(event) => {
            setFailed(false)
            setMapId(event.target.value)
          }}
        >
          {/* Groups, so the closed box only has to fit the name of the map. */}
          {[true, false].map((current) => (
            <optgroup key={String(current)} label={current ? 'In ranked now' : 'Not in ranked now'}>
              {TACTIC_MAPS.filter((m) => m.current === current).map((m) => (
                <option key={m.id} value={m.id} disabled={m.load === null}>
                  {m.name}{m.load === null ? ' (not enough matches yet)' : ''}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      <SideSwitch title="Your side" side={side} onSide={onSide} />
    </section>
  )

  if (map === null || failed) {
    return (
      <div className="sandbox tac-view">
        <aside className="panel"><div className="panel__body">{picker}</div></aside>
        <section className="panel tac-wait">
          {failed ? (
            <span>
              Map didn&apos;t load.{' '}
              <button onClick={() => {
                setFailed(false)
                setTries((n) => n + 1)
              }}>Try again</button>
            </span>
          ) : 'Loading map'}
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
      onSide={onSide}
      board={board}
      showPros={showPros} onShowPros={setShowPros}
      showEnemies={showEnemies} onShowEnemies={setShowEnemies}
      choice={choice} onChoice={(change) => setChoice((c) => ({ ...c, ...change }))}
      onBoard={(change) => setBoards((all) => ({ ...all, [key]: change(all[key] ?? EMPTY_BOARD) }))}
      cloud={cloud}
      guiding={guiding}
      firstId={start !== null && start.mapId === map.id ? (start.tacticId ?? null) : null}
      shareText={writeShared({ side, saved: { mapId: map.id, roster: team, showPros, showEnemies, boards: { [key]: board } } })}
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
  readonly onSide: (side: Side) => void
  readonly picker: ReactNode
  readonly roster: readonly string[]
  readonly onRoster: (roster: readonly string[]) => void
  readonly board: BoardState
  readonly onBoard: (change: (board: BoardState) => BoardState) => void
  /** Off leaves only the user's own plan on the map. */
  readonly showPros: boolean
  readonly onShowPros: (show: boolean) => void
  /** Where the enemy team, or Cloud9, usually stands. */
  readonly showEnemies: boolean
  readonly onShowEnemies: (show: boolean) => void
  readonly choice: RivalChoice
  readonly onChoice: (change: Partial<RivalChoice>) => void
  readonly cloud: Cloud
  readonly guiding: boolean
  /** This map and side as text, for a share link. */
  readonly shareText: string
  /** Shown first when this is a shared plan, which is not saved here. */
  readonly notice: ReactNode
  /** The pro spot to open with. */
  readonly firstId: string | null
}

function LoadedTactics({ map, side, onSide, picker, roster, onRoster, board, onBoard, showPros, onShowPros, showEnemies, onShowEnemies, choice, onChoice, cloud, guiding, shareText, notice, firstId }: LoadedTacticsProps) {
  const view = useViewport(MAP_SIZE)
  const [hints, onHints] = useHints()
  const [borders, onBorders] = useBorders()
  const [logos, onLogos] = useLogos()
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
  const [tab, setTab] = useState<Tab>(firstId === null ? 'enemies' : 'timeline')
  const [wide, setWide] = useState(false)
  /** The phase scrolled to on the right. It lights up spots, but hides none. */
  const [near, setNear] = useState<Phase | null>(null)
  const [hoveredEnemy, setHoveredEnemy] = useState<string | null>(null)
  /** An enemy on the map was clicked: its team's rosters are open there. */
  const [inspectAt, setInspectAt] = useState<InspectAt | null>(null)
  const [skillHover, setSkillHover] = useState<{ readonly key: string; readonly of: unknown } | null>(null)
  /** A pro spot opened as an answer to a habit. It shows also when its agent isn't on the team. */
  const [idea, setIdea] = useState<Tactic | null>(null)
  const [dragging, setDragging] = useState(false)
  const pointRef = useRef<PointOnMap | null>(null)
  const [combosOnly, setCombosOnly] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(firstId)
  const [comboIndex, setComboIndex] = useState(0)
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const [armed, setArmed] = useState<Armed | null>(null)
  const [planId, setPlanId] = useState<string | null>(null)
  const [tool, setTool] = useState<Tool>('move')
  const [color, setColor] = useState<MarkColor | null>(null)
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
  const selected = tactics.find((t) => t.id === selectedId) ?? (idea?.id === selectedId ? idea : null)
  const steps = useMemo(
    () => (selected === null ? [] : tacticSteps(map, reach, selected, selected.combos[comboIndex] ?? null)),
    [map, reach, selected, comboIndex],
  )
  // Five agents have too many spots for one map, so the team view shows the best ones.
  const shown = useMemo(() => {
    // A spot opened from the user's own skill still shows, alone.
    if (!showPros || tab === 'enemies') return selected === null ? [] : [selected]
    if (agent !== null) return selected === null || tactics.includes(selected) ? tactics : [...tactics, selected]
    const used = near === null ? [] : bestPerAbility(tactics.filter((t) => usedIn(t, near)), near)
    return [...new Set([...bestPerAbility(tactics, phase), ...used, ...(selected === null ? [] : [selected])])]
  }, [agent, tactics, phase, near, selected, showPros, tab])
  const lit = useMemo(
    () => (near === null ? null : new Set(shown.filter((t) => usedIn(t, near)).map((t) => t.id))),
    [shown, near],
  )
  const now = phase ?? near
  const busy = useMemo(
    () =>
      now === null ? [] : roster.filter((id) =>
        filterTactics(pool, { agent: id, side, site, ability: null, phase: now, combosOnly }).length > 0),
    [pool, roster, side, site, now, combosOnly],
  )
  // The enemy list always starts on a phase. The timeline starts on the whole round.
  const enemyPhase = now ?? 'setup'
  const rival = useRival(map, side, tab === 'enemies' ? enemyPhase : now, choice, reach)
  const calm = tab === 'enemies' && near === null && rival.insight === null && !rival.filtered
  const next = useNextStep(rival, map, roster)
  const [compare, setCompare] = useState(false)
  const [screen, setScreen] = useState<'call' | 'plan' | null>(null)
  const closeScreen = useCallback(() => setScreen(null), [])
  // While an answer is open, the map shows only that. A pro spot or the user's own skill comes first.
  const step = selected === null && planId === null && markId === null && tab !== 'rosters' ? next.plan : null
  // A row can go away under the pointer, so what was pointed at only counts for the skills and time it was in.
  const hoveredSkill = skillHover?.of === rival.full ? skillHover.key : null
  const setHoveredSkill = (key: string | null) => setSkillHover(key === null ? null : { key, of: rival.full })
  /** Where the skills of a spot go, while it is pointed at. */
  const spotGoals = useMemo(() => (hoveredSkill === null ? NO_ENEMIES : rival.everyGoal.filter((g) => g.spotKey === hoveredSkill).slice(0, 3)), [rival.everyGoal, hoveredSkill])
  const enemies = showEnemies && tab !== 'rosters' ? rival.pinsIn(enemyPhase) : NO_ENEMIES
  const skillsShown = rival.data !== null && tab !== 'rosters'
  const spots = skillsShown && step === null && choice.numbers ? (calm ? rival.habitPins : rival.pins) : NO_ENEMIES
  const rivalColor = rival.mine ? 'var(--tac-plan)' : 'var(--tac-enemy)'
  const guide = phase === null || agent === null ? null : phaseGuide(map, agent, side, phase)
  const planItem = plan.find((item) => item.id === planId) ?? null
  const mark = marks.find((m) => m.id === markId) ?? null
  const drawn = mark !== null && mark.kind !== 'ally' ? mark : null
  const marked = mark !== null && isAgentMark(mark) ? mark : null
  const listed = selected === null && planItem === null && marked === null
  const { ref: listRef, onScroll, scrollTo } = usePhaseScroll<Phase>(listed ? (tab === 'timeline' ? `timeline ${agent} ${phase}` : tab) : null, setNear, tab === 'enemies')
  const newId = () => `mine-${Date.now()}-${nextId.current++}`

  const addItem = (id: string, name: string, from: Vec2, angle: number, by?: AgentMark) => {
    const made = makePlanItem(reach, newId(), id, name, from, angle)
    if (made === null) return
    keepItem(by === undefined ? made : { ...made, [by.kind]: by.id })
  }

  const keepItem = (item: PlanItem) => {
    update((b) => ({ ...b, plan: [...b.plan, item] }))
    setSelectedId(null)
    setMarkId(null)
    setPlanId(item.id)
    setArmed(null)
  }

  const select = (id: string | null) => {
    // Something else was opened, so the next click no longer places an agent.
    if (id !== null) setTool('move')
    setSelectedId(id)
    setPlanId(null)
    setMarkId(null)
    setComboIndex(0)
    setHoveredId(null)
    setInspectAt(null)
  }

  const pickPhase = (next: Phase | null) => {
    if (tab === 'enemies') {
      setNear(next)
      if (next !== null) scrollTo(next)
    } else {
      setPhase(next)
      setNear(null)
    }
  }
  const pickWindow = (w: number | null) => {
    if (w === 2 || w === 3) rival.setMid(w)
    pickPhase(w === null ? null : STAGES.find((p) => PHASE_WINDOWS[p]!.includes(w))!)
  }
  const pickTab = (next: Tab) => {
    // The enemy list always shows every phase, so a picked phase becomes the one it starts on.
    setNear(next === 'enemies' ? now : null)
    setPhase(null)
    setHoveredId(null)
    setHoveredEnemy(null)
    setInspectAt(null)
    setTab(next)
  }
  const pickRoster = (next: readonly string[]) => {
    onRoster(next)
    update((b) => keepTeam(b, next))
    select(null)
  }
  const putOnMap = (id: string, point: Vec2) => {
    const at = nearestFloor(reach, point, 2 * reach.metre)
    if (at === null) return
    const markId = allyOf(board, id)?.id ?? newId()
    update((b) => putAlly(reach, b, markId, id, at))
    select(null)
    setTool('move')
    setArmed(null)
    setMarkId(markId)
  }

  const pickTool = (next: Tool) => {
    setTool(next)
    setArmed(null)
    if (next !== 'move') select(null)
  }
  const pickColor = (next: MarkColor) => {
    setColor(next)
    if (drawn !== null) update((b) => ({ ...b, marks: b.marks.map((m) => (m.id === drawn.id ? recolor(m, next) : m)) }))
  }
  const effect = effectTool(tool)
  const carried = typeof tool === 'object' && 'ally' in tool ? tool.ally : null
  const look = lineTool(tool)
  const drawing = look === null ? null : { ...look, ...tint(color) }
  const place = (at: Vec2) => {
    if (armed !== null) {
      addItem(armed.agent, armed.ability, at, side === 'attack' ? UP : -UP)
    } else if (tool === 'kill' || tool === 'cross') {
      update((b) => ({ ...b, marks: [...b.marks, { id: newId(), kind: tool, at, ...tint(color) }] }))
    } else if (effect !== null) {
      update((b) => ({ ...b, marks: [...b.marks, { id: newId(), kind: 'effect', effect, at, ...tint(color) }] }))
    } else if (carried !== null) {
      putOnMap(carried, at)
    } else if (typeof tool === 'object' && 'enemy' in tool && onFloor(reach, at)) {
      const added: AgentMark = { id: newId(), kind: 'enemy', agent: tool.enemy, at, ...tint(color) }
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

  // Move the map to the answer when one opens, and back when it closes.
  // With a plan open, the left list lights up the agents who act in it.
  const actors = useMemo(() => {
    if (step === null) return null
    const agents = step.route === 'through' ? [...step.tools.map((t) => t.agent), ...(step.smoke === null ? [] : [step.smoke.agent])] : []
    return agents.length > 0 ? agents : null
  }, [step])
  const stepKey = step === null ? null : `${step.id} ${step.route}`
  const showStep = useEffectEvent(() => {
    if (step === null) return
    const box = planBox(step, map)
    focusOn({ x: box.x + box.size / 2, y: box.y + box.size / 2 }, Math.min(1.9, Math.max(1, MAP_SIZE / (1.15 * box.size))))
  })
  useEffect(() => {
    if (stepKey === null) return
    showStep()
    return reset
  }, [stepKey, reset])

  const ownPlan = plan.filter((item) => item.enemy === undefined)
  const pickedId = planItem?.id ?? mark?.id ?? null
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if ((event.key === 'Delete' || event.key === 'Backspace') && pickedId !== null) remove(pickedId)
    if (isUndoKey(event)) {
      event.preventDefault()
      onBoard(undoBoard)
    }
  })
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      // Keys belong to an open dialog: Backspace in its search must not delete a mark.
      if (document.querySelector('[aria-modal="true"]') !== null) return
      onKey(event)
      if (event.key === 'Escape') {
        setSelectedId(null)
        setPlanId(null)
        setMarkId(null)
        setArmed(null)
        setTool('move')
      }
      // The sandbox stays mounted underneath; don't let undo reach it from here.
      if (isUndoKey(event) || ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z')) event.stopImmediatePropagation()
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [])

  const card = (
    <RivalCard
      rival={rival} map={map} mapName={map.name} reach={reach} onChoice={onChoice}
      hovered={hoveredSkill} onHover={setHoveredSkill}
      onWindow={pickWindow}
      onIdea={(t) => {
        setIdea(t)
        select(t.id)
      }}
      next={next} compare={compare} onCompare={setCompare}
      onSwap={(from, to) => {
        pickRoster(roster.map((id) => (id === from ? to : id)))
        next.again()
      }}
      onCall={() => setScreen('call')} onPrint={() => setScreen('plan')}
    />
  )
  const rivalIn = (p: Phase) => showEnemies && (
    <RivalPhase
      rival={rival} phase={p} hovered={hoveredSkill} onHover={setHoveredSkill}
      hoveredPlace={hoveredEnemy} onPlace={setHoveredEnemy}
    />
  )

  return (
    <div className="sandbox tac-view" data-wide={(wide && !guiding) || undefined}>
      {hints && <Hints />}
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
            onRoster={pickRoster}
            phase={step !== null ? (actors === null ? null : now ?? 'setup') : showPros && tab !== 'enemies' ? now : null} busy={actors ?? busy}
            onDrag={setDragging}
            onDrop={(id, event) => {
              const point = pointRef.current?.(event) ?? null
              if (point !== null) putOnMap(id, point)
            }}
            carried={carried}
            onCarry={(id) => pickTool({ ally: id })}
            focus={agent}
            onFocus={(id) => {
              setFocus(id)
              setAbility(null)
              setNear(null)
              pickTool(id === null ? 'move' : { ally: id })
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
        </div>
      </aside>

      <section className="panel">
        {/* The calm view counts the whole round, so no phase is lit, unless a layer that shows one phase is on. */}
        <RoundBar side={side} phase={phase} near={tab !== 'enemies' ? near : calm && !showEnemies && !choice.heat ? null : enemyPhase} onPhase={pickPhase} tactics={shown} hoveredId={hoveredId ?? selected?.id ?? null} />
        <TacticsMap
          map={map}
          side={side}
          showBorders={borders}
          tactics={step === null ? shown : NO_ENEMIES}
          layer={(size) => step !== null && <PlanLayer next={next} map={map} size={size} compare={compare} />}
          phase={now}
          lit={lit}
          faded={dragging || marks.some((m) => m.kind === 'ally')}
          enemies={step === null ? enemies : NO_ENEMIES}
          hoveredEnemy={hoveredEnemy}
          enemyWho={rival.team?.name ?? 'Enemies'}
          enemyAgents={rival.agentsIn(enemyPhase)}
          onEnemyHover={setHoveredEnemy}
          onInspect={rival.data === null ? undefined : setInspectAt}
          heatColor={rival.mine ? 'own' : 'enemy'}
          enemyWhen={phaseLabel(enemyPhase, side)}
          heatAbout={`${rival.mine ? 'Your team' : 'Enemies'} ${isGun(rival.filter.show) ? `held the ${gunName(rival.filter.show)}` : 'used skills'}`}
          hints={hints}
          enemyColor={rivalColor}
          heat={skillsShown && choice.heat ? rival.cells : NO_ENEMIES}
          skillSpots={spots}
          goals={skillsShown && step === null && choice.ends ? (rival.isPicked ? rival.goals : spotGoals) : NO_ENEMIES}
          goalPlayers={rival.data?.players ?? NO_ENEMIES}
          goalNumbers={choice.numbers}
          goalTeam={rival.team?.name ?? ''}
          hoveredSkill={hoveredSkill}
          onSkillHover={setHoveredSkill}
          pointRef={pointRef}
          selectedId={selected?.id ?? null}
          steps={steps}
          onKeep={(item) => keepItem({ ...item, id: newId() })}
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
          drawing={drawing}
          onDraw={(points) => {
            if (drawing !== null) update((b) => ({ ...b, marks: [...b.marks, { id: newId(), kind: 'line', points, ...drawing }] }))
          }}
          placing={armed !== null || tool === 'kill' || tool === 'cross' || effect !== null || (typeof tool === 'object' && carried === null)}
          carrying={carried !== null}
          onPlace={place}
        >
          {inspectAt !== null && <InspectCard key={`${inspectAt.x} ${inspectAt.y}`} at={inspectAt} rival={rival} mapName={map.name} onClose={() => setInspectAt(null)} />}
          <MarkTools
            tool={tool} onTool={pickTool}
            color={colorInUse(tool, color, drawn)} onColor={pickColor}
            canUndo={board.past.length > 0} onUndo={() => onBoard(undoBoard)}
            canClear={plan.length + marks.length > 0}
            onClear={clear}
          />
          {step !== null && (
            <button className="next-close" onClick={rival.clearFilter}><X size={14} /> Show everything</button>
          )}
          <div className="tac-foot">
            {steps.length > 1 && <StepCaption steps={steps} />}
            {steps.length < 2 && step === null && skillsShown && !isGun(rival.filter.show) && (
              <>
                {choice.ends && <GoalElsewhere rival={rival} onWindow={pickWindow} />}
                <GoalCaption rival={rival} map={map} reach={reach} />
              </>
            )}
          </div>
          <div className="canvas-toolbar">
            <LayerMenu
              layers={[
                {
                  name: 'Pro tactics', icon: <GameIcon name="combo" size={16} />, on: showPros,
                  about: 'Where pros use each skill of your team, and when.',
                  onChange: (on) => {
                    onShowPros(on)
                    if (!on) setCombosOnly(false)
                    if (on && tab === 'enemies') pickTab('timeline')
                    if (selected !== null) select(null)
                  },
                },
                ...(showPros ? [{
                  name: 'Team combos only', icon: <Link2 size={16} />, on: combosOnly,
                  about: `Only show pro spots paired with another agent in your team.${tab === 'enemies' ? ' Pro spots show on the Timeline tab, so this opens it.' : ''}`,
                  onChange: (on: boolean) => {
                    setCombosOnly(on)
                    if (tab === 'enemies') pickTab('timeline')
                  },
                }] : []),
                {
                  name: rival.mine ? 'Cloud9' : 'Enemies', icon: <GameIcon name="clutch" size={16} />, on: showEnemies, onChange: onShowEnemies,
                  about: rival.roster === null
                    ? `Where ${rival.mine ? 'your team' : 'enemies'} usually stand. 40% = someone is there 40% of the time.`
                    : `The five agents of the roster you picked, each where it usually stands. 40% = it is there 40% of the time.`,
                },
                {
                  name: 'Heatmap', icon: <Flame size={16} />, on: choice.heat, onChange: (heat) => onChoice({ heat }), disabled: rival.team === null,
                  about: rival.team === null ? 'Pick a team on the right first.' : `${rival.mine ? 'Green: where your team' : 'Red: where enemies'} used skills. Darker = more often.`,
                },
                {
                  name: 'Numbers', icon: <Hash size={16} />, on: choice.numbers, onChange: (numbers) => onChoice({ numbers }), disabled: rival.team === null,
                  about: rival.team === null ? 'Pick a team on the right first.' : `${calm ? 'Where the first habits in the list happen.' : `The spots ${rival.mine ? 'your team uses' : 'enemies use'} most for skills.`} 42/69 = in 42 of 69 rounds.`,
                },
                {
                  name: 'Skill ends', icon: <Crosshair size={16} />, on: choice.ends, onChange: (ends) => onChoice({ ends }), disabled: rival.team === null,
                  about: rival.team === null ? 'Pick a team on the right first.' : 'Pick a skill to see lines from the player to where it goes. This is our estimate.',
                },
                {
                  name: 'Borders', icon: <SquareDashed size={16} />, on: borders, onChange: onBorders,
                  about: BORDERS_ABOUT,
                },
                {
                  name: 'Team logos', icon: <Shield size={16} />, on: logos, onChange: onLogos,
                  about: LOGOS_ABOUT,
                },
                {
                  name: 'Hints', icon: <MessageCircleQuestion size={16} />, on: hints, onChange: onHints,
                  about: 'These boxes that explain what you point at.',
                },
              ]}
            />
            <button onClick={view.zoomIn} aria-label="Zoom in" title="Zoom in"><Plus size={14} /></button>
            <button onClick={view.zoomOut} aria-label="Zoom out" title="Zoom out"><Minus size={14} /></button>
            <button onClick={view.reset} aria-label="Reset view" title="Reset zoom and pan"><RotateCcw size={14} /></button>
            <button className="tac-wide" onClick={() => setWide(!wide)} aria-label={wide ? 'Show panels' : 'Hide panels'} title={wide ? 'Show panels' : 'Hide panels'}>
              {wide ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
            </button>
          </div>
        </TacticsMap>
        {/* Under the map, not over it, so it never covers a place. */}
        <MapStrip
          chips={step !== null ? (
            <>
              <span><i className="map-dot map-dot--them" /> Them</span>
              <span><i className="map-dot" /> Us</span>
              {step.op !== null && <span><i className="map-dot map-dot--view" /> What the sniper sees</span>}
              <span>Numbers match the steps</span>
            </>
          ) : (
            <>
              <span><i className="map-dot" /> My plan</span>
              {(enemies.length > 0 || spots.length > 0 || marks.some((m) => m.kind === 'enemy')) && (
                <span className={rival.mine ? 'tac-mine' : undefined}><i className="map-dot map-dot--them" /> {rival.mine ? 'Cloud9 spot' : 'Enemy spot'}</span>
              )}
              {spots.length > 0 && <span>5/9 = 5 of 9 rounds</span>}
              {enemies.length > 0 && <span>{rival.team?.name ?? 'Enemies'}: {phaseLabel(enemyPhase, side).toLowerCase()}, {fromText(rival.roundsIn(enemyPhase))}</span>}
            </>
          )}
        >
          {showPros && tab !== 'enemies' && (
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
          {(enemies.length > 0 || marks.some((m) => m.kind === 'enemy')) && (
            <span className={rival.mine ? 'tac-mine' : undefined}>
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden>
                <circle cx="12" cy="12" r="8" fill="none" stroke="var(--tac-enemy)" strokeWidth="2.4" />
              </svg>
              {enemies.length === 0 ? 'Enemy' : `${rival.team?.name ?? 'Enemy'}, and how often ${rival.roster === null ? 'one' : 'each agent'} is there`}
            </span>
          )}
          {skillsShown && (choice.heat || choice.numbers) && (
            <span className="tac-heat-key">
              <TeamBadge name={rival.team!.name} size={20} />
              <GameIcon name={rival.mine ? 'combo' : 'clutch'} size={14} />
              Where {rival.mine ? 'your team' : 'enemies'} {isGun(rival.filter.show) ? `held the ${gunName(rival.filter.show)}` : 'used skills'} ({rival.team!.name}, {calm && choice.numbers ? `whole round${choice.heat ? `; heatmap: ${phaseLabel(enemyPhase, side).toLowerCase()}` : ''}` : rival.window === null ? 'whole round' : WINDOWS[rival.window]!.toLowerCase()}):
              {choice.heat && <HeatLegend color={rival.mine ? 'own' : 'enemy'} />}
              {choice.numbers && <span>5/9 = there in 5 of 9 rounds</span>}
            </span>
          )}
          {skillsShown && choice.ends && rival.goals.length > 0 && (
            <GoalKey goal={rival.goals[0]!} color={rivalColor}>Agent = where they stand. Skill icon = where it goes, our estimate</GoalKey>
          )}
          {showPros && tab !== 'enemies' && (
            <span className="tac-dim">
              1:12 = round time · +12 s = after plant · Pre = before round
            </span>
          )}
          <MapCredit />
        </MapStrip>
      </section>

      <aside className="panel" data-guide="lists">
        {listed && (
          <div className="tabs" role="tablist" aria-label="Pro data">
            {TABS.map(([id, label]) => (
              <button key={id} role="tab" aria-selected={tab === id} onClick={() => pickTab(id)}>{label}</button>
            ))}
          </div>
        )}
        <div
          className="panel__body" key={selected?.id ?? planItem?.id ?? marked?.id ?? tab}
          ref={listRef} onScroll={onScroll}
        >
          {selected !== null ? (
            <TacticDetail
              map={map}
              tactic={selected}
              comboIndex={comboIndex}
              steps={steps}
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
                setNear(null)
                setTab('timeline')
                setCombosOnly(false)
                select(id)
              }}
              onDelete={() => remove(planItem.id)}
              onChoose={(choice) =>
                update((b) => ({ ...b, plan: b.plan.map((item) => (item.id === planItem.id ? choosePlanItem(reach, item, choice) : item)) }))
              }
              onBack={() => {
                setPlanId(null)
                setMarkId(ownerOf(planItem) ?? null)
              }}
            />
          ) : marked !== null ? (
            <AgentMarkDetail
              map={map} mark={marked} skills={plan.filter((item) => ownerOf(item) === marked.id)}
              onAdd={(ability) => {
                // Enemies face the other way. Fan out, so two skills don't cover each other.
                const up = (side === 'attack') === (marked.kind === 'ally')
                const n = plan.filter((item) => ownerOf(item) === marked.id).length
                const turn = Math.ceil(n / 2) * (n % 2 === 0 ? 0.5 : -0.5)
                addItem(marked.agent, ability, marked.at, (up ? UP : -UP) + turn, marked)
              }}
              onPick={(id) => {
                select(null)
                setPlanId(id)
              }}
              onDelete={() => remove(marked.id)}
              onBack={() => select(null)}
            />
          ) : tab === 'rosters' ? (
            <LineupList play={map.proPlay} mapName={map.name} roster={roster} onRoster={pickRoster} />
          ) : tab === 'enemies' ? (
            <>
              {card}
              <EnemyPhases
                badge={rival.team?.name} who={rival.team?.name ?? (side === 'attack' ? 'defenders' : 'attackers')} mine={rival.mine}
                roster={rival.roster} agentsIn={rival.agentsIn} placesIn={rival.placesIn} roundsIn={rival.roundsIn}
                side={side} phase={enemyPhase} onPhase={setNear}
                hovered={hoveredEnemy} onHover={setHoveredEnemy}
                extra={(p) => <RivalSkills rival={rival} phase={p} hovered={hoveredSkill} onHover={setHoveredSkill} />}
              />
              <p className="tac-source" title={map.source.events.join(', ')}>
                From {map.source.matches} pro matches on {map.name}. Data: GRID.
              </p>
            </>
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
              {showPros && guide !== null && agent !== null && phase !== null && (
                <div className="tac-guide">
                  <GameIcon name={phase} /> <strong>{phaseLabel(phase, side)}</strong> · {phaseHint(phase)}
                  {guide.total === 0 ? (
                    <p>Pros don't use {agentName(agent)} here.</p>
                  ) : (
                    <p>
                      Most used: {guide.abilities.map((a) => `${abilityName(a.ability)} (${a.pct}%)`).join(', ')}.
                      <SampleCountBadge n={guide.total} of="uses" /> {guide.total < LOW_SAMPLE_THRESHOLD && 'Low sample'}
                    </p>
                  )}
                  {tactics.length === 0 && guide.total > 0 && <p>No common spot.</p>}
                </div>
              )}
              {showPros && tactics.length === 0 && guide === null && roster.length > 0 && (
                <p className="tac-dim">No spots here. Try another area or ability.</p>
              )}
              {card}
              {phase === null ? (
                (showEnemies || (showPros && tactics.length > 0)) && (
                  <AgentTimeline
                    agent={agent} side={side} near={near} tactics={tactics} spotsShown={showPros && tactics.length > 0} extra={rivalIn}
                    onSelect={select} onHover={setHoveredId} onPhase={pickPhase}
                  />
                )
              ) : (
                <div className="stack">
                  <button className="tac-back" onClick={() => pickPhase(null)}><ArrowLeft size={14} /> Whole round</button>
                  {showPros && [...tactics]
                    .sort((a, b) => b.when[phase]! - a.when[phase]!)
                    .map((t) => (
                      <SpotRow
                        key={t.id} tactic={t} phase={phase} n={t.when[phase]!} time={phase === 'setup' ? null : markerTime(t, phase)}
                        showAgent={agent === null}
                        onSelect={select} onHover={setHoveredId}
                      />
                    ))}
                  {rivalIn(phase)}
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
      {screen === 'call' && rival.team !== null && (
        <CallScreen next={next} map={map} teamName={rival.team.name} side={side} onSide={onSide} onClose={closeScreen} />
      )}
      {screen === 'plan' && rival.team !== null && rival.slice !== null && (
        <MatchPlan next={next} rival={rival} map={map} onClose={closeScreen} />
      )}
    </div>
  )
}
