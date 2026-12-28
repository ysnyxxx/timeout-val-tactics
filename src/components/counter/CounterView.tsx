import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Check, Copy, Eye, Minus, Play, Plus, Printer, RefreshCw, RotateCcw, Send, Target as TargetIcon, Timer } from 'lucide-react'

import type { CounterPlan, OurPlayer, Route } from '../../data/counter.ts'
import { buildCounter, ourAgents, planCall, planText, routeNames, swapFor, withSight } from '../../data/counter.ts'
import type { Insight, Slice } from '../../data/scout.ts'
import { gunName, insights } from '../../data/scout.ts'
import { MAP_SIZE } from '../../data/sampleData.ts'
import { abilityName, agentName } from '../../data/tactics.ts'
import { mapName } from '../../data/teams.ts'
import type { Match } from '../../hooks/useMatch.ts'
import { useViewport } from '../../hooks/useViewport.ts'
import type { Side } from '../../types/tactics.ts'
import { GameIcon } from '../common/GameIcons.tsx'
import { BlueprintWalls } from '../map/BlueprintLayers.tsx'
import { MapBase, MapLabels } from '../map/MapBase.tsx'
import { EvidencePill } from '../scout/ScoutReport.tsx'
import { AbilityIcon } from '../tactics/AbilityIcon.tsx'
import { AgentPortrait } from '../tactics/AgentPortrait.tsx'
import { planBox } from './planBox.ts'
import { PlanMarks } from './PlanMarks.tsx'

/** The habit picked in Scout. */
export interface CounterStart {
  readonly side: Side
  readonly insightId: string
  /** The matches the numbers come from, when Scout shows only some. */
  readonly slice: Slice
}

interface CounterViewProps {
  readonly match: Match
  readonly start: CounterStart | null
  readonly five: readonly OurPlayer[]
  readonly onFive: (player: OurPlayer) => void
  readonly saved: readonly CounterPlan[]
  readonly onSave: (plan: CounterPlan) => void
  readonly onTimeout: () => void
  readonly onScout: () => void
  readonly onPrint: () => void
  readonly onCopy: (text: string) => void
}

const GROW_MS = 1300
const SIDES: readonly (readonly [Side, string])[] = [['defense', 'Defense'], ['attack', 'Attack']]

