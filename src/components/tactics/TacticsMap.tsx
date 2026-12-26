import { useCallback, useEffect, useEffectEvent, useImperativeHandle, useMemo, useRef, useState } from 'react'
import type { ReactNode, Ref, SVGProps } from 'react'

import type { Aim, MapTactics, Phase, Tactic } from '../../data/tactics.ts'
import { abilityName, agentName, markerPhase, markerTime, spreadPoints, toMap } from '../../data/tactics.ts'
import { MAP_SIZE } from '../../data/sampleData.ts'
import type { Side, Vec2 } from '../../types/tactics.ts'
import type { useViewport } from '../../hooks/useViewport.ts'
import { fromText } from '../common/sampleText.ts'
import { hint } from '../common/hint.ts'
import { AbilityBadge } from './AbilityIcon.tsx'
import { AgentDisc } from './AgentPortrait.tsx'
import type { SkyPlace } from '../../engine/sky.ts'
import { ABILITY_REACH, isSky } from '../../data/abilityReach.ts'
import { proUse, sizeOnly } from '../../engine/cast.ts'
import type { ReachMap } from '../../engine/reach.ts'
import { distance, nearestFloor } from '../../engine/reach.ts'
import type { Mark, MarkPart } from './board.ts'
import { colorOfOwner, simplify } from './board.ts'
import type { LineLook } from './tools.ts'
import { isUndoKey } from './tools.ts'
import type { HeatCell, MapSpot } from '../../data/scout.ts'
import type { SkillGoal } from '../../data/skillGoals.ts'
import { clearGoals } from '../scout/goalEnd.ts'
import { GoalLayer } from '../scout/SkillGoals.tsx'
import { HeatCells, HeatLayer, SpotPins } from '../scout/ScoutLayers.tsx'
import type { HeatColor } from '../scout/heat.ts'
import type { AgentPlaces, EnemyPin } from '../../data/proPlay.ts'
import { AgentPin, LineShape, MarkView } from './MarkLayer.tsx'
import type { PlanEnd, PlanItem } from './plan.ts'
import { makePlanItem } from './plan.ts'
import type { InspectAt } from './InspectCard.tsx'
import { PlaceHint } from './PlaceHint.tsx'
import { PlanMarker } from './PlanMarker.tsx'
import { CastLayer, ReachArea, SkyLayer } from './ReachLayer.tsx'
import { BlueprintWalls } from '../map/BlueprintLayers.tsx'
import { AreaBorders, MapBase, MapLabels } from '../map/MapBase.tsx'

function AimArrow({ from, aim, length, color }: {
  readonly from: Vec2
  readonly aim: Aim
  readonly length: number
  readonly color: string
}) {
  const a = (aim.deg * Math.PI) / 180
  const tip = { x: from.x + Math.cos(a) * length, y: from.y + Math.sin(a) * length }
  const wing = (turn: number) =>
    `${tip.x - Math.cos(a + turn) * 10} ${tip.y - Math.sin(a + turn) * 10}`
  const d = `M${from.x} ${from.y}L${tip.x} ${tip.y}M${wing(0.5)}L${tip.x} ${tip.y}L${wing(-0.5)}`
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} stroke="#0b0f18" strokeWidth="6" />
      <path d={d} stroke={color} strokeWidth="2.8" />
    </g>
  )
}

/** The usual time in the round, under a marker, in the colour of its phase. */
function TimeTag({ text, y, phase }: {
  readonly text: string
  readonly y: number
  readonly phase: Phase
}) {
  const width = text.length * 7 + 7
  return (
    <g transform={`translate(0 ${y})`} data-phase={phase}>
      <rect x={-width / 2} y="-8" width={width} height="16" rx="4" fill="var(--phase)" stroke="#0b0f18" strokeWidth="1.5" />
      <text className="tac-time" y="4.3" textAnchor="middle">{text}</text>
    </g>
  )
}

const aimAngle = (t: Tactic) => (t.aim === null ? null : (t.aim.deg * Math.PI) / 180)
const markerRadius = (t: Tactic) => 13 + Math.min(4, Math.sqrt(t.n) / 5)

