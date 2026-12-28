import { useMemo, useState } from 'react'
import { Copy, LogOut, Pause, Play, RotateCcw, ShieldAlert, Star, Timer } from 'lucide-react'

import type { CounterPlan, OurPlayer, Route } from '../../data/counter.ts'
import { planCall, planText, plansFor, planTitle, routeNames, shortHabit } from '../../data/counter.ts'
import type { Match } from '../../hooks/useMatch.ts'
import { TIMEOUT_SECONDS, useTimeoutClock } from '../../hooks/useTimeoutClock.ts'
import type { Side } from '../../types/tactics.ts'
import { GameIcon } from '../common/GameIcons.tsx'
import { planBox } from '../counter/planBox.ts'
import { PlanMarks } from '../counter/PlanMarks.tsx'
import { BlueprintWalls } from '../map/BlueprintLayers.tsx'
import { MapBase } from '../map/MapBase.tsx'

const PHASE_LABEL = { calm: 'Talk now', urgent: 'Wrap it up', critical: 'Final seconds', ended: 'Time is up' } as const
/** More than this can't be read in a timeout. */
const MOST = 5

interface LiveTimeoutProps {
  readonly match: Match
  readonly five: readonly OurPlayer[]
  readonly saved: readonly CounterPlan[]
  readonly onExit: () => void
  readonly onCopy: (text: string) => void
}

/** The 60 seconds of a match: pick what hurts, read the call. */
export function LiveTimeout({ match, five, saved, onExit, onCopy }: LiveTimeoutProps) {
  const clock = useTimeoutClock(true)
  // The plan saved last says which side the coach is thinking about.
  const [side, setSide] = useState<Side>(() => {
    const last = saved.findLast((p) => p.teamId === match.team.id && p.mapId === match.mapId)
    return last?.side ?? 'defense'
  })
  const [pickedId, setPickedId] = useState<string | null>(null)
  const [routes, setRoutes] = useState<Readonly<Record<string, Route>>>({})
  const plans = useMemo(() => plansFor(match, five, saved, side, MOST), [match, five, saved, side])
  const picked = plans.find((p) => p.id === pickedId) ?? plans[0]
  const plan = picked === undefined ? null : { ...picked, route: routes[picked.id] ?? picked.route }
  const names = plan === null ? null : routeNames(plan)
  const call = plan === null ? null : planCall(plan)
  const seconds = Math.ceil(clock.remaining)
  const box = plan === null ? null : planBox(plan, match.map)

  return (
    <div className="timeout live" role="region" aria-label="60 second tactical timeout">
      <header className="to-header">
        <div className="to-timer-row">
          <Timer size={24} aria-hidden style={{ color: 'var(--fg-1)' }} />
          <span className="to-clock" aria-live="off">
            {String(Math.floor(seconds / 60)).padStart(2, '0')}:{String(seconds % 60).padStart(2, '0')}
          </span>
          <span className={`to-phase to-phase--${clock.phase}`} role="status">{PHASE_LABEL[clock.phase]}</span>
          <span className="live-title">{planTitle({ teamName: match.team.name, mapId: match.mapId })}</span>
          <span style={{ flex: '1 1 auto' }} />
          {!clock.ended && (
            <button onClick={clock.togglePause} title="Pause (Space)">
              {clock.paused ? <Play size={14} /> : <Pause size={14} />} {clock.paused ? 'Resume' : 'Pause'}
            </button>
          )}
          <button onClick={clock.reset} title="Restart the timer"><RotateCcw size={14} /> Reset 60s</button>
          <button onClick={onExit}><LogOut size={14} /> Exit</button>
        </div>
        <div className="to-bar" role="progressbar" aria-valuemin={0} aria-valuemax={TIMEOUT_SECONDS} aria-valuenow={seconds} aria-label="Seconds remaining">
          <div className={`to-bar__fill to-bar__fill--${clock.phase}`} style={{ width: `${Math.max(0, (clock.remaining / TIMEOUT_SECONDS) * 100)}%` }} />
        </div>
      </header>

      <div className="to-triggers live-triggers">
        <div>
          <div className="to-trigger__label">1 · We play</div>
          <div className="to-trigger__options">
            {(['defense', 'attack'] as const).map((theirs) => (
              <button key={theirs} aria-pressed={side === theirs} onClick={() => { setSide(theirs); setPickedId(null) }}>
                <GameIcon name={theirs === 'defense' ? 'attack' : 'defense'} /> {theirs === 'defense' ? 'Attack' : 'Defense'}
              </button>
            ))}
          </div>
        </div>
        <div>
          <div className="to-trigger__label">2 · What hurts us</div>
          <div className="to-trigger__options">
            {plans.map((p) => (
              <button key={p.id} aria-pressed={p.id === plan?.id} onClick={() => setPickedId(p.id)}>
                {saved.some((s) => s.id === p.id) && <Star size={12} fill="currentColor" aria-label="Saved" />} {shortHabit(p)}
              </button>
            ))}
          </div>
        </div>
        {names !== null && plan !== null && (
          <div>
            <div className="to-trigger__label">3 · Our answer</div>
            <div className="to-trigger__options">
              {(['through', 'around'] as const).map((r) => (
                <button key={r} aria-pressed={plan.route === r} onClick={() => setRoutes((all) => ({ ...all, [plan.id]: r }))}>{names[r]}</button>
              ))}
            </div>
          </div>
        )}
      </div>

      {plan === null || call === null || box === null ? <p className="tac-wait live-none">No clear habit on this side in our data.</p> : (
        <div className="to-output live-output">
          <div className="to-callout">
            <p className="live-say">{call.say}</p>
            <ol className="to-checklist">
              {call.steps.map((item, i) => (
                <li key={item}><span className="to-checklist__num">{i + 1}.</span><span>{item}</span></li>
              ))}
            </ol>
            <div className="notice notice--warn">
              <ShieldAlert size={17} aria-hidden style={{ flex: '0 0 auto', marginTop: 1 }} />
              <span><strong>Danger:</strong> {call.danger}.</span>
            </div>
            <div className="row row--wrap">
              <span className="tac-dim">Seen in {plan.rounds} of {plan.of} {plan.kind === 'site' ? 'plants' : 'rounds'}. Data: GRID.</span>
              <span style={{ flex: '1 1 auto' }} />
              <button onClick={() => onCopy(planText(plan))}><Copy size={14} /> Copy</button>
            </div>
          </div>
          <div className="to-map">
            <svg viewBox={`${box.x} ${box.y} ${box.size} ${box.size}`} className="tac-svg" style={{ width: '100%', height: '100%' }} role="img" aria-label={call.say}>
              <defs>
                <clipPath id="tac-disc" clipPathUnits="objectBoundingBox"><circle cx="0.5" cy="0.5" r="0.5" /></clipPath>
              </defs>
              <MapBase idPrefix="live" geometry={match.map.geometry} />
              <BlueprintWalls geometry={match.map.geometry} />
              <PlanMarks plan={plan} map={match.map} k={Math.max(0.55, (1.25 * box.size) / 1000)} />
            </svg>
          </div>
        </div>
      )}

      {/* The plan stays on screen: this is when players look at it one last time. */}
      {clock.ended && (
        <div className="live-ended" role="status">
          <strong>Time is up. Back to the game</strong>
          <button className="cta-timeout" onClick={clock.reset}><RotateCcw size={15} /> Restart 60s</button>
          <button onClick={onExit}><LogOut size={15} /> Back</button>
        </div>
      )}
    </div>
  )
}
