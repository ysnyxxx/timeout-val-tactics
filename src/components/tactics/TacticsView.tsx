import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { ArrowLeft, Minus, Plus, RotateCcw } from 'lucide-react'

import type { MapTactics, Phase, TacticSite } from '../../data/tactics.ts'
import {
  abilityName,
  agentName,
  bestPerAbility,
  rosterCombos,
  topAgents,
  filterTactics,
  markerTime,
  MOMENTS,
  phaseGuide,
  phaseHint,
  phaseLabel,
  STAGES,
  TACTIC_MAPS,
  toMap,
} from '../../data/tactics.ts'
import { MAP_SIZE } from '../../data/sampleData.ts'
import { useViewport } from '../../hooks/useViewport.ts'
import type { Side, Vec2 } from '../../types/tactics.ts'
import { GameIcon } from '../common/GameIcons.tsx'
import { AbilityIcon } from './AbilityIcon.tsx'
import { AgentPortrait } from './AgentPortrait.tsx'
import { reachMap } from '../../engine/reach.ts'
import { PlanDetail } from './PlanDetail.tsx'
import type { PlanItem } from './plan.ts'
import { makePlanItem, movePlanItem, proSpotNear } from './plan.ts'
import type { Armed } from './RosterPanel.tsx'
import { RosterPanel } from './RosterPanel.tsx'
import { AgentTimeline } from './AgentTimeline.tsx'
import { SpotRow } from './SpotRow.tsx'
import { TacticsMap } from './TacticsMap.tsx'
import { TacticDetail } from './TacticDetail.tsx'

interface TacticsViewProps {
  readonly side: Side
}

const PHASES: readonly Phase[] = [...STAGES, ...MOMENTS]

const SITE_LABELS: Readonly<Record<TacticSite, string>> = { a: 'A', mid: 'Mid', b: 'B', c: 'C' }

/** Map picker and loading; the panels below only ever see a loaded map. */
export function TacticsView({ side }: TacticsViewProps) {
  const [mapId, setMapId] = useState('haven')
  const [map, setMap] = useState<MapTactics | null>(null)
  const [failed, setFailed] = useState(false)
  // Kept here so they survive a map change. Null until the first map suggests a team.
  const [roster, setRoster] = useState<readonly string[] | null>(null)
  const [plans, setPlans] = useState<Readonly<Record<string, readonly PlanItem[]>>>({})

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
  const planKey = `${map.id}-${side}`
  return (
    <LoadedTactics
      key={map.id} map={map} side={side} picker={picker}
      roster={roster ?? topAgents(map, side)} onRoster={setRoster}
      plan={plans[planKey] ?? []}
      onPlan={(plan) => setPlans((all) => ({ ...all, [planKey]: plan }))}
    />
  )
}

interface LoadedTacticsProps {
  readonly map: MapTactics
  readonly side: Side
  readonly picker: ReactNode
  readonly roster: readonly string[]
  readonly onRoster: (roster: readonly string[]) => void
  readonly plan: readonly PlanItem[]
  readonly onPlan: (plan: readonly PlanItem[]) => void
}