/** Step 2: see one answer to one habit on the map, change it, and send it to the timeout. */
export function CounterView({ match, start, five, onFive, saved, onSave, onTimeout, onScout, onPrint, onCopy }: CounterViewProps) {
  const { team, mapId, data, map, ours } = match
  const [side, setSide] = useState<Side>(start?.side ?? 'defense')
  const [slice, setSlice] = useState<Slice>(start?.slice ?? data.all)
  const [pickedId, setPickedId] = useState(start?.insightId ?? '')
  const [route, setRoute] = useState<Route>('through')
  const [change, setChange] = useState<{ readonly aim?: number; readonly center?: { x: number; y: number } }>({})
  const [compare, setCompare] = useState(false)
  const [run, setRun] = useState(0)

  const habits = useMemo(() => insights(data, slice, { side, show: 'all', ability: null, player: null, agent: null, window: null })
    .map((insight) => ({ insight, plan: buildCounter({ team, mapId, data, slice, map, side, insight, players: five }) }))
    .filter((h): h is { insight: Insight; plan: CounterPlan } => h.plan !== null), [team, mapId, data, slice, map, side, five])
  const habit = habits.find((h) => h.insight.id === pickedId) ?? habits[0] ?? null
  const plan = useMemo(() => {
    if (habit === null) return null
    const moved = change.aim === undefined && change.center === undefined ? habit.plan : withSight(habit.plan, map, change)
    return { ...moved, route: routeNames(moved) === null ? 'through' as const : route }
  }, [habit, change, route, map])
  const swap = useMemo(() => (plan === null ? null : swapFor(plan, map, five, ourAgents(ours))), [plan, map, five, ours])

  const pick = (id: string) => {
    setPickedId(id)
    setRoute('through')
    setChange({})
    setRun((n) => n + 1)
  }
  const changeSide = (next: Side) => {
    setSide(next)
    setSlice(data.all)
    pick('')
  }
  const again = () => setRun((n) => n + 1)

  return (
    <div className="sandbox counter">
      <aside className="panel">
        <div className="panel__body">
          <section className="panel__section">
            <h2 className="counter-team">{team.name} <span>{mapName(mapId)}</span></h2>
            <button className="tac-back" onClick={onScout}><ArrowLeft size={13} /> Back to Scout</button>
          </section>
          <section className="panel__section">
            <h3 className="panel__title">Their side</h3>
            <div className="segmented scout-wide" role="group" aria-label="Their side">
              {SIDES.map(([id, name]) => (
                <button key={id} aria-pressed={side === id} onClick={() => changeSide(id)}><GameIcon name={id} size={15} /> {name}</button>
              ))}
            </div>
            <h3 className="panel__title scout-gap">Habit to beat</h3>
            <div className="counter-habits">
              {habits.map(({ insight, plan: p }) => (
                <button key={insight.id} aria-pressed={insight.id === habit?.insight.id} onClick={() => pick(insight.id)}>
                  {p.ability !== null ? <AbilityIcon ability={p.ability} size={26} /> : <GameIcon name={p.gun !== null ? 'operator' : 'postplant'} size={20} />}
                  <span>
                    <strong>{p.kind === 'site' ? 'Where they plant' : `${p.player}, ${p.gun !== null ? gunName(p.gun) : abilityName(p.ability!)}`}</strong>
                    <span className="tac-dim">{p.place} · {p.rounds}/{p.of}</span>
                  </span>
                  {saved.some((s) => s.id === p.id) && <Check size={14} aria-label="Saved for the timeout" />}
                </button>
              ))}
            </div>
          </section>
          <section className="panel__section">
            <h3 className="panel__title">Our five</h3>
            <FivePicker five={five} pool={ourAgents(ours)} onFive={(p) => { onFive(p); again() }} />
            <p className="tac-dim">
              {five[0]?.onMap === true ? `Our usual line-up on ${mapName(mapId)}.` : `No ${mapName(mapId)} data for us, so these are our most played agents.`}
              {' '}Players may have changed since.
            </p>
          </section>
        </div>
      </aside>

      <section className="panel">
        {plan === null ? <div className="tac-wait panel__body">No clear habit on this side. Try the other one.</div> : (
          <CounterMap
            key={plan.id} plan={plan} match={match} run={run} compare={compare}
            onSmoke={(center) => setChange((c) => ({ ...c, center }))}
          />
        )}
      </section>

      <aside className="panel">
        {plan !== null && habit !== null && (
          <div className="panel__body counter-side">
            <section>
              <h3 className="panel__title">What they do</h3>
              <p className="counter-habit">{plan.habit}</p>
              <p className="tac-dim">{plan.proof} <EvidencePill rounds={habit.insight.basis} /></p>
            </section>

            {plan.smoke !== null && plan.route === 'through' && (
              <section>
                <h3 className="panel__title">Sniper&apos;s view</h3>
                <Blocked pct={plan.smoke.pct} run={run} />
                <div className="tac-chips">
                  <button onClick={again}><Play size={12} /> Drop smoke</button>
                  <button
                    aria-pressed={compare} onPointerDown={() => setCompare(true)} onPointerUp={() => setCompare(false)} onPointerLeave={() => setCompare(false)}
                    onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setCompare(true)} onKeyUp={() => setCompare(false)}
                  >
                    <Eye size={12} /> Hold to compare
                  </button>
                  <button onClick={() => { setChange((c) => ({ ...c, center: withSight(plan, map, { best: true }).smoke!.center })); again() }}>
                    <TargetIcon size={12} /> Best spot
                  </button>
                </div>
                <label className="counter-turn">
                  <span>Turn the sniper</span>
                  <input
                    type="range" min={-180} max={180} step={5} value={Math.round(turnOf(habit.plan.op!.aimAngle, plan.op!.aimAngle))}
                    onChange={(e) => setChange((c) => ({ ...c, aim: habit.plan.op!.aimAngle + (Number(e.target.value) * Math.PI) / 180 }))}
                  />
                </label>
                <p className="tac-dim">
                  Drag the smoke to try another spot. Blocked % is an estimate from a flat map. The data has no aim for the gun, so turn it to what you see in the match.
                </p>
              </section>
            )}

            <Routes plan={plan} onRoute={(r) => { setRoute(r); again() }} />

            {swap !== null && plan.route === 'through' && (
              <section className="counter-swap">
                <AgentPortrait agent={swap.player.agent} size={34} />
                <span>
                  <strong>{swap.player.name} can play {agentName(swap.player.agent)} instead of {agentName(swap.from)}</strong>
                  <span className="tac-dim">
                    {abilityName(swap.ability)} from {swap.place} aims over this spot. Pros used it {swap.uses} times. {swap.player.name} has {swap.player.rounds} rounds on {agentName(swap.player.agent)}.
                  </span>
                  <button className="tac-back" onClick={() => { onFive(swap.player); again() }}><RefreshCw size={12} /> Try it</button>
                </span>
              </section>
            )}

            <CallCard plan={plan} />
            <div className="counter-send">
              <button className="cta-auto cta-auto--block" onClick={() => onSave(plan)}><Send size={15} /> Send to Call Timeout</button>
              <button onClick={() => { onSave(plan); onTimeout() }}><Timer size={14} /> Open it now</button>
              <button onClick={() => onCopy(planText(plan))}><Copy size={14} /> Copy</button>
              <button onClick={() => { onSave(plan); onPrint() }}><Printer size={14} /> Match plan</button>
            </div>
            <p className="tac-source">Skill spots come from where pros stood and aimed, so test them in a custom game. Data: GRID.</p>
          </div>
        )}
      </aside>
    </div>
  )
}

