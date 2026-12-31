import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { Minus, Plus, RotateCcw, Sparkles, X } from 'lucide-react'

import { loadMap } from '../../data/allMaps.ts'
import { loadCloud } from '../../data/cloud.ts'
import type { Reason } from '../../data/losses.ts'
import { costly, reasons } from '../../data/losses.ts'
import { roofOf } from '../../data/roofs.ts'
import { MAP_SIZE } from '../../data/sampleData.ts'
import type { MapTactics } from '../../data/tactics.ts'
import { agentName } from '../../data/tactics.ts'
import { mapName } from '../../data/teams.ts'
import { nearestFloor, reachMap } from '../../engine/reach.ts'
import { useDrawings } from '../../hooks/useDrawings.ts'
import { useViewport } from '../../hooks/useViewport.ts'
import type { Side, Vec2 } from '../../types/tactics.ts'
import { useBorders, useHints } from '../common/hint.ts'
import { Fold } from '../common/Fold.tsx'
import { MapCredit } from '../common/MapCredit.tsx'
import { MapStrip } from '../common/MapStrip.tsx'
import { Hints } from '../common/Hints.tsx'
import { AgentMarkDetail } from '../tactics/AgentMarkDetail.tsx'
import type { AgentMark, Board, BoardState, MarkColor } from '../tactics/board.ts'
import { allyOf, changeBoard, EMPTY_BOARD, isAgentMark, moveMark, putAlly, recolor, removeFrom, tint, undoBoard } from '../tactics/board.ts'
import { MarkTools } from '../tactics/MarkTools.tsx'
import { choosePlanItem, makePlanItem, movePlanItem, ownerOf, proSpotNear } from '../tactics/plan.ts'
import { PlanDetail } from '../tactics/PlanDetail.tsx'
import type { TacticsStart } from '../tactics/TacticsView.tsx'
import type { Tool } from '../tactics/tools.ts'
import { colorInUse, effectTool, isUndoKey, lineTool } from '../tactics/tools.ts'
import { BoardPanel } from './BoardPanel.tsx'
import { drawingOf } from './drawingOf.ts'
import { LossPicker } from './LossPicker.tsx'
import type { LossTab } from './LossReport.tsx'
import { LossReport } from './LossReport.tsx'
import { RoundStrip } from './RoundStrip.tsx'
import type { Layers, Owner } from './SandboxPanel.tsx'
import { SandboxPanel } from './SandboxPanel.tsx'
import { SandboxMap } from './SandboxMap.tsx'
import { loadSandbox, storeSandbox } from './savedBoards.ts'
import { useLosses } from './useLosses.ts'

interface SandboxViewProps {
  /** Shows a sample lost match on this tab, for the guide. Nothing of it is saved. */
  readonly sample?: LossTab
  readonly onOpenTactics: (start: TacticsStart, side: Side) => void
}

/** Where a new skill points: attackers start at the bottom of the map. */
const aimOf = (side: Side) => (side === 'attack' ? -Math.PI / 2 : Math.PI / 2)
let made = 0
/** New on every visit too, since boards are saved. */
const newId = () => `box-${Date.now()}-${made++}`

/** Lost matches start off on every visit. Going to another screen and back keeps the choice. */
let lossesOn = false

/** The guide's board: a map Cloud9 lost on, with nothing drawn. */
const SAMPLE: ReturnType<typeof loadSandbox> = { mapId: 'ascent', side: 'attack', boards: {} }

