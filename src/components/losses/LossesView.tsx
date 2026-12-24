import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { Eye, EyeOff, Minus, Plus, RotateCcw } from 'lucide-react'

import type { Loss, LossesFile, Match, Reason } from '../../data/losses.ts'
import { costly, loadLoss, loadLosses, loadLossMap, loadMatches, reasons, sideOf } from '../../data/losses.ts'
import { MAP_SIZE } from '../../data/sampleData.ts'
import type { MapTactics } from '../../data/tactics.ts'
import { nearestFloor, reachMap } from '../../engine/reach.ts'
import { useViewport } from '../../hooks/useViewport.ts'
import type { Side, Vec2 } from '../../types/tactics.ts'
import type { Board, BoardState, LineColor } from '../tactics/board.ts'
import { allyOf, changeBoard, EMPTY_BOARD, moveMark, putAlly, removeFrom, undoBoard } from '../tactics/board.ts'
import { MarkTools } from '../tactics/MarkTools.tsx'
import type { TacticsStart } from '../tactics/TacticsView.tsx'
import type { Tool } from '../tactics/tools.ts'
import { effectTool, isUndoKey, lineTool } from '../tactics/tools.ts'
import { LossList } from './LossList.tsx'
import { LossMap } from './LossMap.tsx'
import { LossReport } from './LossReport.tsx'
import { loadDrawings, storeDrawings } from './savedDrawings.ts'

interface LossesViewProps {
  readonly onOpenTactics: (start: TacticsStart, side: Side) => void
}

/** Cloud9's lost maps: pick one, see why it was lost, and draw how to win it. */
export function LossesView(props: LossesViewProps) {
  const [data, setData] = useState<{ readonly file: LossesFile; readonly matches: readonly Match[] } | null>(null)
  const [picked, setPicked] = useState<Match | null>(null)
  const [mapId, setMapId] = useState<string | null>(null)
  const [ready, setReady] = useState<{ readonly loss: Loss; readonly map: MapTactics } | null>(null)
  const [chosenSide, setChosenSide] = useState<Side | null>(null)
  const [share, setShare] = useState(0)
  const [failed, setFailed] = useState(false)
  /** Goes up with each click on "Try again". */
  const [attempt, setAttempt] = useState(0)
  const [boards, setBoards] = useState<Readonly<Record<string, BoardState>>>(() =>
    Object.fromEntries(Object.entries(loadDrawings()).map(([key, board]) => [key, { ...EMPTY_BOARD, ...board }])))

  useEffect(() => {
    let current = true
    Promise.all([loadLosses(), loadMatches()]).then(
      ([file, matches]) => current && setData({ file, matches }),
      () => current && setFailed(true),
    )
    return () => {
      current = false
    }
  }, [attempt])
  const match = picked ?? data?.matches.find((m) => m.team === '79') ?? null
  useEffect(() => {
    if (match === null) return
    let current = true
    const load = async () => {
      const map = await loadLossMap(match.map)
      if (!current) return
      const loss = await loadLoss(match, map, (next) => current && setShare(next))
      if (current) setReady({ loss, map })
    }
    load().catch(() => current && setFailed(true))
    return () => {
      current = false
    }
  }, [match, attempt])

  const latest = useEffectEvent(() => storeDrawings(boards))
  useEffect(() => {
    // A drag changes the board many times a second, so wait for a pause.
    const timer = setTimeout(latest, 300)
    return () => clearTimeout(timer)
  }, [boards])
  useEffect(() => {
    // Leaving within that pause must not lose the last change.
    window.addEventListener('pagehide', latest)
    return () => {
      window.removeEventListener('pagehide', latest)
      latest()
    }
  }, [])

  const pick = (next: Match) => {
    if (next.id === match?.id) return
    setPicked(next)
    setChosenSide(null)
    setShare(0)
    setFailed(false)
  }
  const shown = ready !== null && ready.loss.id === match?.id ? ready : null
  const side = chosenSide ?? (data !== null && shown !== null ? sideOf(data.file, shown.loss) : 'attack')

  return (
    <div className="sandbox scout">
      {data === null || match === null ? <aside className="panel" /> : (
        <LossList
          matches={data.matches} match={match} onMatch={pick} side={side} onSide={setChosenSide} mapId={mapId}
          onMap={(id) => {
            setMapId(id)
            if (id !== null && id !== match.map) pick(data.matches.find((m) => m.team === match.team && m.map === id)!)
          }}
        />
      )}
      {data === null || shown === null ? (
        <>
          <section className="panel tac-wait" role="status">
            {failed ? (
              <div className="loss-failed">
                <p>The match didn't load. Check your internet.</p>
                <button onClick={() => {
                  setFailed(false)
                  setAttempt(attempt + 1)
                }}>
                  Try again
                </button>
              </div>
            ) : match === null ? 'Loading matches' : `Reading the match: ${Math.round(share * 100)}%`}
          </section>
          <aside className="panel" />
        </>
      ) : (
        <LoadedLoss
          key={shown.loss.id} {...props} file={data.file} loss={shown.loss} map={shown.map} side={side} onSide={setChosenSide}
          boardOf={(of) => boards[`${shown.loss.id}-${of}`] ?? EMPTY_BOARD}
          onBoard={(of, change) => {
            const key = `${shown.loss.id}-${of}`
            setBoards((all) => ({ ...all, [key]: change(all[key] ?? EMPTY_BOARD) }))
          }}
        />
      )}
    </div>
  )
}