/** Degrees from one aim to another, between -180 and 180. */
function turnOf(from: number, to: number): number {
  const deg = ((to - from) * 180) / Math.PI
  return ((((deg + 180) % 360) + 360) % 360) - 180
}

function FivePicker({ five, pool, onFive }: { readonly five: readonly OurPlayer[]; readonly pool: readonly OurPlayer[]; readonly onFive: (player: OurPlayer) => void }) {
  return (
    <ul className="counter-five">
      {five.map((p) => (
        <li key={p.name}>
          <AgentPortrait agent={p.agent} size={26} />
          <strong>{p.name}</strong>
          <select
            aria-label={`Agent for ${p.name}`} value={p.agent}
            onChange={(e) => onFive(pool.find((o) => o.name === p.name && o.agent === e.target.value) ?? p)}
          >
            {!pool.some((o) => o.name === p.name && o.agent === p.agent) && <option value={p.agent}>{agentName(p.agent)}</option>}
            {pool.filter((o) => o.name === p.name).map((o) => (
              <option key={o.agent} value={o.agent} disabled={five.some((f) => f.agent === o.agent && f.name !== p.name)}>
                {agentName(o.agent)} ({o.rounds} rounds)
              </option>
            ))}
          </select>
        </li>
      ))}
    </ul>
  )
}

function Routes({ plan, onRoute }: { readonly plan: CounterPlan; readonly onRoute: (route: Route) => void }) {
  const names = routeNames(plan)
  if (names === null) return null
  return (
    <section>
      <h3 className="panel__title">Our answer</h3>
      <div className="segmented scout-wide" role="group" aria-label="Our answer">
        {(['through', 'around'] as const).map((r) => (
          <button key={r} aria-pressed={plan.route === r} onClick={() => onRoute(r)}>{names[r]}</button>
        ))}
      </div>
      {plan.route === 'around' && plan.otherProof !== null && plan.side === 'defense' && <p className="tac-dim counter-why">{plan.otherProof}.</p>}
    </section>
  )
}

function CallCard({ plan }: { readonly plan: CounterPlan }) {
  const call = planCall(plan)
  return (
    <section className="counter-call">
      <h3 className="panel__title">What to say</h3>
      <p>{call.say}</p>
      <ol>{call.steps.map((s) => <li key={s}>{s}</li>)}</ol>
      <p className="counter-danger"><strong>Danger:</strong> {call.danger}.</p>
    </section>
  )
}

const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Goes from 0 to 1 once per `run`. */
function useGrow(run: number): number {
  const [grown, setGrown] = useState(1)
  useEffect(() => {
    if (still()) return
    let frame = 0
    const began = performance.now()
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, now - began) / GROW_MS)
      // Wait a moment, so the open view is seen first.
      const x = Math.max(0, (t - 0.25) / 0.75)
      setGrown(1 - (1 - x) ** 3)
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [run])
  return grown
}