/** A playground: any map, any agents and skills, free drawing, and Cloud9's lost matches as a layer. */
export function SandboxView({ sample, onOpenTactics }: SandboxViewProps) {
  const [saved] = useState(() => (sample === undefined ? loadSandbox() : SAMPLE))
  const [mapId, setMapId] = useState(saved.mapId)
  const [side, setSide] = useState<Side>(saved.side)
  const [layers, setLayers] = useState<Layers>({ losses: lossesOn || sample !== undefined, names: true, board: true })
  const [ownTab, setTab] = useState<LossTab>('rounds')
  const tab = sample ?? ownTab
  const [ai, setAi] = useState(false)
  /** The AI looks at the whole match, not only at the open round. */
  const [whole, setWhole] = useState(false)
  useEffect(() => {
    let current = true
    loadCloud().then((cloud) => current && setAi(cloud.coach), () => undefined)
    return () => {
      current = false
    }
  }, [])
  const [boards, setBoards] = useState<Readonly<Record<string, BoardState>>>(() =>
    Object.fromEntries(Object.entries(saved.boards).map(([key, board]) => [key, { ...EMPTY_BOARD, ...board }])))
  const [loaded, setLoaded] = useState<MapTactics | null>(null)
  const [failed, setFailed] = useState(false)
  const [owner, setOwner] = useState<Owner>('ally')
  const [agent, setAgent] = useState<string | null>(null)
  const [armed, setArmed] = useState<string | null>(null)
  const [tool, setTool] = useState<Tool>('move')
  const [color, setColor] = useState<MarkColor | null>(null)
  const [markId, setMarkId] = useState<string | null>(null)
  const [planId, setPlanId] = useState<string | null>(null)
  /** The reason that is open in the report. Undefined opens the most costly one. */
  const [reason, setReason] = useState<Reason | null | undefined>(undefined)
  /** The round of the lost match that is open. Null opens the first lost one. */
  const [opened, setOpened] = useState<number | 'none' | null>(null)
  const [deathId, setDeathId] = useState<string | null>(null)
  /** Enemies left in the clutch being set up, or null. */
  const [clutch, setClutch] = useState<number | null>(null)
  const dragged = useRef<string | null>(null)
  const [hints, setHints] = useHints()
  const [borders, setBorders] = useBorders()
  const drawings = useDrawings()
  const view = useViewport(MAP_SIZE)

  useEffect(() => {
    let current = true
    loadMap(mapId).then((next) => current && setLoaded(next), () => current && setFailed(true))
    return () => {
      current = false
    }
  }, [mapId])
  const map = loaded?.id === mapId ? loaded : null
  const losses = useLosses(layers.losses, map, mapId, setSide)
  const { loss, file } = losses

  const latest = useEffectEvent(() => {
    if (sample === undefined) storeSandbox({ mapId, side, boards })
  })
  useEffect(() => {
    // A drag changes the board many times a second, so wait for a pause.
    const timer = setTimeout(latest, 300)
    return () => clearTimeout(timer)
  }, [mapId, side, boards])
  useEffect(() => {
    // Leaving within that pause must not lose the last change.
    window.addEventListener('pagehide', latest)
    return () => {
      window.removeEventListener('pagehide', latest)
      latest()
    }
  }, [])

  const reach = useMemo(() => (map === null ? null : reachMap(map.geometry, map.id === 'abyss')), [map])
  const sky = useMemo(
    () => map?.places.map((p) => ({ name: p.name, at: p.position, roof: roofOf(map.id, p.name) })) ?? [],
    [map],
  )
  // The first lost round is open until another one is picked, with our first death in it.
  const round = loss === null || opened === 'none' ? null
    : (loss.rounds.find((r) => r.number === opened) ?? loss.rounds.find((r) => !r.won) ?? null)
  const death = round === null ? null : (round.deaths.find((d) => d.id === deathId) ?? round.deaths.find((d) => d.who.ours) ?? round.deaths[0] ?? null)
  const openReason = reason !== undefined ? reason
    : loss === null || file === null ? null : (costly(reasons(file, loss.league, loss.facts))[0] ?? null)

  const board = boards[mapId] ?? EMPTY_BOARD
  const shown: Board = layers.board ? board : EMPTY_BOARD
  const sketch = useMemo(() => (map === null ? null : drawingOf(shown, map, side)), [map, shown, side])
  const mark = shown.marks.find((m) => m.id === markId) ?? null
  const planItem = shown.plan.find((item) => item.id === planId) ?? null
  const agentMark = mark !== null && isAgentMark(mark) ? mark : null
  const drawn = mark !== null && mark.kind !== 'ally' ? mark : null

  const onBoard = (change: (state: BoardState) => BoardState) =>
    setBoards((all) => ({ ...all, [mapId]: change(all[mapId] ?? EMPTY_BOARD) }))
  const update = (change: (b: Board) => Board, remember = true) => {
    // What is added must be seen.
    if (!layers.board) setLayers((l) => ({ ...l, board: true }))
    onBoard((state) => changeBoard(state, change(state), remember))
  }
  const undo = () => onBoard(undoBoard)
  const select = (next: { readonly mark?: string; readonly plan?: string }) => {
    setMarkId(next.mark ?? null)
    setPlanId(next.plan ?? null)
  }
  const stop = () => {
    setTool('move')
    setArmed(null)
  }
  const changeLayers = (change: Partial<Layers>) => {
    lossesOn = change.losses ?? lossesOn
    setLayers((l) => ({ ...l, ...change }))
  }
  const closeLosses = () => changeLayers({ losses: false })
  const openMatch = () => {
    setReason(undefined)
    setOpened(null)
    setDeathId(null)
    setWhole(false)
  }
  const openRound = (number: number) => {
    setOpened(number)
    setDeathId(null)
    setSide(loss!.rounds[number - 1]!.side)
  }
  const stepDeath = (by: number) => {
    const next = round?.deaths[round.deaths.findIndex((d) => d.id === death?.id) + by]
    if (next !== undefined) setDeathId(next.id)
  }
  const pickMap = (id: string) => {
    if (id === mapId) return
    setFailed(false)
    setMapId(id)
    openMatch()
    stop()
    select({})
    view.reset()
  }

  const effect = effectTool(tool)
  const look = lineTool(tool)
  const drawing = look === null ? null : { ...look, ...tint(color) }
  const pickTool = (next: Tool) => {
    setTool(next)
    setArmed(null)
    if (typeof next === 'object') {
      setOwner('ally' in next ? 'ally' : 'enemy')
      setAgent('ally' in next ? next.ally : next.enemy)
    }
    if (next !== 'move') select({})
  }
  const pickAgent = (id: string, whose: Owner) => pickTool(whose === 'ally' ? { ally: id } : { enemy: id })
  const pickColor = (next: MarkColor) => {
    setColor(next)
    if (drawn !== null) update((b) => ({ ...b, marks: b.marks.map((m) => (m.id === drawn.id ? recolor(m, next) : m)) }))
  }

  /** Puts an agent down, with a skill when one is given. */
  const putAgent = (id: string, whose: Owner, point: Vec2, skill: string | null) => {
    if (reach === null) return
    const at = nearestFloor(reach, point, 2 * reach.metre)
    if (at === null) return
    const there = whose === 'ally' ? allyOf(board, id) : undefined
    const added: AgentMark = { id: there?.id ?? newId(), kind: whose, agent: id, at, ...(whose === 'enemy' ? tint(color) : {}) }
    update((b) => (whose === 'ally' ? putAlly(reach, b, added.id, id, at) : { ...b, marks: [...b.marks, added] }))
    stop()
    select({ mark: added.id })
    if (skill !== null) addSkill(added, skill, true)
    // In a clutch there is one of us, so the enemies come next.
    if (clutch !== null && whose === 'ally') setOwner('enemy')
  }
  const startClutch = (enemies: number | null) => {
    setClutch(enemies)
    stop()
    if (enemies === null) return
    select({})
    // The other agents are dead by then. The drawings stay.
    const last = board.marks.filter((m) => m.kind === 'ally')
    const left = board.marks.filter((m) => m.kind === 'enemy')
    const gone = new Set([...last.slice(1), ...left.slice(enemies)].map((m) => m.id))
    if (gone.size > 0) update((b) => [...gone].reduce(removeFrom, b))
    setOwner(last.length === 0 ? 'ally' : 'enemy')
  }
  /** `together` makes a new agent and its first skill one step for undo. */
  const addSkill = (by: AgentMark, skill: string, together: boolean) => {
    if (reach === null) return
    const theirs: Side = side === 'attack' ? 'defense' : 'attack'
    const item = makePlanItem(reach, newId(), by.agent, skill, by.at, aimOf(by.kind === 'ally' ? side : theirs))
    if (item === null) return
    update((b) => ({ ...b, plan: [...b.plan, { ...item, [by.kind]: by.id }] }), !together)
    stop()
    select({ plan: item.id })
  }
  const pickSkill = (skill: string) => {
    if (agent === null) return
    // The agent may already stand on the map. Then its skill starts there.
    const same = board.marks.filter(isAgentMark).filter((m) => m.kind === owner && m.agent === agent)
    const by = same.find((m) => m.id === (markId ?? (planItem === null ? null : ownerOf(planItem)))) ?? same.at(-1)
    if (by !== undefined) {
      addSkill(by, skill, false)
      return
    }
    setTool('move')
    select({})
    setArmed(armed === skill ? null : skill)
  }
  const place = (at: Vec2) => {
    if (armed !== null && agent !== null) putAgent(agent, owner, at, armed)
    else if (tool === 'kill' || tool === 'cross') update((b) => ({ ...b, marks: [...b.marks, { id: newId(), kind: tool, at, ...tint(color) }] }))
    else if (effect !== null) update((b) => ({ ...b, marks: [...b.marks, { id: newId(), kind: 'effect', effect, at, ...tint(color) }] }))
    else if (typeof tool === 'object') {
      if ('ally' in tool) putAgent(tool.ally, 'ally', at, null)
      else putAgent(tool.enemy, 'enemy', at, null)
    }
  }
  const remove = (id: string) => {
    update((b) => removeFrom(b, id))
    select({})
  }

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (isUndoKey(event)) {
      event.preventDefault()
      undo()
    }
    const picked = mark?.id ?? planItem?.id
    if ((event.key === 'Delete' || event.key === 'Backspace') && picked !== undefined) remove(picked)
    // The arrow keys still move the cursor and the pick inside a field.
    if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && !(event.target as Element).matches('input, select, textarea')) stepDeath(event.key === 'ArrowLeft' ? -1 : 1)
    if (event.key === 'Escape') {
      select({})
      stop()
    }
  })
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKey(event)
    window.addEventListener('keydown', listen)
    return () => window.removeEventListener('keydown', listen)
  }, [])

  const hint =
    armed !== null && agent !== null ? `Click where ${agentName(agent)} stands. Esc to cancel.`
    : typeof tool === 'object' ? 'Now click the map. Esc to cancel.'
    : 'Click an agent, then the map. Or drag it there.'

  const wait = (text: string, retry?: () => void, share?: number) => (
    <div className="sbx-wait" role="status">
      <p>{text}</p>
      {share !== undefined && <span className="sbx-progress"><i style={{ transform: `scaleX(${share})` }} /></span>}
      {retry !== undefined && <button onClick={retry}>Try again</button>}
    </div>
  )
  const lossPanel = () => {
    if (losses.failed) return wait("The match didn't load. Check your internet.", losses.retry)
    if (losses.matches === null || file === null) return wait('Loading matches')
    if (losses.match === null) return wait(`No lost match on ${mapName(mapId)}. Pick one on the left.`)
    if (loss === null || map === null) return wait(`Reading the match: ${Math.round(losses.share * 100)}%`, undefined, losses.share)
    return (
      <LossReport
        file={file} loss={loss} map={map} picked={openReason} tab={tab} ai={ai} onTab={setTab} whole={whole} onWhole={setWhole} drawing={sketch}
        round={round} deathId={death?.id ?? null} follow={opened !== null || deathId !== null} onRound={openRound} onClose={() => setOpened('none')} onDeath={setDeathId}
        onPick={(next) => {
          const same = next.key === openReason?.key
          setReason(same ? null : next)
          if (!same) setSide(next.side)
        }}
        onAgent={(id, enemy) => pickAgent(id, enemy ? 'enemy' : 'ally')}
        onOpen={(tactic, ourSide) => onOpenTactics(
          { mapId, roster: tactic === null ? loss.agents : [tactic.agent], ...(tactic === null ? {} : { tacticId: tactic.id }) },
          ourSide,
        )}
      />
    )
  }
  const detail = () => {
    if (map === null || reach === null) return null
    if (planItem !== null) {
      const pro = planItem.enemy !== undefined || map.spots.length === 0 ? undefined : proSpotNear(map, side, planItem)
      return (
        <PlanDetail
          map={reach} places={sky} item={planItem} pro={pro} clips={[]}
          onPro={(id) => onOpenTactics({ mapId, roster: [planItem.agent], tacticId: id }, side)}
          onChoose={(choice) => update((b) => ({ ...b, plan: b.plan.map((item) => (item.id === planItem.id ? choosePlanItem(reach, item, choice) : item)) }))}
          onDelete={() => remove(planItem.id)}
          onBack={() => select({})}
        />
      )
    }
    if (agentMark !== null) {
      return (
        <AgentMarkDetail
          map={map} mark={agentMark} skills={board.plan.filter((item) => ownerOf(item) === agentMark.id)}
          onAdd={(skill) => addSkill(agentMark, skill, false)} onPick={(id) => select({ plan: id })}
          onDelete={() => remove(agentMark.id)} onBack={() => select({})}
        />
      )
    }
    return layers.losses ? (
      <>
        <div className="loss-bar">
          <span>Lost match analysis</span>
          {ai && loss !== null && tab !== 'chat' && <button className="loss-bar__ai" onClick={() => setTab('chat')}><Sparkles size={14} aria-hidden /> Ask AI</button>}
          <button onClick={closeLosses}><X size={15} aria-hidden /> Close</button>
        </div>
        {lossPanel()}
      </>
    ) : (
      <BoardPanel
        mapName={map.name} board={shown} onMark={(id) => select({ mark: id })} onSkill={(id) => select({ plan: id })}
        onLosses={() => {
          setTab('rounds')
          changeLayers({ losses: true })
        }}
        onAsk={ai ? () => {
          setTab('chat')
          changeLayers({ losses: true })
        } : undefined}
      />
    )
  }

  return (
    <div className="sandbox scout">
      {hints && <Hints />}
      <SandboxPanel
        mapId={mapId} onMap={pickMap} drawings={drawings} side={side} onSide={setSide}
        owner={owner}
        onOwner={(next) => {
          setOwner(next)
          stop()
        }}
        agent={agent} onAgent={(id) => pickAgent(id, owner)}
        armed={armed} onSkill={pickSkill}
        onDragAgent={(id) => {
          dragged.current = id
          setAgent(id)
          stop()
        }}
        hint={hint}
        clutch={clutch} onClutch={startClutch}
        placed={{ ally: shown.marks.filter((m) => m.kind === 'ally').length, enemy: shown.marks.filter((m) => m.kind === 'enemy').length }}
        layers={layers} onLayers={changeLayers}
        hints={hints} onHints={setHints}
        borders={borders} onBorders={setBorders}
      >
        <LossPicker
          matches={losses.matches} teamId={losses.teamId} matchId={losses.match?.id ?? null} mapId={mapId} drawings={drawings}
          onTeam={(id) => {
            const next = losses.pickTeam(id, mapId)
            openMatch()
            if (next !== null) pickMap(next.map)
          }}
          onMatch={(next) => {
            losses.pick(next)
            openMatch()
            pickMap(next.map)
          }}
        />
      </SandboxPanel>
      {map === null || reach === null ? (
        <section className="panel tac-wait">{failed ? "The map didn't load. Reload the page." : 'Loading map'}</section>
      ) : (
        <section className="panel">
          <Fold open={round !== null}>
            {loss !== null && round !== null && (
              <RoundStrip rounds={loss.rounds} round={round} deathId={death?.id ?? null} onRound={openRound} onDeath={setDeathId} onClose={closeLosses} />
            )}
          </Fold>
          <SandboxMap
            map={map} reach={reach} sky={sky} round={round} death={death} onDeath={setDeathId} showNames={layers.names} showBorders={borders} view={view}
            plan={shown.plan} planId={planId} onPlan={(id) => select({ plan: id })}
            onPlanMove={(id, end, point, first) =>
              update((b) => ({ ...b, plan: b.plan.map((item) => (item.id === id ? movePlanItem(reach, item, end, point) : item)) }), first)}
            marks={shown.marks} markId={markId} onMark={(id) => select({ mark: id })}
            onMarkMove={(id, part, to, by, first) => update((b) => moveMark(reach, b, id, part, to, by), first)}
            onNothing={() => select({})}
            onDelete={remove}
            drawing={drawing}
            onDraw={(points) => {
              if (drawing !== null) update((b) => ({ ...b, marks: [...b.marks, { id: newId(), kind: 'line', points, ...drawing }] }))
            }}
            placing={armed !== null || tool === 'kill' || tool === 'cross' || effect !== null || typeof tool === 'object'}
            onPlace={place}
            onDropAgent={(at) => {
              if (dragged.current !== null) putAgent(dragged.current, owner, at, null)
              dragged.current = null
            }}
          >
            <MarkTools
              tool={tool} onTool={pickTool}
              color={colorInUse(tool, color, drawn)} onColor={pickColor}
              canUndo={board.past.length > 0} onUndo={undo}
              canClear={board.plan.length + board.marks.length > 0}
              onClear={() => {
                update(() => ({ plan: [], marks: [] }))
                select({})
              }}
            />
            <div className="canvas-toolbar">
              <button onClick={view.zoomIn} aria-label="Zoom in" title="Zoom in"><Plus size={14} /></button>
              <button onClick={view.zoomOut} aria-label="Zoom out" title="Zoom out"><Minus size={14} /></button>
              <button onClick={view.reset} aria-label="Reset view" title="Reset zoom and pan"><RotateCcw size={14} /></button>
            </div>
          </SandboxMap>
          {/* Under the map, not over it, so it never covers a place. */}
          {round === null ? (
            <div className="map-strip"><MapCredit /></div>
          ) : (
            <MapStrip
              chips={
                <>
                  <span><i className="death-key" data-ours /> Cloud9</span>
                  <span><i className="death-key" /> Enemy</span>
                </>
              }
            >
              <span><i className="death-key" data-ours /> Cloud9</span>
              <span><i className="death-key" /> Enemy</span>
              <span><svg viewBox="0 0 26 12" width="26" height="12" aria-hidden><path d="M1 6h24" stroke="var(--tac-enemy)" strokeWidth="4" /></svg> The shot, from the killer to the player who died</span>
              <span><svg viewBox="0 0 26 12" width="26" height="12" aria-hidden><path d="M1 6h24" stroke="var(--tac-enemy)" strokeWidth="2.5" strokeDasharray="6 4" /></svg> Helped: did damage before, or got the assist</span>
              <span>Dashed ring: used a skill close by just before. It may not have hit</span>
              <span>Small cross: another death of this round. Click it</span>
              <MapCredit />
            </MapStrip>
          )}
        </section>
      )}
      <aside className="panel" data-guide="report">
        <div className="panel__body" key={planItem?.id ?? agentMark?.id ?? losses.match?.id ?? 'board'}><div className="rise">{detail()}</div></div>
      </aside>
    </div>
  )
}