interface LoadedLossProps extends LossesViewProps {
  readonly file: LossesFile
  readonly loss: Loss
  readonly map: MapTactics
  readonly side: Side
  readonly onSide: (side: Side) => void
  readonly boardOf: (side: Side) => BoardState
  readonly onBoard: (side: Side, change: (board: BoardState) => BoardState) => void
}

function LoadedLoss({ file, loss, map, side, onSide, boardOf, onBoard, onOpenTactics }: LoadedLossProps) {
  const view = useViewport(MAP_SIZE)
  const [reason, setReason] = useState<Reason | null>(() => costly(reasons(file, loss.league, loss.facts))[0] ?? null)
  const [showDeaths, setShowDeaths] = useState(true)
  const [tool, setTool] = useState<Tool>('move')
  const [color, setColor] = useState<LineColor>('white')
  const [markId, setMarkId] = useState<string | null>(null)
  const nextId = useRef(0)
  const newId = () => `loss-${Date.now()}-${nextId.current++}`

  const reach = useMemo(() => reachMap(map.geometry, map.id === 'abyss'), [map])
  const deaths = useMemo(
    () => (showDeaths ? loss.places[side].map(([name, n, first]) => ({ name, deaths: n, first })) : []),
    [loss, side, showDeaths],
  )
  const board = boardOf(side)
  const { marks } = board
  const mark = marks.find((m) => m.id === markId) ?? null
  const line = mark?.kind === 'line' && mark.wall !== true ? mark : null
  const update = (change: (board: Board) => Board, remember = true) =>
    onBoard(side, (state) => changeBoard(state, change(state), remember))
  const undo = () => onBoard(side, undoBoard)

  const effect = effectTool(tool)
  const look = lineTool(tool)
  const drawing = look === null || look.wall ? look : { ...look, color }
  const pickTool = (next: Tool) => {
    setTool(next)
    if (next !== 'move') setMarkId(null)
  }
  const pickColor = (next: LineColor) => {
    setColor(next)
    if (line !== null) update((b) => ({ ...b, marks: b.marks.map((m) => (m.id === line.id ? { ...line, color: next } : m)) }))
  }
  const place = (at: Vec2) => {
    if (tool === 'kill' || tool === 'cross') {
      update((b) => ({ ...b, marks: [...b.marks, { id: newId(), kind: tool, at }] }))
    } else if (effect !== null) {
      update((b) => ({ ...b, marks: [...b.marks, { id: newId(), kind: 'effect', effect, at }] }))
    } else if (typeof tool === 'object') {
      const floor = nearestFloor(reach, at, 2 * reach.metre)
      if (floor === null) return
      const id = 'ally' in tool ? (allyOf(board, tool.ally)?.id ?? newId()) : newId()
      update((b) => 'ally' in tool
        ? putAlly(reach, b, id, tool.ally, floor)
        : { ...b, marks: [...b.marks, { id, kind: 'enemy', agent: tool.enemy, at: floor }] })
      setTool('move')
      setMarkId(id)
    }
  }
  const remove = (id: string) => {
    update((b) => removeFrom(b, id))
    setMarkId(null)
  }

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    // The smoke practice stays mounted underneath; don't let undo reach it from here.
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') event.stopImmediatePropagation()
    if (isUndoKey(event)) {
      event.stopImmediatePropagation()
      event.preventDefault()
      undo()
    }
    if ((event.key === 'Delete' || event.key === 'Backspace') && mark !== null) remove(mark.id)
    if (event.key === 'Escape') {
      setMarkId(null)
      setTool('move')
    }
  })
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKey(event)
    window.addEventListener('keydown', listen, true)
    return () => window.removeEventListener('keydown', listen, true)
  }, [])

  return (
    <>
      <section className="panel">
        <LossMap
          map={map} metre={reach.metre} deaths={deaths} view={view}
          marks={marks} markId={markId} onMark={setMarkId}
          onMarkMove={(id, part, to, by, first) => update((b) => moveMark(reach, b, id, part, to, by), first)}
          onDelete={remove}
          drawing={drawing}
          onDraw={(points) => {
            if (drawing !== null) update((b) => ({ ...b, marks: [...b.marks, { id: newId(), kind: 'line', points, ...drawing }] }))
          }}
          placing={tool === 'kill' || tool === 'cross' || effect !== null || typeof tool === 'object'}
          onPlace={place}
        >
          <MarkTools
            tool={tool} onTool={pickTool}
            color={line?.color ?? (line === null ? color : 'white')} onColor={pickColor} linePicked={line !== null}
            canUndo={board.past.length > 0} onUndo={undo}
            canClear={marks.length > 0}
            onClear={() => {
              update(() => ({ plan: [], marks: [] }))
              setMarkId(null)
            }}
          />
          <div className="canvas-toolbar">
            <button className="tac-pros" role="switch" aria-checked={showDeaths} onClick={() => setShowDeaths(!showDeaths)}>
              {showDeaths ? <Eye size={14} /> : <EyeOff size={14} />} Deaths {showDeaths ? 'on' : 'off'}
            </button>
            <button onClick={view.zoomIn} aria-label="Zoom in" title="Zoom in"><Plus size={14} /></button>
            <button onClick={view.zoomOut} aria-label="Zoom out" title="Zoom out"><Minus size={14} /></button>
            <button onClick={view.reset} aria-label="Reset view" title="Reset zoom and pan"><RotateCcw size={14} /></button>
          </div>
          <div className="tac-foot">
            <div className="tac-legend">
              {showDeaths && (
                <span className="loss-legend">
                  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden><g className="loss-spot"><circle cx="12" cy="12" r="8" /></g></svg>
                  How many of us died there on {side}
                </span>
              )}
              {deaths.some((d) => d.first > 1) && (
                <span className="loss-legend">
                  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden>
                    <g className="loss-spot"><circle cx="12" cy="12" r="7" /><circle className="loss-spot__first" cx="12" cy="12" r="10.5" /></g>
                  </svg>
                  First death of the round there, 2 or more times
                </span>
              )}
            </div>
            <p className="tac-notice">Art and maps belong to Riot Games. Riot Games does not endorse this app.</p>
          </div>
        </LossMap>
      </section>
      <aside className="panel">
        <div className="panel__body">
          <LossReport
            file={file} loss={loss} map={map} picked={reason}
            onPick={(next) => {
              const same = next.key === reason?.key
              setReason(same ? null : next)
              if (!same) onSide(next.side)
            }}
            onAgent={(agent, enemy) => pickTool(enemy ? { enemy: agent } : { ally: agent })}
            onOpen={(tactic, ourSide) => onOpenTactics(
              { mapId: loss.map, roster: tactic === null ? loss.agents : [tactic.agent], ...(tactic === null ? {} : { tacticId: tactic.id }) },
              ourSide,
            )}
          />
        </div>
      </aside>
    </>
  )
}