function Blocked({ pct, run }: { readonly pct: number; readonly run: number }) {
  const grown = useGrow(run)
  const shown = Math.round(pct * grown)
  return (
    <div className="counter-blocked">
      <p><b className="mono">{shown}%</b> <span>blocked by the smoke</span></p>
      <div className="bar" role="img" aria-label={`${Math.round(pct)}% blocked`}><div className="bar__fill" style={{ width: `${shown}%`, transition: 'none' }} /></div>
    </div>
  )
}

function CounterMap({ plan, match: { map }, run, compare, onSmoke }: {
  readonly plan: CounterPlan
  readonly match: Match
  readonly run: number
  readonly compare: boolean
  readonly onSmoke: (at: { x: number; y: number }) => void
}) {
  const view = useViewport(MAP_SIZE)
  const [near, setNear] = useState(false)
  const grown = useGrow(run)
  const inner = useRef<SVGGElement | null>(null)
  const drag = useRef<'smoke' | 'map' | null>(null)
  const box = planBox(plan, map)
  const viewBox = near ? `${box.x} ${box.y} ${box.size} ${box.size}` : `0 0 ${MAP_SIZE} ${MAP_SIZE}`
  const k = (near ? Math.max(0.45, box.size / MAP_SIZE) : 1) * view.viewport.scale ** -0.6

  const toMapPoint = (event: { clientX: number; clientY: number }) => {
    const matrix = inner.current!.getScreenCTM()!.inverse()
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix)
    return { x: p.x, y: p.y }
  }
  const toUnits = (event: React.PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    const unit = (near ? box.size : MAP_SIZE) / Math.min(rect.width, rect.height)
    return [event.clientX * unit, event.clientY * unit] as const
  }
  return (
    <div className="canvas-wrap">
      <svg
        className="canvas-svg tac-svg" viewBox={viewBox} aria-label={plan.habit}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId)
          drag.current ??= 'map'
          if (drag.current === 'map') view.beginPan(...toUnits(event))
        }}
        onPointerMove={(event) => {
          if (drag.current === 'smoke') onSmoke(toMapPoint(event))
          else if (drag.current === 'map') view.movePan(...toUnits(event))
        }}
        onPointerUp={() => { drag.current = null; view.endPan() }}
        onPointerCancel={() => { drag.current = null; view.endPan() }}
      >
        <defs>
          <clipPath id="tac-disc" clipPathUnits="objectBoundingBox"><circle cx="0.5" cy="0.5" r="0.5" /></clipPath>
        </defs>
        <g ref={inner} transform={`translate(${view.viewport.tx} ${view.viewport.ty}) scale(${view.viewport.scale})`}>
          <MapBase idPrefix="counter" geometry={map.geometry} />
          <BlueprintWalls geometry={map.geometry} />
          <MapLabels places={map.places} />
          <PlanMarks
            plan={plan} map={map} k={k} grown={grown} compare={compare}
            smokeHandle={(smoke) => (
              <g className="plan-grab" onPointerDown={() => { drag.current = 'smoke' }}>{smoke}<title>Drag the smoke</title></g>
            )}
          />
        </g>
      </svg>
      <div className="canvas-toolbar">
        <button aria-pressed={near} onClick={() => { setNear((n) => !n); view.reset() }}>{near ? 'Whole map' : 'Close up'}</button>
        <button onClick={view.zoomIn} aria-label="Zoom in" title="Zoom in"><Plus size={14} /></button>
        <button onClick={view.zoomOut} aria-label="Zoom out" title="Zoom out"><Minus size={14} /></button>
        <button onClick={view.reset} aria-label="Reset zoom" title="Reset zoom"><RotateCcw size={14} /></button>
      </div>
      <div className="scout-legend">
        <span><i className="plan-dot plan-dot--them" /> Them</span>
        <span><i className="plan-dot plan-dot--us" /> Us</span>
        {plan.op !== null && <span><i className="plan-dot plan-dot--sight" /> What the sniper sees</span>}
        <span className="tac-dim">Numbers match the steps</span>
      </div>
    </div>
  )
}