function LoadedTactics({ map, side, picker, roster, onRoster, plan, onPlan }: LoadedTacticsProps) {
  const view = useViewport(MAP_SIZE)
  const reach = useMemo(() => reachMap(map.geometry, map.id === 'abyss'), [map])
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
    if (agent !== null) return tactics
    const best = bestPerAbility(tactics, phase)
    return selected === null || best.includes(selected) ? best : [...best, selected]
  }, [agent, tactics, phase, selected])
  const guide = phase === null || agent === null ? null : phaseGuide(map, agent, side, phase)
  const planItem = plan.find((item) => item.id === planId) ?? null

  const addItem = (id: string, name: string, from: Vec2, angle: number) => {
    const item = makePlanItem(reach, `plan-${Date.now()}-${nextId.current++}`, id, name, from, angle)
    if (item === null) return
    onPlan([...plan, item])
    setSelectedId(null)
    setPlanId(item.id)
    setArmed(null)
  }

  const select = (id: string | null) => {
    setSelectedId(id)
    setPlanId(null)
    setComboIndex(0)
    setHoveredId(null)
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

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setSelectedId(null)
        setPlanId(null)
        setArmed(null)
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
              onPlan(plan.filter((item) => next.includes(item.agent)))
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
              setArmed(next)
              select(null)
            }}
          />

          {agent !== null && (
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

          <section className="panel__section">
            <h3 className="panel__title">When</h3>
            <div className="tac-chips">
              <button aria-pressed={phase === null} onClick={() => setPhase(null)}><GameIcon name="all" size={13} /> Any time</button>
              {PHASES.map((p) => (
                <button key={p} aria-pressed={phase === p} title={phaseHint(p)} onClick={() => setPhase(p)}>
                  <GameIcon name={p} size={15} /> {phaseLabel(p, side)}
                </button>
              ))}
            </div>
          </section>

          <section className="panel__section">
            <button className="tac-toggle" aria-pressed={combosOnly} onClick={() => setCombosOnly((v) => !v)}>
              <GameIcon name="combo" size={16} /> Combos only
            </button>
          </section>
        </div>
      </aside>

      <section className="panel">
        <TacticsMap
          map={map}
          tactics={shown}
          phase={phase}
          selectedId={selected?.id ?? null}
          comboIndex={comboIndex}
          onSelect={select}
          hoveredId={hoveredId}
          view={view}
          reach={reach}
          plan={plan}
          planId={planId}
          onPlan={(id) => {
            select(null)
            setPlanId(id)
          }}
          onPlanMove={(id, end, point) =>
            onPlan(plan.map((item) => (item.id === id ? movePlanItem(reach, item, end, point) : item)))
          }
          placing={armed !== null}
          onPlace={(point) => armed !== null && addItem(armed.agent, armed.ability, point, side === 'attack' ? -Math.PI / 2 : Math.PI / 2)}
        >
          <div className="tac-foot">
            <div className="tac-legend">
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
              <span>
                <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden>
                  <circle cx="12" cy="12" r="8" fill="none" stroke="var(--tac-plan)" strokeWidth="2.4" />
                </svg>
                My plan
              </span>
              <span className="tac-dim">
                1:12 = round time · +12 s = after plant · Pre = before round
              </span>
            </div>
            <p className="tac-notice">
              Art and maps belong to Riot Games. Riot Games does not endorse this app.
            </p>
          </div>
          <div className="canvas-toolbar">
            <button onClick={view.zoomIn} aria-label="Zoom in" title="Zoom in"><Plus size={14} /></button>
            <button onClick={view.zoomOut} aria-label="Zoom out" title="Zoom out"><Minus size={14} /></button>
            <button onClick={view.reset} aria-label="Reset view" title="Reset zoom and pan"><RotateCcw size={14} /></button>
          </div>
        </TacticsMap>
      </section>

      <aside className="panel">
        <div className="panel__body" key={selected?.id ?? planItem?.id ?? 'list'}>
          {selected !== null ? (
            <TacticDetail
              map={map}
              tactic={selected}
              comboIndex={comboIndex}
              onCombo={setComboIndex}
              onBack={() => select(null)}
              onAdd={() =>
                addItem(selected.agent, selected.ability, toMap(map.geometry, selected.pos), ((selected.aim?.deg ?? -90) * Math.PI) / 180)
              }
            />
          ) : planItem !== null ? (
            <PlanDetail
              map={reach} item={planItem} pro={proSpotNear(map, side, planItem)}
              onPro={(id) => {
                setFocus(planItem.agent)
                setSite('all')
                setAbility(null)
                setPhase(null)
                setCombosOnly(false)
                select(id)
              }}
              onDelete={() => {
                onPlan(plan.filter((item) => item !== planItem))
                setPlanId(null)
              }}
              onBack={() => setPlanId(null)}
            />
          ) : (
            <>
              <h2 className="tac-heading">
                {agent !== null && <AgentPortrait agent={agent} size={40} />}
                <GameIcon name={side} size={20} />
                {agent === null ? 'Your team' : `${agentName(agent)}: ${tactics.length} ${tactics.length === 1 ? 'spot' : 'spots'}`}
              </h2>
              {plan.length > 0 && (
                <div className="tac-plan">
                  <h3 className="panel__title">My plan</h3>
                  {plan.map((item) => (
                    <button key={item.id} onClick={() => setPlanId(item.id)}>
                      <AgentPortrait agent={item.agent} size={24} />
                      <AbilityIcon ability={item.ability} size={24} /> {abilityName(item.ability)}
                    </button>
                  ))}
                </div>
              )}
              {roster.length === 0 && <p className="tac-dim">Pick up to 5 agents.</p>}
              {agent === null && roster.length > 0 && (
                <p className="tac-dim">The map shows the best spot for each skill. Click an agent to see all.</p>
              )}
              {guide !== null && agent !== null && phase !== null && (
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
              {tactics.length === 0 && guide === null && roster.length > 0 && (
                <p className="tac-dim">No spots here. Try another area or ability.</p>
              )}
              {phase === null ? (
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