/** `b`, pushed directly away from `a` when closer than `gap`. */
function moveApart(a: Vec2, b: Vec2, gap: number): Vec2 {
  const d = Math.hypot(b.x - a.x, b.y - a.y)
  if (d >= gap) return b
  if (d < 1) return { x: a.x + gap, y: a.y }
  return { x: a.x + ((b.x - a.x) * gap) / d, y: a.y + ((b.y - a.y) * gap) / d }
}

/** Explains a pro spot, also its time tag. */
function spotHint(t: Tactic, phase: Phase | null): string {
  const time = markerTime(t, phase)
  return hint(
    `${agentName(t.agent)}: ${abilityName(t.ability)}`,
    `Pros used it near ${t.place} ${t.n} times.`,
    time !== null && (
      time === 'Pre' ? 'Pre = usually before the round starts.'
      : time.startsWith('+') ? `${time} = usually that long after the bomb is planted.`
      : `${time} = the round clock when they usually use it.`),
    t.combos.length > 0 ? `Yellow = works with a teammate: ${agentName(t.combos[0]!.agent)} ${abilityName(t.combos[0]!.ability)}.` : 'Blue = one agent alone.',
    'Click to see more.',
  )
}

interface TacticsMapProps {
  readonly map: MapTactics
  readonly side: Side
  /** Where each place ends. */
  readonly showBorders: boolean
  readonly tactics: readonly Tactic[]
  readonly selectedId: string | null
  /** The phase being filtered on; markers then show their time in that phase. */
  readonly phase: Phase | null
  /** Ids of the spots to keep bright, or null for all of them. */
  readonly lit: ReadonlySet<string> | null
  /** The user's own agents are on the map, so every pro spot steps back. */
  readonly faded: boolean
  /** Where enemies usually are, and the key of the one being pointed at. */
  readonly enemies: readonly EnemyPin[]
  readonly hoveredEnemy: string | null
  /** Whose places these are and in which part of the round, for the hints. */
  readonly enemyWho: string
  readonly enemyWhen: string
  /** Where each of their agents usually is in that part of the round. */
  readonly enemyAgents: Readonly<Record<string, AgentPlaces>>
  readonly onEnemyHover: (key: string | null) => void
  /** A marker of the team was clicked. Left out when there are no rosters to pick from. */
  readonly onInspect: ((at: InspectAt) => void) | undefined
  readonly heatColor: HeatColor
  /** What the heatmap counts, as "Enemies used skills". */
  readonly heatAbout: string
  /** Explain places while they are pointed at. */
  readonly hints: boolean
  /** Their colour: red for enemies, green for the user's own team. */
  readonly enemyColor: string
  /** A team's skill use: the heatmap and the clearest spots. */
  readonly heat: readonly HeatCell[]
  readonly skillSpots: readonly MapSpot[]
  /** Where the picked skills go, our estimate. */
  readonly goals: readonly SkillGoal[]
  /** The scouted team's player names. */
  readonly goalPlayers: readonly string[]
  /** Writes the rounds on each line. */
  readonly goalNumbers: boolean
  readonly goalTeam: string
  readonly hoveredSkill: string | null
  readonly onSkillHover: (key: string | null) => void
  /** Index into the selected tactic's combos. */
  readonly comboIndex: number
  readonly onSelect: (id: string | null) => void
  /** Spot being pointed at in the list. */
  readonly hoveredId: string | null
  readonly view: ReturnType<typeof useViewport>
  readonly reach: ReachMap
  readonly places: readonly SkyPlace[]
  /** Skills the user placed. */
  readonly plan: readonly PlanItem[]
  readonly planId: string | null
  readonly onPlan: (id: string | null) => void
  readonly onPlanMove: (id: string, end: PlanEnd, point: Vec2, first: boolean) => void
  readonly marks: readonly Mark[]
  readonly markId: string | null
  readonly onMark: (id: string) => void
  readonly onMarkMove: (id: string, part: MarkPart, to: Vec2, by: Vec2, first: boolean) => void
  /** Deletes a mark or a placed skill. */
  readonly onDelete: (id: string) => void
  /** A line tool is picked; dragging draws instead of moving the map. */
  readonly drawing: LineLook | null
  readonly onDraw: (points: readonly Vec2[]) => void
  /** A skill is waiting for a place; the next click on the map gives it. */
  readonly placing: boolean
  /** An agent was picked. A click on an empty part of the map places it; spots can still be opened. */
  readonly carrying: boolean
  readonly onPlace: (point: Vec2) => void
  /** Gives the map position under the pointer, or null outside the map. */
  readonly pointRef: Ref<PointOnMap>
  readonly children?: ReactNode
}

export type PointOnMap = (event: { clientX: number; clientY: number }) => Vec2 | null

export function TacticsMap(props: TacticsMapProps) {
  const { map, tactics, phase, selectedId, view, onSelect } = props
  const svgRef = useRef<SVGSVGElement | null>(null)
  const layerRef = useRef<SVGGElement | null>(null)
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null)
  const panned = useRef(false)
  const [pointed, setPointed] = useState<{ id: string; at: Vec2; within: DOMRect } | null>(null)
  const place = pointed === null ? null : (map.places.find((p) => p.id === pointed.id) ?? null)
  const pointAt = (target: { id: string; dot: Element } | null) => {
    if (target === null) return setPointed(null)
    const within = svgRef.current!.getBoundingClientRect()
    const dot = target.dot.getBoundingClientRect()
    setPointed({ id: target.id, within, at: { x: dot.x + dot.width / 2 - within.x, y: dot.y + dot.height / 2 - within.y } })
  }
  const [stroke, setStroke] = useState<readonly Vec2[] | null>(null)

  // Markers grow more slowly than the map, so zooming in separates crowded ones.
  const size = view.viewport.scale ** -0.6
  const points = useMemo(
    () => spreadPoints(tactics.map((t) => toMap(map.geometry, t.pos)), 47 * size, 30 * size),
    [map, tactics, size],
  )
  const selectedIndex = tactics.findIndex((t) => t.id === selectedId)
  const selected = selectedIndex < 0 ? null : tactics[selectedIndex]!
  const combo = selected?.combos[props.comboIndex] ?? null
  const partner = combo?.at ? toMap(map.geometry, combo.at) : null
  // Once picked, a marker sits on its exact position instead of its nudged one.
  const origin = selected === null ? null : toMap(map.geometry, selected.pos)
  const use = useMemo(
    () => (selected === null ? null : proUse(ABILITY_REACH[selected.ability]!, toMap(map.geometry, selected.pos), aimAngle(selected), props.reach.metre)),
    [selected, map, props.reach],
  )
  // The data says where the agent stands, not where a smoke lands. So show its size in front of the agent.
  const sample = useMemo(() => {
    if (selected === null || !sizeOnly(ABILITY_REACH[selected.ability]!, aimAngle(selected))) return null
    const at = toMap(map.geometry, selected.pos)
    const from = nearestFloor(props.reach, at, 3 * props.reach.metre) ?? at
    const ahead = aimAngle(selected) ?? (selected.side === 'attack' ? -Math.PI / 2 : Math.PI / 2)
    return makePlanItem(props.reach, 'sample', selected.agent, selected.ability, from, ahead)
  }, [selected, map, props.reach])
  // A teammate standing on the same spot still needs its own marker.
  const partnerPoint =
    partner === null || origin === null
      ? null
      : moveApart(origin, partner, 50 * size)

  /** Client pixels -> svg units, so panning tracks the pointer at any size. */
  const toUnits = useCallback((event: { clientX: number; clientY: number }) => {
    const box = svgRef.current!.getBoundingClientRect()
    const k = MAP_SIZE / Math.min(box.width, box.height)
    return [event.clientX * k, event.clientY * k] as const
  }, [])

  /** Client pixels -> map position, whatever the zoom. */
  const toMapPoint = useCallback((event: { clientX: number; clientY: number }): Vec2 => {
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(layerRef.current!.getScreenCTM()!.inverse())
    return { x: p.x, y: p.y }
  }, [])

  useImperativeHandle(props.pointRef, () => (event) =>
    svgRef.current!.contains(document.elementFromPoint(event.clientX, event.clientY)) ? toMapPoint(event) : null,
  [toMapPoint])

  // React attaches wheel listeners as passive, which would scroll the page too.
  const { zoomIn, zoomOut } = view
  useEffect(() => {
    const svg = svgRef.current!
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      if (event.deltaY < 0) zoomIn()
      else zoomOut()
    }
    svg.addEventListener('wheel', onWheel, { passive: false })
    return () => svg.removeEventListener('wheel', onWheel)
  }, [zoomIn, zoomOut])

  // Undo during a drag drops the line being drawn. This runs before the undo of the whole board.
  const onUndoKey = useEffectEvent((event: KeyboardEvent) => {
    if (stroke === null || !isUndoKey(event)) return
    event.stopImmediatePropagation()
    event.preventDefault()
    setStroke(null)
  })
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onUndoKey(event)
    window.addEventListener('keydown', listen, true)
    return () => window.removeEventListener('keydown', listen, true)
  }, [])

  const active = props.plan.find((item) => item.id === props.planId) ?? null
  const dim = selected !== null || active !== null || props.markId !== null || props.placing || props.drawing !== null
  const opacityOf = (t: Tactic) => {
    if (t.id === selectedId) return 1
    if (dim) return 0.35
    const bright = props.lit === null || props.lit.has(t.id)
    if (props.faded) return bright ? 0.35 : 0.12
    return bright ? (lined.size > 0 ? 0.25 : props.skillSpots.length > 0 ? 0.6 : 1) : 0.2
  }
  // A line that is pointed at shows even when it crosses others.
  const goals = useMemo(() => {
    const clear = new Set(clearGoals(props.goals, props.reach))
    return props.goals.filter((g) => clear.has(g) || g.key === props.hoveredSkill || g.spotKey === props.hoveredSkill)
  }, [props.goals, props.reach, props.hoveredSkill])
  const lined = new Set(goals.map((g) => g.spotKey))
  // Both kinds of pins are moved apart together, so none covers another. Skill spots come first.
  const rivalPoints = useMemo(
    () => spreadPoints([...props.skillSpots.map((s) => s.at), ...props.enemies.map((e) => toMap(map.geometry, e.pos))], 58 * size, 58 * size),
    [map, props.skillSpots, props.enemies, size],
  )
  const enemyPoints = rivalPoints.slice(props.skillSpots.length)
  const usualText = (id: string) => {
    const usual = props.enemyAgents[id]
    if (usual === undefined || usual.places.length === 0) return ''
    return [
      `${props.enemyWhen}: ${agentName(id)} is mostly at (${fromText(usual.n)})`,
      ...usual.places.map(([name, pct], i) => `${i + 1}. ${name} ${pct}%`),
    ].join('\n')
  }
  // The agent being pointed at, and the places marked for it.
  const watched = !props.hints ? undefined
    : props.hoveredSkill !== null ? props.skillSpots.find((s) => s.spot.key === props.hoveredSkill)?.spot.agent
    : props.enemies.find((e) => e.key === props.hoveredEnemy)?.agent
  const usualAt = (watched === undefined ? undefined : props.enemyAgents[watched])?.places.flatMap(([name, pct], i) => {
    const at = map.places.find((p) => p.name === name)?.position
    return at === undefined ? [] : [{ at, name, text: `${i + 1}. ${pct}%` }]
  }) ?? []
  const markView = (mark: Mark) => (
    <MarkView
      key={mark.id} mark={mark} active={mark.id === props.markId} size={size} metre={props.reach.metre} toMapPoint={toMapPoint}
      onPick={props.onMark} onMove={props.onMarkMove} onDelete={props.onDelete}
    />
  )

  const { onInspect } = props
  const openAt = (marker: Element) => {
    const wrap = marker.closest('.canvas-wrap')!.getBoundingClientRect()
    const pin = marker.getBoundingClientRect()
    onInspect?.({ x: pin.x + pin.width / 2 - wrap.x, y: pin.y + pin.height / 2 - wrap.y, width: wrap.width, height: wrap.height })
  }
  // While something is being drawn or placed, a click belongs to that.
  const inspect: SVGProps<SVGGElement> = onInspect === undefined || props.placing || props.carrying || props.drawing !== null ? { role: 'img' } : {
    role: 'button', tabIndex: 0,
    onClick: (event) => !panned.current && openAt(event.currentTarget),
    onKeyDown: (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return
      event.preventDefault()
      openAt(event.currentTarget)
    },
  }

  // Draw the selected marker last so nothing covers it.
  const order = tactics.map((_, i) => i).sort((a, b) => Number(a === selectedIndex) - Number(b === selectedIndex))

  return (
    <div className="canvas-wrap">
      <svg
        ref={svgRef}
        className={`canvas-svg tac-svg${props.placing || props.carrying || props.drawing !== null ? ' tac-svg--placing' : ''}`}
        viewBox={`0 0 ${MAP_SIZE} ${MAP_SIZE}`}
        preserveAspectRatio="xMidYMid meet"
        onPointerDown={(event) => {
          if (props.drawing !== null) {
            if (event.button !== 0) return
            event.currentTarget.setPointerCapture(event.pointerId)
            setStroke([toMapPoint(event)])
            return
          }
          drag.current = { x: event.clientX, y: event.clientY, moved: false }
          view.beginPan(...toUnits(event))
        }}
        onPointerMove={(event) => {
          if (stroke !== null) {
            const p = toMapPoint(event)
            if (distance(stroke.at(-1)!, p) > 3) setStroke([...stroke, p])
            return
          }
          const d = drag.current
          if (d === null) return
          if (!d.moved && Math.hypot(event.clientX - d.x, event.clientY - d.y) < 4) return
          if (!d.moved) {
            event.currentTarget.setPointerCapture(event.pointerId)
            setPointed(null)
          }
          d.moved = true
          view.movePan(...toUnits(event))
        }}
        onPointerUp={(event) => {
          if (stroke !== null) {
            // A click without a drag draws nothing.
            const points = simplify(stroke, 5)
            if (points.length > 1 && distance(points[0]!, points.at(-1)!) + stroke.length > 12) props.onDraw(points)
            setStroke(null)
            return
          }
          const moved = drag.current?.moved === true
          drag.current = null
          panned.current = moved
          view.endPan()
          if (moved) return
          if (!props.placing && (event.target as Element).closest('.tac-node') === null) onSelect(null)
        }}
        onPointerCancel={() => {
          setStroke(null)
          drag.current = null
          view.endPan()
        }}
        onClick={(event) => {
          // On click, not on release: otherwise the same click also opens the marker underneath.
          if (panned.current) return
          const free = props.carrying && (event.target as Element).closest('.tac-node') === null
          if (props.placing || free) props.onPlace(toMapPoint(event))
        }}
      >
        <defs>
          <clipPath id="tac-disc" clipPathUnits="objectBoundingBox">
            <circle cx="0.5" cy="0.5" r="0.5" />
          </clipPath>
        </defs>
        <g ref={layerRef} transform={`translate(${view.viewport.tx} ${view.viewport.ty}) scale(${view.viewport.scale})`}>
          <MapBase idPrefix="tac" geometry={map.geometry} />
          <HeatLayer map={map} cells={props.heat} color={props.heatColor} floor="tac-floor" />
          {props.showBorders && <AreaBorders geometry={map.geometry} areas={map.areas} />}
          <BlueprintWalls geometry={map.geometry} />
          <HeatCells map={map} cells={props.heat} about={props.heatAbout} />
          <MapLabels places={map.places} activeId={place?.id ?? null} onPoint={pointAt} />
          {origin !== null && selected !== null && (
            <ReachArea map={props.reach} ability={selected.ability} from={origin} size={size} />
          )}
          {active !== null && (
            <ReachArea map={props.reach} ability={active.ability} from={active.from} choice={active.choice} size={size} />
          )}

          {order.map((i) => {
            const t = tactics[i]!
            const p = i === selectedIndex && origin !== null ? origin : points[i]!
            const isCombo = t.combos.length > 0
            const isSelected = i === selectedIndex
            const r = markerRadius(t)
            const color = isCombo ? 'var(--tac-combo)' : 'var(--tac-solo)'
            // The second disc sits behind the aim arrow, so it never hides it.
            const back = t.aim === null ? -Math.PI / 4 : ((t.aim.deg + 180) * Math.PI) / 180
            const time = markerTime(t, phase)
            const label =
              `${agentName(t.agent)} ${abilityName(t.ability)} near ${t.place}, ${t.n} uses${time === null ? '' : `, usually ${time}`}` +
              (isCombo ? ', teammate combo' : '')
            return (
              <g
                key={t.id}
                transform={`translate(${p.x} ${p.y}) scale(${size})`}
                className={`tac-node${t.id === props.hoveredId ? ' tac-node--hover' : ''}`}
                role="button"
                tabIndex={0}
                aria-label={label}
                aria-pressed={isSelected}
                data-hint={spotHint(t, phase)}
                opacity={opacityOf(t)}
                onClick={() => !props.placing && onSelect(t.id)}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter' && event.key !== ' ') return
                  event.preventDefault()
                  onSelect(t.id)
                }}
              >
                {t.aim !== null && (
                  <AimArrow from={{ x: 0, y: 0 }} aim={t.aim} length={isSelected ? 84 : r + 15} color={color} />
                )}
                {/* Two overlapping portraits = two players. */}
                {isCombo && (
                  <AgentDisc
                    agent={t.combos[0]!.agent}
                    x={Math.cos(back) * 13} y={Math.sin(back) * 13} r={r - 3} ring={color}
                  />
                )}
                <AgentDisc agent={t.agent} x={0} y={0} r={r} ring={color} thick={isSelected} />
                <AbilityBadge ability={t.ability} x={r * 0.9} y={-r * 0.6} color={color} />
              </g>
            )
          })}

          {selected !== null && combo !== null && origin !== null && partnerPoint !== null && (
            <g style={{ pointerEvents: 'none' }}>
              <line
                x1={origin.x} y1={origin.y} x2={partnerPoint.x} y2={partnerPoint.y}
                stroke="var(--tac-combo)" strokeWidth="2.4" strokeDasharray="7 6"
              />
              <g transform={`translate(${partnerPoint.x} ${partnerPoint.y}) scale(${size})`}>
                {combo.aim !== null && (
                  <AimArrow from={{ x: 0, y: 0 }} aim={combo.aim} length={66} color="var(--tac-combo)" />
                )}
                <AgentDisc agent={combo.agent} x={0} y={0} r={17} ring="var(--tac-combo)" dashed />
                <AbilityBadge ability={combo.ability} x={15} y={-10} color="var(--tac-combo)" />
                <text
                  y="34" textAnchor="middle" fontSize="14" fontWeight="700"
                  fill="var(--tac-combo)" stroke="#0b0f18" strokeWidth="4" paintOrder="stroke"
                >
                  {agentName(combo.agent)}
                </text>
              </g>
            </g>
          )}

          {props.enemies.map((e, i) => {
            const who = e.alone ? agentName(e.agent) : 'someone'
            const on = e.key === props.hoveredEnemy
            return (
              <g
                key={e.key} className="tac-usual" aria-label={`${e.place}: ${who} there ${e.pct}% of the time, ${fromText(e.n)}`} {...inspect}
                data-hint={hint(
                  `${e.pct}% at ${e.place}`, `${props.enemyWho}: ${who} is here ${e.pct}% of the time (${fromText(e.n)}).`,
                  e.agent !== '' && usualText(e.agent), props.onInspect !== undefined && 'Click to choose the roster.',
                )}
                opacity={on || (props.hoveredEnemy === null && (lined.size === 0 || lined.has(props.hoveredSkill ?? ''))) ? 1 : 0.4}
                data-hint-aside=""
                onPointerEnter={() => props.onEnemyHover(e.key)} onPointerLeave={() => props.onEnemyHover(null)}
                transform={`translate(${enemyPoints[i]!.x} ${enemyPoints[i]!.y}) scale(${size})`}
              >
                <AgentPin agent={e.agent} tag={`${e.pct}%`} color={props.enemyColor} thick={on} />
              </g>
            )
          })}

          <SpotPins spots={props.skillSpots} points={rivalPoints} usual={usualText} hovered={props.hoveredSkill} onHover={props.onSkillHover} size={size} color={props.enemyColor} pinProps={inspect} lined={lined} />
          <GoalLayer
            goals={goals} map={map} reach={props.reach} places={props.places} players={props.goalPlayers}
            size={size} color={props.enemyColor} hovered={props.hoveredSkill} numbers={props.goalNumbers} team={props.goalTeam}
          />

          {use !== null && <CastLayer map={props.reach} ability={selected!.ability} use={use} size={size} places={props.places} />}
          {sample !== null && <CastLayer map={props.reach} ability={sample.ability} use={sample} size={size} places={props.places} sample />}
          {active !== null && isSky(ABILITY_REACH[active.ability]!, active.choice) && <SkyLayer places={props.places} size={size} />}
          {props.marks.filter((mark) => mark.kind === 'line' || mark.kind === 'effect').map(markView)}
          {props.plan.map((item) => (
            <PlanMarker
              key={item.id} item={item} color={colorOfOwner(props.marks, item)} active={item.id === props.planId} size={size} map={props.reach} places={props.places}
              toMapPoint={toMapPoint} onPick={props.onPlan} onMove={props.onPlanMove} onDelete={props.onDelete}
              dimmed={(selected !== null || props.planId !== null) && item.id !== props.planId}
            />
          ))}

          {props.marks.filter((mark) => mark.kind !== 'line' && mark.kind !== 'effect').map(markView)}
          {stroke !== null && stroke.length > 1 && props.drawing !== null && (
            <LineShape line={{ ...props.drawing, points: simplify(stroke, 5) }} size={size} />
          )}

          {usualAt.map(({ at, name, text }) => (
            <g key={name} className="tac-usual-at" aria-hidden transform={`translate(${at.x} ${at.y}) scale(${size})`}>
              <circle r="21" fill="none" stroke="#0b0f18" strokeWidth="6" />
              <circle r="21" fill="none" stroke={props.enemyColor} strokeWidth="3" strokeDasharray="7 4" />
              <rect x="-29" y="-42" width="58" height="19" rx="4" fill="#fff" stroke="#0b0f18" strokeWidth="1.5" />
              <text y="-28" textAnchor="middle" fontSize="13" fontWeight="800" fill="#0b0f18">{text}</text>
            </g>
          ))}

          {/* Times go on top, so a neighbouring marker never hides one. */}
          {order.map((i) => {
            const t = tactics[i]!
            const time = markerTime(t, phase)
            if (time === null) return null
            const p = i === selectedIndex && origin !== null ? origin : points[i]!
            return (
              <g
                key={t.id}
                className="tac-node"
                aria-hidden
                data-hint={spotHint(t, phase)}
                opacity={opacityOf(t)}
                transform={`translate(${p.x} ${p.y}) scale(${size})`}
                onClick={() => !props.placing && onSelect(t.id)}
              >
                <TimeTag text={time} y={markerRadius(t) + 6} phase={markerPhase(t, phase)} />
              </g>
            )
          })}
        </g>
      </svg>
      {props.hints && place !== null && pointed !== null && <PlaceHint map={map} side={props.side} place={place} at={pointed.at} within={pointed.within} />}
      {props.children}
    </div>
  )
}
